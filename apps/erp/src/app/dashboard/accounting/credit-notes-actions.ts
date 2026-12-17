"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { chartOfAccounts, creditNoteApplications, creditNoteLines, creditNoteRefunds, creditNotes, customers, invoices } from "@nalara/db/schema";
import { db } from "@nalara/db";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { DEFAULT_PPN_RATE, postJournalEntry, voidJournalEntry } from "@nalara/accounting-core";
import { invoicePaidCents } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";
import { salesAuthErrorKey } from "./auth-error-key";

/**
 * Credit Notes (Phase 17) — see the schema comment on `creditNotes` in
 * src/db/schema.ts for the full accounting rationale. Issuing posts
 * immediately (Dr each line's revenue account + Dr VAT Output if PPN /
 * Cr Accounts Receivable), the same reduction-of-what's-owed a cash
 * payment would cause. Allocating against an invoice is bookkeeping only
 * (creditNoteApplications, no journal entry) and recomputes that
 * invoice's status through src/lib/ar.ts so it stays in lockstep with
 * cash payments. Any amount never allocated can be refunded in cash
 * (Dr Accounts Receivable / Cr paid-from account), closing the credit
 * note's remaining balance back to zero.
 */

export type CreditNoteFormState = { error?: string; success?: string } | undefined;

const CREDIT_NOTE_STATUS_KEYS: Record<string, string> = {
  Open: "acctSales.creditNote.status.Open",
  Closed: "acctSales.creditNote.status.Closed",
  Voided: "acctSales.creditNote.status.Voided",
};

const INVOICE_STATUS_KEYS: Record<string, string> = {
  Unpaid: "acctSales.invoice.status.Unpaid",
  PartiallyPaid: "acctSales.invoice.status.PartiallyPaid",
  Paid: "acctSales.invoice.status.Paid",
  Voided: "acctSales.invoice.status.Voided",
  Overdue: "acctSales.invoice.status.Overdue",
};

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

async function creditNoteRemainingCents(creditNoteId: number, totalCents: number): Promise<number> {
  const [{ applied }] = await db
    .select({ applied: sql<string>`COALESCE(SUM(${creditNoteApplications.amountCents}), 0)` })
    .from(creditNoteApplications)
    .where(eq(creditNoteApplications.creditNoteId, creditNoteId));
  const [{ refunded }] = await db
    .select({ refunded: sql<string>`COALESCE(SUM(${creditNoteRefunds.amountCents}), 0)` })
    .from(creditNoteRefunds)
    .where(eq(creditNoteRefunds.creditNoteId, creditNoteId));
  return totalCents - Number(applied) - Number(refunded);
}

export async function createCreditNoteAction(_prevState: CreditNoteFormState, formData: FormData): Promise<CreditNoteFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const customerId = Number(formData.get("customerId"));
  const issueDate = String(formData.get("issueDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  const relatedInvoiceRaw = String(formData.get("relatedInvoiceId") ?? "").trim();
  const relatedInvoiceId = relatedInvoiceRaw ? Number(relatedInvoiceRaw) : null;
  if (!Number.isInteger(customerId)) return { error: t("acctSales.error.chooseCustomer") };
  if (!issueDate) return { error: t("acctSales.error.issueDateRequired") };

  const [customer] = await db.select().from(customers).where(and(eq(customers.id, customerId), eq(customers.companyId, companyId))).limit(1);
  if (!customer) return { error: t("acctSales.error.customerNotFound") };

  if (relatedInvoiceId !== null) {
    if (!Number.isInteger(relatedInvoiceId)) return { error: t("acctSales.creditNote.error.invalidRelatedInvoice") };
    const [inv] = await db.select().from(invoices).where(and(eq(invoices.id, relatedInvoiceId), eq(invoices.companyId, companyId), eq(invoices.customerId, customerId))).limit(1);
    if (!inv) return { error: t("acctSales.creditNote.error.invoiceOtherCustomer") };
  }

  const descriptions = formData.getAll("lineDescription").map(String);
  const quantities = formData.getAll("lineQuantity").map(String);
  const unitPrices = formData.getAll("lineUnitPrice").map(String);
  const revenueAccountIds = formData.getAll("lineRevenueAccountId").map(String);

  const lines: { description: string; quantity: number; unitPriceCents: number; amountCents: number; revenueAccountId: number }[] = [];
  for (let i = 0; i < descriptions.length; i++) {
    const description = descriptions[i]?.trim();
    const rawUnitPrice = unitPrices[i];
    if (!description && (!rawUnitPrice || !rawUnitPrice.trim())) continue;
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
    lines.push({ description, quantity, unitPriceCents, amountCents: quantity * unitPriceCents, revenueAccountId });
  }
  if (lines.length === 0) return { error: t("acctSales.error.noLines") };

  const subtotalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);
  const includePpn = formData.get("includePpn") === "on";
  let ppnCents = 0;
  let ppnAccount: Awaited<ReturnType<typeof findAccountByCode>> = null;
  if (includePpn) {
    ppnAccount = await findAccountByCode(companyId, "2103");
    if (!ppnAccount) return { error: t("acctSales.error.noVatOutputAccount") };
    const ratePercent = Number(String(formData.get("ppnRatePercent") ?? ""));
    const rate = Number.isFinite(ratePercent) && ratePercent > 0 ? ratePercent / 100 : DEFAULT_PPN_RATE;
    ppnCents = Math.round(subtotalCents * rate);
  }
  const totalCents = subtotalCents + ppnCents;

  const arAccount = await findAccountByCode(companyId, "1103");
  if (!arAccount) return { error: t("acctSales.error.noArAccount") };

  const journalLines = [
    ...lines.map((l) => ({ coaAccountId: l.revenueAccountId, direction: "debit" as const, amountCents: l.amountCents, memo: l.description })),
    { coaAccountId: arAccount.id, direction: "credit" as const, amountCents: totalCents, memo: `Credit note — ${customer.name}` },
  ];
  if (ppnCents > 0 && ppnAccount) {
    journalLines.unshift({ coaAccountId: ppnAccount.id, direction: "debit" as const, amountCents: ppnCents, memo: "PPN Keluaran (reversal)" });
  }

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: issueDate,
        memo: memo || `Credit note to ${customer.name}`,
        lines: journalLines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      const [creditNote] = await tx
        .insert(creditNotes)
        .values({
          companyId,
          customerId,
          creditNoteNumber: "PENDING",
          issueDate,
          memo: memo || null,
          relatedInvoiceId,
          subtotalCents,
          ppnCents,
          totalCents,
          status: "Open",
          journalEntryId: entryId,
          createdByUserId: session.user.id,
        })
        .returning({ id: creditNotes.id });

      const creditNoteNumber = `CN-${String(creditNote.id).padStart(6, "0")}`;
      await tx.update(creditNotes).set({ creditNoteNumber }).where(eq(creditNotes.id, creditNote.id));

      await tx.insert(creditNoteLines).values(
        lines.map((l, index) => ({
          creditNoteId: creditNote.id,
          description: l.description,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          amountCents: l.amountCents,
          revenueAccountId: l.revenueAccountId,
          sortOrder: index,
        })),
      );

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Credit note issued",
        detail: `${creditNoteNumber} to ${customer.name}, ${formatCents(totalCents)}.`,
      });
    });
  } catch {
    return { error: t("acctSales.creditNote.error.create") };
  }

  revalidateAccounting();
  return { success: t("acctSales.creditNote.success.created") };
}

export async function allocateCreditNoteAction(_prevState: CreditNoteFormState, formData: FormData): Promise<CreditNoteFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const creditNoteId = Number(formData.get("creditNoteId"));
  const invoiceId = Number(formData.get("invoiceId"));
  const appliedDate = String(formData.get("appliedDate") ?? "");
  if (!Number.isInteger(creditNoteId) || !Number.isInteger(invoiceId)) return { error: t("acctSales.error.invalidRequest") };
  if (!appliedDate) return { error: t("acctSales.error.dateRequired") };
  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: t("acctSales.error.invalidAmount") };

  const [creditNote] = await db.select().from(creditNotes).where(and(eq(creditNotes.id, creditNoteId), eq(creditNotes.companyId, companyId))).limit(1);
  if (!creditNote) return { error: t("acctSales.error.creditNoteNotFound") };
  if (creditNote.status !== "Open") {
    const statusKey = CREDIT_NOTE_STATUS_KEYS[creditNote.status];
    return {
      error: t("acctSales.creditNote.error.status", {
        status: statusKey ? t(statusKey) : creditNote.status,
      }),
    };
  }

  const [invoice] = await db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId))).limit(1);
  if (!invoice) return { error: t("acctSales.error.invoiceNotFound") };
  if (invoice.customerId !== creditNote.customerId) {
    return { error: t("acctSales.creditNote.error.invoiceBelongsToOther") };
  }
  if (invoice.status === "Voided" || invoice.status === "Paid") {
    const statusKey = INVOICE_STATUS_KEYS[invoice.status];
    return {
      error: t("acctSales.creditNote.error.invoiceStatus", {
        status: statusKey ? t(statusKey) : invoice.status,
      }),
    };
  }

  const creditRemaining = await creditNoteRemainingCents(creditNoteId, creditNote.totalCents);
  if (amountCents > creditRemaining) {
    return {
      error: t("acctSales.creditNote.error.creditRemaining", { amount: formatCents(creditRemaining) }),
    };
  }

  const invoicePaidSoFar = await invoicePaidCents(db, invoiceId);
  const invoiceRemaining = invoice.totalCents - invoicePaidSoFar;
  if (amountCents > invoiceRemaining) {
    return {
      error: t("acctSales.creditNote.error.invoiceRemaining", { amount: formatCents(invoiceRemaining) }),
    };
  }

  try {
    await db.transaction(async (tx) => {
      await tx.insert(creditNoteApplications).values({
        creditNoteId,
        invoiceId,
        amountCents,
        appliedDate,
        createdByUserId: session.user.id,
      });

      const newInvoicePaid = invoicePaidSoFar + amountCents;
      const newInvoiceStatus = newInvoicePaid >= invoice.totalCents ? "Paid" : "PartiallyPaid";
      await tx.update(invoices).set({ status: newInvoiceStatus }).where(eq(invoices.id, invoiceId));

      const newCreditRemaining = creditRemaining - amountCents;
      if (newCreditRemaining <= 0) {
        await tx.update(creditNotes).set({ status: "Closed" }).where(eq(creditNotes.id, creditNoteId));
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Credit note allocated to invoice",
        detail: `${creditNote.creditNoteNumber} -> ${invoice.invoiceNumber}, ${formatCents(amountCents)}.`,
      });
    });
  } catch {
    return { error: t("acctSales.creditNote.error.allocate") };
  }

  revalidateAccounting();
  return { success: t("acctSales.creditNote.success.allocated") };
}

export async function refundCreditNoteAction(_prevState: CreditNoteFormState, formData: FormData): Promise<CreditNoteFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return {
      error: t("acctSales.creditNote.error.forbiddenRefund", { role: roleLabel(session.user.role) }),
    };
  }

  const creditNoteId = Number(formData.get("creditNoteId"));
  const refundDate = String(formData.get("refundDate") ?? "");
  const paidFromAccountId = Number(formData.get("paidFromAccountId"));
  if (!Number.isInteger(creditNoteId)) return { error: t("acctSales.error.invalidRequest") };
  if (!refundDate) return { error: t("acctSales.error.dateRequired") };
  if (!Number.isInteger(paidFromAccountId)) {
    return { error: t("acctSales.creditNote.error.chooseRefundAccount") };
  }
  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: t("acctSales.error.invalidAmount") };

  const [creditNote] = await db.select().from(creditNotes).where(and(eq(creditNotes.id, creditNoteId), eq(creditNotes.companyId, companyId))).limit(1);
  if (!creditNote) return { error: t("acctSales.error.creditNoteNotFound") };
  if (creditNote.status !== "Open") {
    const statusKey = CREDIT_NOTE_STATUS_KEYS[creditNote.status];
    return {
      error: t("acctSales.creditNote.error.status", {
        status: statusKey ? t(statusKey) : creditNote.status,
      }),
    };
  }

  const remaining = await creditNoteRemainingCents(creditNoteId, creditNote.totalCents);
  if (amountCents > remaining) {
    return {
      error: t("acctSales.creditNote.error.creditRemaining", { amount: formatCents(remaining) }),
    };
  }

  const [paidFromAccount] = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.id, paidFromAccountId), eq(chartOfAccounts.companyId, companyId))).limit(1);
  if (!paidFromAccount) return { error: t("acctSales.error.accountNotFound") };

  const arAccount = await findAccountByCode(companyId, "1103");
  if (!arAccount) return { error: t("acctSales.error.noArAccountShort") };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: refundDate,
        memo: `Credit note refund — ${creditNote.creditNoteNumber}`,
        lines: [
          { coaAccountId: arAccount.id, direction: "debit", amountCents },
          { coaAccountId: paidFromAccount.id, direction: "credit", amountCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx.insert(creditNoteRefunds).values({
        creditNoteId,
        refundDate,
        amountCents,
        paidFromAccountId,
        journalEntryId: entryId,
        createdByUserId: session.user.id,
      });

      const newRemaining = remaining - amountCents;
      if (newRemaining <= 0) {
        await tx.update(creditNotes).set({ status: "Closed" }).where(eq(creditNotes.id, creditNoteId));
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Credit note refunded",
        detail: `${creditNote.creditNoteNumber}: ${formatCents(amountCents)} refunded.`,
      });
    });
  } catch {
    return { error: t("acctSales.creditNote.error.refund") };
  }

  revalidateAccounting();
  return { success: t("acctSales.creditNote.success.refunded") };
}

export async function voidCreditNoteAction(_prevState: CreditNoteFormState, formData: FormData): Promise<CreditNoteFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return {
      error: t("acctSales.creditNote.error.forbiddenVoid", { role: roleLabel(session.user.role) }),
    };
  }

  const creditNoteId = Number(formData.get("creditNoteId"));
  if (!Number.isInteger(creditNoteId)) return { error: t("acctSales.error.invalidRequest") };

  const [creditNote] = await db.select().from(creditNotes).where(and(eq(creditNotes.id, creditNoteId), eq(creditNotes.companyId, companyId))).limit(1);
  if (!creditNote) return { error: t("acctSales.error.creditNoteNotFound") };
  if (creditNote.status === "Voided") return { error: t("acctSales.creditNote.error.alreadyVoided") };

  const remaining = await creditNoteRemainingCents(creditNoteId, creditNote.totalCents);
  if (remaining < creditNote.totalCents) {
    return { error: t("acctSales.creditNote.error.partiallyUsed") };
  }

  try {
    await db.transaction(async (tx) => {
      await voidJournalEntry(tx, { entryId: creditNote.journalEntryId, companyId, createdByUserId: session.user.id, actorName: actorName(session) });
      await tx.update(creditNotes).set({ status: "Voided" }).where(eq(creditNotes.id, creditNoteId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "Credit note voided", detail: creditNote.creditNoteNumber });
    });
  } catch {
    return { error: t("acctSales.creditNote.error.void") };
  }

  revalidateAccounting();
  return { success: t("acctSales.creditNote.success.voided") };
}
