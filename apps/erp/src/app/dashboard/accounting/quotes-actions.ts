"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, customers, inventoryItems, inventoryStock, invoiceLines, invoices, quoteLines, quotes } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { DEFAULT_PPN_RATE, postJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { convertForeignCentsToIdrCents, getEffectiveExchangeRate, isForeignCurrency } from "@/lib/exchange-rates";
import { applyStockMovement } from "./inventory-actions";

/**
 * Quotes (Phase 17, sales automation) — a pre-accounting document, the
 * mirror of Invoices but nothing posts to the ledger until it's converted.
 * Draft -> Sent -> Accepted/Declined; an Accepted quote can be converted
 * to a real invoice (convertQuoteToInvoiceAction), which posts exactly the
 * journal entry createInvoiceAction would have posted by hand. A quote's
 * lines are stored the same shape as invoice_lines (including optional
 * inventory item/warehouse and multi-currency) so conversion is a
 * straight copy of the quote's own already-computed figures, not a
 * re-entry — stock availability and PPN accounts are still checked fresh
 * at conversion time, since time may have passed since the quote was made.
 */

export type QuoteFormState = { error?: string; success?: string } | undefined;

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

export async function createQuoteAction(_prevState: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const customerId = Number(formData.get("customerId"));
  const issueDate = String(formData.get("issueDate") ?? "");
  const expiryDate = String(formData.get("expiryDate") ?? "").trim() || null;
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(customerId)) return { error: "Choose a customer." };
  if (!issueDate) return { error: "Issue date is required." };

  const [customer] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.companyId, companyId)))
    .limit(1);
  if (!customer) return { error: "Customer not found." };

  const descriptions = formData.getAll("lineDescription").map(String);
  const quantities = formData.getAll("lineQuantity").map(String);
  const unitPrices = formData.getAll("lineUnitPrice").map(String);
  const revenueAccountIds = formData.getAll("lineRevenueAccountId").map(String);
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
    if (!description && (!rawUnitPrice || !rawUnitPrice.trim())) continue;

    if (!description) return { error: `Line ${i + 1}: enter a description.` };

    const quantity = Number(quantities[i] ?? "1");
    if (!Number.isInteger(quantity) || quantity <= 0) return { error: `Line ${i + 1}: enter a valid quantity.` };

    const unitPriceCents = parseAmountToCents(rawUnitPrice ?? "");
    if (unitPriceCents === null || unitPriceCents <= 0) return { error: `Line ${i + 1}: enter a valid unit price.` };

    const revenueAccountId = Number(revenueAccountIds[i]);
    if (!Number.isInteger(revenueAccountId)) return { error: `Line ${i + 1}: choose a revenue account.` };

    let itemId: number | null = null;
    let warehouseId: number | null = null;
    const rawItemId = itemIdsRaw[i];
    if (rawItemId && rawItemId.trim()) {
      itemId = Number(rawItemId);
      if (!Number.isInteger(itemId)) return { error: `Line ${i + 1}: invalid inventory item.` };
      warehouseId = Number(warehouseIdsRaw[i]);
      if (!Number.isInteger(warehouseId)) return { error: `Line ${i + 1}: choose a warehouse to sell this item from.` };
    }

    lines.push({ description, quantity, unitPriceCents, amountCents: quantity * unitPriceCents, revenueAccountId, itemId, warehouseId });
  }
  if (lines.length === 0) return { error: "Add at least one line item." };

  const currency = String(formData.get("currency") ?? "IDR").trim() || "IDR";
  let exchangeRateMicros = 1_000_000;
  let foreignSubtotalCents: number | null = null;
  if (currency !== "IDR") {
    if (!isForeignCurrency(currency)) return { error: "Unsupported currency." };
    const rateDateInput = String(formData.get("rateDate") ?? "").trim() || issueDate;
    const rate = await getEffectiveExchangeRate(db, { companyId, currency, onOrBeforeDate: rateDateInput });
    if (!rate) {
      return { error: `No exchange rate on file for ${currency} on or before ${rateDateInput} — add one on the Exchange Rates tab first.` };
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
  let ppnRateUsed = 0;
  if (includePpn) {
    const ratePercent = Number(String(formData.get("ppnRatePercent") ?? ""));
    ppnRateUsed = Number.isFinite(ratePercent) && ratePercent > 0 ? ratePercent / 100 : DEFAULT_PPN_RATE;
    ppnCents = Math.round(subtotalCents * ppnRateUsed);
  }
  const totalCents = subtotalCents + ppnCents;

  const foreignPpnCents = foreignSubtotalCents !== null && includePpn ? Math.round(foreignSubtotalCents * ppnRateUsed) : foreignSubtotalCents !== null ? 0 : null;
  const foreignTotalCents = foreignSubtotalCents !== null ? foreignSubtotalCents + (foreignPpnCents ?? 0) : null;

  try {
    await db.transaction(async (tx) => {
      const [quote] = await tx
        .insert(quotes)
        .values({
          companyId,
          customerId,
          quoteNumber: "PENDING",
          issueDate,
          expiryDate,
          memo: memo || null,
          subtotalCents,
          ppnCents,
          totalCents,
          status: "Draft",
          createdByUserId: session.user.id,
          currency,
          exchangeRateMicros,
          foreignSubtotalCents,
          foreignPpnCents,
          foreignTotalCents,
        })
        .returning({ id: quotes.id });

      const quoteNumber = `QUO-${String(quote.id).padStart(6, "0")}`;
      await tx.update(quotes).set({ quoteNumber }).where(eq(quotes.id, quote.id));

      await tx.insert(quoteLines).values(
        lines.map((l, index) => ({
          quoteId: quote.id,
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

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Quote created",
        detail: `${quoteNumber} to ${customer.name}, ${formatCents(totalCents)}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create this quote." };
  }

  revalidateAccounting();
  return { success: "Quote created." };
}

async function setQuoteStatus(params: {
  quoteId: number;
  companyId: number;
  session: Awaited<ReturnType<typeof requireSession>>;
  allowedFrom: string[];
  newStatus: string;
  actionLabel: string;
}): Promise<QuoteFormState> {
  const { quoteId, companyId, session, allowedFrom, newStatus, actionLabel } = params;
  const [quote] = await db.select().from(quotes).where(and(eq(quotes.id, quoteId), eq(quotes.companyId, companyId))).limit(1);
  if (!quote) return { error: "Quote not found." };
  if (!allowedFrom.includes(quote.status)) return { error: `This quote is ${quote.status.toLowerCase()} — can't ${actionLabel.toLowerCase()} it.` };

  await db.transaction(async (tx) => {
    await tx.update(quotes).set({ status: newStatus }).where(eq(quotes.id, quoteId));
    await logAudit(tx, { companyId, userName: actorName(session), action: actionLabel, detail: quote.quoteNumber });
  });

  revalidateAccounting();
  return { success: `Quote ${newStatus.toLowerCase()}.` };
}

export async function sendQuoteAction(_prevState: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const quoteId = Number(formData.get("quoteId"));
  if (!Number.isInteger(quoteId)) return { error: "Invalid request." };
  return setQuoteStatus({ quoteId, companyId, session, allowedFrom: ["Draft"], newStatus: "Sent", actionLabel: "Quote sent" });
}

export async function acceptQuoteAction(_prevState: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const quoteId = Number(formData.get("quoteId"));
  if (!Number.isInteger(quoteId)) return { error: "Invalid request." };
  return setQuoteStatus({ quoteId, companyId, session, allowedFrom: ["Draft", "Sent"], newStatus: "Accepted", actionLabel: "Quote accepted" });
}

export async function declineQuoteAction(_prevState: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const quoteId = Number(formData.get("quoteId"));
  if (!Number.isInteger(quoteId)) return { error: "Invalid request." };
  return setQuoteStatus({ quoteId, companyId, session, allowedFrom: ["Draft", "Sent"], newStatus: "Declined", actionLabel: "Quote declined" });
}

export async function voidQuoteAction(_prevState: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: voiding a quote requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }
  const quoteId = Number(formData.get("quoteId"));
  if (!Number.isInteger(quoteId)) return { error: "Invalid request." };
  return setQuoteStatus({
    quoteId,
    companyId,
    session,
    allowedFrom: ["Draft", "Sent", "Accepted", "Declined"],
    newStatus: "Voided",
    actionLabel: "Quote voided",
  });
}

export async function convertQuoteToInvoiceAction(_prevState: QuoteFormState, formData: FormData): Promise<QuoteFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: converting a quote to an invoice requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const quoteId = Number(formData.get("quoteId"));
  const issueDate = String(formData.get("issueDate") ?? "");
  const dueDate = String(formData.get("dueDate") ?? "");
  if (!Number.isInteger(quoteId)) return { error: "Invalid request." };
  if (!issueDate) return { error: "Issue date is required." };
  if (!dueDate) return { error: "Due date is required." };

  const [quote] = await db.select().from(quotes).where(and(eq(quotes.id, quoteId), eq(quotes.companyId, companyId))).limit(1);
  if (!quote) return { error: "Quote not found." };
  if (quote.status !== "Accepted") return { error: "Only an Accepted quote can be converted to an invoice." };

  const [customer] = await db.select().from(customers).where(eq(customers.id, quote.customerId)).limit(1);
  if (!customer) return { error: "Customer not found." };

  const lines = await db.select().from(quoteLines).where(eq(quoteLines.quoteId, quoteId)).orderBy(quoteLines.sortOrder);
  if (lines.length === 0) return { error: "This quote has no line items." };

  const arAccount = await findAccountByCode(companyId, "1103");
  if (!arAccount) return { error: 'No "Accounts Receivable" account found on your Chart of Accounts (code 1103).' };
  let ppnAccount: Awaited<ReturnType<typeof findAccountByCode>> = null;
  if (quote.ppnCents > 0) {
    ppnAccount = await findAccountByCode(companyId, "2103");
    if (!ppnAccount) return { error: 'No "VAT Output (PPN Keluaran)" account found on your Chart of Accounts (code 2103).' };
  }

  const journalLines = [
    { coaAccountId: arAccount.id, direction: "debit" as const, amountCents: quote.totalCents, memo: `Invoice — ${customer.name}` },
    ...lines.map((l) => ({
      coaAccountId: l.revenueAccountId,
      direction: "credit" as const,
      amountCents: l.amountCents,
      memo: l.description,
    })),
  ];
  if (quote.ppnCents > 0 && ppnAccount) {
    journalLines.push({ coaAccountId: ppnAccount.id, direction: "credit" as const, amountCents: quote.ppnCents, memo: "PPN Keluaran" });
  }

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: issueDate,
        memo: quote.memo || `Invoice to ${customer.name}`,
        lines: journalLines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      const [invoice] = await tx
        .insert(invoices)
        .values({
          companyId,
          customerId: quote.customerId,
          invoiceNumber: "PENDING",
          issueDate,
          dueDate,
          memo: quote.memo,
          subtotalCents: quote.subtotalCents,
          ppnCents: quote.ppnCents,
          totalCents: quote.totalCents,
          status: "Unpaid",
          journalEntryId: entryId,
          createdByUserId: session.user.id,
          currency: quote.currency,
          exchangeRateMicros: quote.exchangeRateMicros,
          foreignSubtotalCents: quote.foreignSubtotalCents,
          foreignPpnCents: quote.foreignPpnCents,
          foreignTotalCents: quote.foreignTotalCents,
        })
        .returning({ id: invoices.id });

      const invoiceNumber = `INV-${String(invoice.id).padStart(6, "0")}`;
      await tx.update(invoices).set({ invoiceNumber }).where(eq(invoices.id, invoice.id));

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

      // Same stock-issuing/COGS block as createInvoiceAction — checked
      // fresh here since stock may have moved since the quote was made.
      const itemLines = lines.filter((l): l is typeof l & { itemId: number; warehouseId: number } => l.itemId !== null && l.warehouseId !== null);
      if (itemLines.length > 0) {
        const itemIds = [...new Set(itemLines.map((l) => l.itemId))];
        const itemRows = await tx.select().from(inventoryItems).where(and(eq(inventoryItems.companyId, companyId), inArray(inventoryItems.id, itemIds)));
        const itemById = new Map(itemRows.map((it) => [it.id, it]));

        const costLines: { itemId: number; warehouseId: number; quantity: number; item: (typeof itemRows)[number]; totalCost: number }[] = [];
        const reserved = new Map<string, number>();
        for (const l of itemLines) {
          const item = itemById.get(l.itemId);
          if (!item) throw new Error("Inventory item not found.");
          const key = `${l.itemId}:${l.warehouseId}`;
          const [stock] = await tx
            .select()
            .from(inventoryStock)
            .where(and(eq(inventoryStock.itemId, l.itemId), eq(inventoryStock.warehouseId, l.warehouseId)))
            .limit(1);
          const onHand = (stock?.quantityOnHand ?? 0) - (reserved.get(key) ?? 0);
          if (l.quantity > onHand) {
            throw new Error(`Not enough stock for ${item.sku} (${onHand} on hand, ${l.quantity} requested).`);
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

      await tx.update(quotes).set({ status: "ConvertedToInvoice", convertedInvoiceId: invoice.id }).where(eq(quotes.id, quoteId));

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Quote converted to invoice",
        detail: `${quote.quoteNumber} -> ${invoiceNumber}, ${formatCents(quote.totalCents)}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not convert this quote." };
  }

  revalidateAccounting();
  return { success: "Quote converted to invoice." };
}
