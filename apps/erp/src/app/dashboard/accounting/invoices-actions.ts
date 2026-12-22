"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { auditLog, chartOfAccounts, creditNoteApplications, customers, inventoryItems, inventoryStock, invoiceLines, invoicePayments, invoices } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { DEFAULT_PPN_RATE, postJournalEntry, voidJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { convertForeignCentsToIdrCents, getEffectiveExchangeRate, isForeignCurrency } from "@/lib/exchange-rates";
import { invoicePaidCents } from "@nalara/accounting-core";
import { applyStockMovement } from "./inventory-actions";
import { getServerI18n } from "@/lib/lang-server";
import { salesAuthErrorKey } from "./auth-error-key";
import { buildDocumentPdf } from "@/lib/document-pdf";
import { loadDocumentPdfData } from "@/lib/document-pdf-data";
import { sendDocumentPdfEmail } from "@/lib/email";

/**
 * Invoices (Accounts Receivable, Phase 11). Issuing an invoice posts
 * immediately — no separate Draft/Send step, same "quick and real"
 * philosophy as Log Spend (src/app/dashboard/accounting/actions.ts):
 * Dr Accounts Receivable (the total) / Cr one line per invoice line's
 * revenue account / Cr VAT Output if PPN applies. Every payment received
 * posts its own entry (Dr the deposit account / Cr Accounts Receivable),
 * so partial payments are just additional invoice_payments rows — status
 * is recomputed from SUM(amountCents) each time, not trigger-maintained.
 */

export type InvoiceFormState =
  | { error?: string; success?: string; createdInvoiceId?: number; createdInvoiceNumber?: string }
  | undefined;

export type InvoiceReminderState =
  | { error?: string; success?: string; sentCount?: number; skippedCount?: number }
  | undefined;

const REMINDER_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

async function requireCompanyId() {
  const session = await requireAccountingWrite();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Your account isn't linked to a company.");
  return { session, companyId };
}

function revalidateAccounting() {
  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard/annual-budget");
  revalidatePath("/dashboard/company-wide");
  revalidatePath("/dashboard");
}

async function findAccountByCode(companyId: number, code: string): Promise<typeof chartOfAccounts.$inferSelect | null> {
  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, code)))
    .limit(1);
  return account ?? null;
}

export async function createInvoiceAction(
  _prevState: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const customerId = Number(formData.get("customerId"));
  const issueDate = String(formData.get("issueDate") ?? "");
  const dueDate = String(formData.get("dueDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(customerId)) return { error: t("acctSales.error.chooseCustomer") };
  if (!issueDate) return { error: t("acctSales.error.issueDateRequired") };
  if (!dueDate) return { error: t("acctSales.error.dueDateRequired") };

  const [customer] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.companyId, companyId)))
    .limit(1);
  if (!customer) return { error: t("acctSales.error.customerNotFound") };

  const descriptions = formData.getAll("lineDescription").map(String);
  const quantities = formData.getAll("lineQuantity").map(String);
  const unitPrices = formData.getAll("lineUnitPrice").map(String);
  const revenueAccountIds = formData.getAll("lineRevenueAccountId").map(String);
  // Phase 12 (Inventory): optional per line. When present, the line also
  // issues that quantity of stock and posts COGS — see the block after
  // invoiceLines are inserted below.
  const itemIdsRaw = formData.getAll("lineItemId").map(String);
  const warehouseIdsRaw = formData.getAll("lineWarehouseId").map(String);

  const lines: {
    description: string;
    quantity: number;
    unitPriceCents: number;
    amountCents: number;
    revenueAccountId: number;
    itemId: number | null;
    warehouseId: number | null;
  }[] = [];
  for (let i = 0; i < descriptions.length; i++) {
    const description = descriptions[i]?.trim();
    const rawUnitPrice = unitPrices[i];
    if (!description && (!rawUnitPrice || !rawUnitPrice.trim())) continue; // skip a fully blank spare row

    if (!description) return { error: t("acctSales.line.description", { line: i + 1 }) };

    const quantity = Number(quantities[i] ?? "1");
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return { error: t("acctSales.line.quantity", { line: i + 1 }) };
    }

    const unitPriceCents = parseAmountToCents(rawUnitPrice ?? "");
    if (unitPriceCents === null || unitPriceCents <= 0) {
      return { error: t("acctSales.line.unitPrice", { line: i + 1 }) };
    }

    const revenueAccountId = Number(revenueAccountIds[i]);
    if (!Number.isInteger(revenueAccountId)) {
      return { error: t("acctSales.line.revenueAccount", { line: i + 1 }) };
    }

    let itemId: number | null = null;
    let warehouseId: number | null = null;
    const rawItemId = itemIdsRaw[i];
    if (rawItemId && rawItemId.trim()) {
      itemId = Number(rawItemId);
      if (!Number.isInteger(itemId)) return { error: t("acctSales.line.invalidItem", { line: i + 1 }) };
      warehouseId = Number(warehouseIdsRaw[i]);
      if (!Number.isInteger(warehouseId)) {
        return { error: t("acctSales.line.chooseWarehouse", { line: i + 1 }) };
      }
    }

    lines.push({ description, quantity, unitPriceCents, amountCents: quantity * unitPriceCents, revenueAccountId, itemId, warehouseId });
  }
  if (lines.length === 0) return { error: t("acctSales.error.noLines") };

  // Phase 15 (Multi-currency): line unit prices above were entered in
  // whatever currency was chosen (foreign or IDR — parseAmountToCents
  // doesn't care). If foreign, compute the face-value foreign subtotal
  // now (before conversion), then convert every line's unitPriceCents/
  // amountCents to IDR in place — everything below this block (subtotal,
  // PPN, journal lines, applyStockMovement's cost basis) already treats
  // those fields as IDR figures and needs no further changes.
  const currency = String(formData.get("currency") ?? "IDR").trim() || "IDR";
  let exchangeRateMicros = 1_000_000;
  let foreignSubtotalCents: number | null = null;
  if (currency !== "IDR") {
    if (!isForeignCurrency(currency)) return { error: t("acctSales.error.unsupportedCurrency") };
    const rateDateInput = String(formData.get("rateDate") ?? "").trim() || issueDate;
    const rate = await getEffectiveExchangeRate(db, { companyId, currency, onOrBeforeDate: rateDateInput });
    if (!rate) {
      return {
        error: t("acctSales.error.exchangeRateMissing", { currency, date: rateDateInput }),
      };
    }
    exchangeRateMicros = rate.rateToIdrMicros;
    foreignSubtotalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);
    for (const l of lines) {
      l.unitPriceCents = convertForeignCentsToIdrCents(l.unitPriceCents, exchangeRateMicros);
      l.amountCents = l.quantity * l.unitPriceCents;
    }
  }

  const subtotalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);

  const includePpn = formData.get("includePpn") === "on";
  let ppnCents = 0;
  let ppnAccount: Awaited<ReturnType<typeof findAccountByCode>> = null;
  let ppnRateUsed = 0;
  if (includePpn) {
    ppnAccount = await findAccountByCode(companyId, "2103");
    if (!ppnAccount) return { error: t("acctSales.error.noVatOutputAccount") };
    const ratePercent = Number(String(formData.get("ppnRatePercent") ?? ""));
    ppnRateUsed = Number.isFinite(ratePercent) && ratePercent > 0 ? ratePercent / 100 : DEFAULT_PPN_RATE;
    ppnCents = Math.round(subtotalCents * ppnRateUsed);
  }
  const totalCents = subtotalCents + ppnCents;

  const foreignPpnCents = foreignSubtotalCents !== null && includePpn ? Math.round(foreignSubtotalCents * ppnRateUsed) : foreignSubtotalCents !== null ? 0 : null;
  const foreignTotalCents = foreignSubtotalCents !== null ? foreignSubtotalCents + (foreignPpnCents ?? 0) : null;

  const arAccount = await findAccountByCode(companyId, "1103");
  if (!arAccount) return { error: t("acctSales.error.noArAccount") };

  const journalLines = [
    { coaAccountId: arAccount.id, direction: "debit" as const, amountCents: totalCents, memo: `Invoice — ${customer.name}` },
    ...lines.map((l) => ({
      coaAccountId: l.revenueAccountId,
      direction: "credit" as const,
      amountCents: l.amountCents,
      memo: l.description,
    })),
  ];
  if (ppnCents > 0 && ppnAccount) {
    journalLines.push({ coaAccountId: ppnAccount.id, direction: "credit" as const, amountCents: ppnCents, memo: "PPN Keluaran" });
  }

  let userError: string | null = null;
  let createdInvoiceId: number | undefined;
  let createdInvoiceNumber: string | undefined;
  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: issueDate,
        memo: memo || `Invoice to ${customer.name}`,
        lines: journalLines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      const [invoice] = await tx
        .insert(invoices)
        .values({
          companyId,
          customerId,
          invoiceNumber: "PENDING",
          issueDate,
          dueDate,
          memo: memo || null,
          subtotalCents,
          ppnCents,
          totalCents,
          status: "Unpaid",
          journalEntryId: entryId,
          createdByUserId: session.user.id,
          currency,
          exchangeRateMicros,
          foreignSubtotalCents,
          foreignPpnCents,
          foreignTotalCents,
        })
        .returning({ id: invoices.id });

      const invoiceNumber = `INV-${String(invoice.id).padStart(6, "0")}`;
      await tx.update(invoices).set({ invoiceNumber }).where(eq(invoices.id, invoice.id));
      createdInvoiceId = invoice.id;
      createdInvoiceNumber = invoiceNumber;

      await tx.insert(invoiceLines).values(
        lines.map((l, index) => ({
          invoiceId: invoice.id,
          description: l.description,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          amountCents: l.amountCents,
          revenueAccountId: l.revenueAccountId,
          sortOrder: index,
          itemId: l.itemId,
          warehouseId: l.warehouseId,
        })),
      );

      // Phase 12 (Inventory): lines that sell a tracked item also issue
      // that quantity of stock and post COGS (Dr Cost of Goods Sold /
      // Cr Inventory) at the item's current moving-average cost, in a
      // second entry alongside the revenue entry above. Cost basis is
      // read once per line up front (an Issue never changes the moving
      // average, so this stays consistent even across repeated lines of
      // the same item) and validated cumulatively so a line can't sell
      // more than what earlier lines in this same invoice left on hand.
      const itemLines = lines.filter((l): l is typeof l & { itemId: number; warehouseId: number } => l.itemId !== null && l.warehouseId !== null);
      if (itemLines.length > 0) {
        const itemIds = [...new Set(itemLines.map((l) => l.itemId))];
        const itemRows = await tx.select().from(inventoryItems).where(and(eq(inventoryItems.companyId, companyId), inArray(inventoryItems.id, itemIds)));
        const itemById = new Map(itemRows.map((it) => [it.id, it]));

        const costLines: { itemId: number; warehouseId: number; quantity: number; item: (typeof itemRows)[number]; totalCost: number }[] = [];
        const reserved = new Map<string, number>();
        for (const l of itemLines) {
          const item = itemById.get(l.itemId);
          if (!item) {
            userError = t("acctSales.error.inventoryItemNotFound");
            throw new Error(userError);
          }
          const key = `${l.itemId}:${l.warehouseId}`;
          const [stock] = await tx
            .select()
            .from(inventoryStock)
            .where(and(eq(inventoryStock.itemId, l.itemId), eq(inventoryStock.warehouseId, l.warehouseId)))
            .limit(1);
          const onHand = (stock?.quantityOnHand ?? 0) - (reserved.get(key) ?? 0);
          if (l.quantity > onHand) {
            userError = t("acctSales.error.insufficientStock", {
              sku: item.sku,
              onHand,
              requested: l.quantity,
            });
            throw new Error(userError);
          }
          reserved.set(key, (reserved.get(key) ?? 0) + l.quantity);
          costLines.push({ itemId: l.itemId, warehouseId: l.warehouseId, quantity: l.quantity, item, totalCost: (stock?.averageCostCents ?? 0) * l.quantity });
        }

        const positiveCostLines = costLines.filter((cl) => cl.totalCost > 0);
        let cogsEntryId: number | null = null;
        if (positiveCostLines.length > 0) {
          cogsEntryId = await postJournalEntry(tx, {
            companyId,
            entryDate: issueDate,
            memo: `Cost of goods sold — ${invoiceNumber}`,
            lines: positiveCostLines.flatMap((cl) => [
              { coaAccountId: cl.item.cogsAccountId, direction: "debit" as const, amountCents: cl.totalCost, memo: `COGS — ${cl.item.sku}` },
              { coaAccountId: cl.item.inventoryAccountId, direction: "credit" as const, amountCents: cl.totalCost, memo: `Inventory — ${cl.item.sku}` },
            ]),
            source: "manual",
            createdByUserId: session.user.id,
            actorName: actorName(session),
          });
        }
        for (const cl of costLines) {
          await applyStockMovement(tx, {
            companyId,
            itemId: cl.itemId,
            warehouseId: cl.warehouseId,
            quantity: -cl.quantity,
            movementType: "Issue",
            referenceType: "invoice",
            referenceId: invoice.id,
            journalEntryId: cogsEntryId ?? entryId,
            memo: `${invoiceNumber} — ${cl.item.sku}`,
            createdByUserId: session.user.id,
          });
        }
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Invoice issued",
        detail: `${invoiceNumber} to ${customer.name}, ${formatCents(totalCents)}, due ${dueDate}.`,
      });
    });
  } catch {
    return { error: userError ?? t("acctSales.invoice.error.create") };
  }

  revalidateAccounting();
  return {
    success: t("acctSales.invoice.success.created"),
    createdInvoiceId,
    createdInvoiceNumber,
  };
}

export async function recordInvoicePaymentAction(
  _prevState: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const invoiceId = Number(formData.get("invoiceId"));
  const paymentDate = String(formData.get("paymentDate") ?? "");
  const depositToAccountId = Number(formData.get("depositToAccountId"));
  if (!Number.isInteger(invoiceId)) return { error: t("acctSales.error.invalidRequest") };
  if (!paymentDate) return { error: t("acctSales.error.paymentDateRequired") };
  if (!Number.isInteger(depositToAccountId)) return { error: t("acctSales.error.chooseDepositAccount") };

  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: t("acctSales.error.invalidAmount") };

  const [invoice] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId)))
    .limit(1);
  if (!invoice) return { error: t("acctSales.error.invoiceNotFound") };
  if (invoice.status === "Voided") return { error: t("acctSales.invoice.error.voided") };
  if (invoice.status === "Paid") return { error: t("acctSales.invoice.error.fullyPaid") };

  // Includes any credit note already allocated against this invoice
  // (Phase 17), not just cash payments — see src/lib/ar.ts.
  const paidSoFar = await invoicePaidCents(db, invoiceId);
  const remainingCents = invoice.totalCents - paidSoFar;
  if (amountCents > remainingCents) {
    return {
      error: t("acctSales.invoice.error.amountExceedsRemaining", { amount: formatCents(remainingCents) }),
    };
  }

  const [depositAccount] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, depositToAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!depositAccount) return { error: t("acctSales.error.depositAccountNotFound") };

  const [arAccount] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, "1103")))
    .limit(1);
  if (!arAccount) return { error: t("acctSales.error.noArAccountShort") };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: paymentDate,
        memo: `Payment received — ${invoice.invoiceNumber}`,
        lines: [
          { coaAccountId: depositAccount.id, direction: "debit", amountCents },
          { coaAccountId: arAccount.id, direction: "credit", amountCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx.insert(invoicePayments).values({
        invoiceId,
        paymentDate,
        amountCents,
        depositToAccountId,
        journalEntryId: entryId,
        createdByUserId: session.user.id,
      });

      const newPaidTotal = paidSoFar + amountCents;
      const newStatus = newPaidTotal >= invoice.totalCents ? "Paid" : "PartiallyPaid";
      await tx.update(invoices).set({ status: newStatus }).where(eq(invoices.id, invoiceId));

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Invoice payment recorded",
        detail: `${invoice.invoiceNumber}: ${formatCents(amountCents)} received, now ${newStatus}.`,
      });
    });
  } catch {
    return { error: t("acctSales.invoice.error.recordPayment") };
  }

  revalidateAccounting();
  return { success: t("acctSales.invoice.success.paymentRecorded") };
}

/**
 * Sends an invoice PDF with a payment reminder message. Used both by the
 * row-level reminder button (one invoiceId) and by the overdue bulk action
 * (one hidden invoiceId per overdue row). Only open invoices belonging to
 * the signed-in company with a valid customer email are sent; the rest are
 * counted as skipped so the UI can tell the user.
 */
export async function sendInvoiceReminderAction(
  _prevState: InvoiceReminderState,
  formData: FormData,
): Promise<InvoiceReminderState> {
  const { t, lang } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const invoiceIds = Array.from(
    new Set(
      formData
        .getAll("invoiceId")
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value > 0),
    ),
  );
  if (invoiceIds.length === 0) {
    return { error: t("acctSales.reminder.error.noInvoices") };
  }

  const rows = await db
    .select({ invoice: invoices, customerEmail: customers.email })
    .from(invoices)
    .innerJoin(customers, eq(invoices.customerId, customers.id))
    .where(and(eq(invoices.companyId, companyId), eq(customers.companyId, companyId), inArray(invoices.id, invoiceIds)));

  let sentCount = 0;
  let skippedCount = 0;
  const dueDateFormat = new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", {
    dateStyle: "long",
    timeZone: "Asia/Jakarta",
  });

  for (const { invoice, customerEmail } of rows) {
    if (invoice.status === "Voided" || invoice.status === "Paid") {
      skippedCount += 1;
      continue;
    }
    const email = customerEmail?.trim();
    if (!email || !REMINDER_EMAIL_RE.test(email)) {
      skippedCount += 1;
      continue;
    }
    const paidSoFar = await invoicePaidCents(db, invoice.id);
    const remainingCents = invoice.totalCents - paidSoFar;
    if (remainingCents <= 0) {
      skippedCount += 1;
      continue;
    }
    const source = await loadDocumentPdfData("invoice", invoice.id, companyId);
    if (!source) {
      skippedCount += 1;
      continue;
    }
    let pdfBytes: Uint8Array;
    try {
      pdfBytes = await buildDocumentPdf({ ...source.input, lang });
    } catch {
      skippedCount += 1;
      continue;
    }
    const dueDateValue = new Date(`${invoice.dueDate}T00:00:00+07:00`);
    const dueDateLabel = Number.isNaN(dueDateValue.getTime()) ? invoice.dueDate : dueDateFormat.format(dueDateValue);
    const message = t("acctSales.reminder.message", {
      number: invoice.invoiceNumber,
      amount: formatCents(remainingCents),
      dueDate: dueDateLabel,
    });
    try {
      await sendDocumentPdfEmail({
        to: email,
        companyName: source.input.company.name,
        docLabel: "Invoice",
        docNumber: invoice.invoiceNumber,
        message,
        pdfBytes,
        fileName: source.suggestedFileName,
        lang,
      });
      await db.insert(auditLog).values({
        companyId,
        userName: actorName(session),
        action: "Invoice reminder sent",
        detail: `${invoice.invoiceNumber} to ${email}.`,
      });
      sentCount += 1;
    } catch {
      skippedCount += 1;
    }
  }

  if (sentCount === 0) {
    return { error: t("acctSales.reminder.noneSent"), skippedCount };
  }
  return {
    success: t("acctSales.reminder.sent", { count: sentCount }),
    sentCount,
    skippedCount,
  };
}

export async function voidInvoiceAction(_prevState: InvoiceFormState, formData: FormData): Promise<InvoiceFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return {
      error: t("acctSales.invoice.error.forbiddenVoid", { role: roleLabel(session.user.role) }),
    };
  }

  const invoiceId = Number(formData.get("invoiceId"));
  if (!Number.isInteger(invoiceId)) return { error: t("acctSales.error.invalidRequest") };

  const [invoice] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId)))
    .limit(1);
  if (!invoice) return { error: t("acctSales.error.invoiceNotFound") };
  if (invoice.status === "Voided") return { error: t("acctSales.invoice.error.alreadyVoided") };

  const [{ paymentCount }] = await db
    .select({ paymentCount: sql<string>`COUNT(*)` })
    .from(invoicePayments)
    .where(eq(invoicePayments.invoiceId, invoiceId));
  const [{ creditCount }] = await db
    .select({ creditCount: sql<string>`COUNT(*)` })
    .from(creditNoteApplications)
    .where(eq(creditNoteApplications.invoiceId, invoiceId));
  if (Number(paymentCount) > 0 || Number(creditCount) > 0) {
    return { error: t("acctSales.invoice.error.hasPayments") };
  }

  try {
    await db.transaction(async (tx) => {
      await voidJournalEntry(tx, {
        entryId: invoice.journalEntryId,
        companyId,
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });
      await tx.update(invoices).set({ status: "Voided" }).where(eq(invoices.id, invoiceId));
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Invoice voided",
        detail: invoice.invoiceNumber,
      });
    });
  } catch {
    return { error: t("acctSales.invoice.error.void") };
  }

  revalidateAccounting();
  return { success: t("acctSales.invoice.success.voided") };
}
