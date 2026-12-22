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
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const customerId = Number(formData.get("customerId"));
  const issueDate = String(formData.get("issueDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  const relatedInvoiceRaw = String(formData.get("relatedInvoiceId") ?? "").trim();
  const relatedInvoiceId = relatedInvoiceRaw ? Number(relatedInvoiceRaw) : null;
  if (!Number.isInteger(customerId)) return { error: "Choose a customer." };
  if (!issueDate) return { error: "Issue date is required." };

  const [customer] = await db.select().from(customers).where(and(eq(customers.id, customerId), eq(customers.companyId, companyId))).limit(1);
  if (!customer) return { error: "Customer not found." };

  if (relatedInvoiceId !== null) {
    if (!Number.isInteger(relatedInvoiceId)) return { error: "Invalid related invoice." };
    const [inv] = await db.select().from(invoices).where(and(eq(invoices.id, relatedInvoiceId), eq(invoices.companyId, companyId), eq(invoices.customerId, customerId))).limit(1);
    if (!inv) return { error: "That invoice doesn't belong to this customer." };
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
    if (!description) return { error: `Line ${i + 1}: enter a description.` };
    const quantity = Number(quantities[i] ?? "1");
    if (!Number.isInteger(quantity) || quantity <= 0) return { error: `Line ${i + 1}: enter a valid quantity.` };
    const unitPriceCents = parseAmountToCents(rawUnitPrice ?? "");
    if (unitPriceCents === null || unitPriceCents <= 0) return { error: `Line ${i + 1}: enter a valid unit price.` };
    const revenueAccountId = Number(revenueAccountIds[i]);
    if (!Number.isInteger(revenueAccountId)) return { error: `Line ${i + 1}: choose a revenue account.` };
    lines.push({ description, quantity, unitPriceCents, amountCents: quantity * unitPriceCents, revenueAccountId });
  }
  if (lines.length === 0) return { error: "Add at least one line item." };

  const subtotalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);
  const includePpn = formData.get("includePpn") === "on";
  let ppnCents = 0;
  let ppnAccount: Awaited<ReturnType<typeof findAccountByCode>> = null;
  if (includePpn) {
    ppnAccount = await findAccountByCode(companyId, "2103");
    if (!ppnAccount) return { error: 'No "VAT Output (PPN Keluaran)" account found on your Chart of Accounts (code 2103).' };
    const ratePercent = Number(String(formData.get("ppnRatePercent") ?? ""));
    const rate = Number.isFinite(ratePercent) && ratePercent > 0 ? ratePercent / 100 : DEFAULT_PPN_RATE;
    ppnCents = Math.round(subtotalCents * rate);
  }
  const totalCents = subtotalCents + ppnCents;

  const arAccount = await findAccountByCode(companyId, "1103");
  if (!arAccount) return { error: 'No "Accounts Receivable" account found on your Chart of Accounts (code 1103).' };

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
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create this credit note." };
  }

  revalidateAccounting();
  return { success: "Credit note issued." };
}

export async function allocateCreditNoteAction(_prevState: CreditNoteFormState, formData: FormData): Promise<CreditNoteFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const creditNoteId = Number(formData.get("creditNoteId"));
  const invoiceId = Number(formData.get("invoiceId"));
  const appliedDate = String(formData.get("appliedDate") ?? "");
  if (!Number.isInteger(creditNoteId) || !Number.isInteger(invoiceId)) return { error: "Invalid request." };
  if (!appliedDate) return { error: "Date is required." };
  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: "Enter a valid, positive amount." };

  const [creditNote] = await db.select().from(creditNotes).where(and(eq(creditNotes.id, creditNoteId), eq(creditNotes.companyId, companyId))).limit(1);
  if (!creditNote) return { error: "Credit note not found." };
  if (creditNote.status !== "Open") return { error: `This credit note is ${creditNote.status.toLowerCase()}.` };

  const [invoice] = await db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId))).limit(1);
  if (!invoice) return { error: "Invoice not found." };
  if (invoice.customerId !== creditNote.customerId) return { error: "This invoice belongs to a different customer." };
  if (invoice.status === "Voided" || invoice.status === "Paid") return { error: `This invoice is already ${invoice.status.toLowerCase()}.` };

  const creditRemaining = await creditNoteRemainingCents(creditNoteId, creditNote.totalCents);
  if (amountCents > creditRemaining) return { error: `That's more than the credit note's remaining balance of ${formatCents(creditRemaining)}.` };

  const invoicePaidSoFar = await invoicePaidCents(db, invoiceId);
  const invoiceRemaining = invoice.totalCents - invoicePaidSoFar;
  if (amountCents > invoiceRemaining) return { error: `That's more than the invoice's remaining balance of ${formatCents(invoiceRemaining)}.` };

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
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not allocate this credit note." };
  }

  revalidateAccounting();
  return { success: "Credit note allocated." };
}

export async function refundCreditNoteAction(_prevState: CreditNoteFormState, formData: FormData): Promise<CreditNoteFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: refunding a credit note requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const creditNoteId = Number(formData.get("creditNoteId"));
  const refundDate = String(formData.get("refundDate") ?? "");
  const paidFromAccountId = Number(formData.get("paidFromAccountId"));
  if (!Number.isInteger(creditNoteId)) return { error: "Invalid request." };
  if (!refundDate) return { error: "Date is required." };
  if (!Number.isInteger(paidFromAccountId)) return { error: "Choose which account this was refunded from." };
  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: "Enter a valid, positive amount." };

  const [creditNote] = await db.select().from(creditNotes).where(and(eq(creditNotes.id, creditNoteId), eq(creditNotes.companyId, companyId))).limit(1);
  if (!creditNote) return { error: "Credit note not found." };
  if (creditNote.status !== "Open") return { error: `This credit note is ${creditNote.status.toLowerCase()}.` };

  const remaining = await creditNoteRemainingCents(creditNoteId, creditNote.totalCents);
  if (amountCents > remaining) return { error: `That's more than the credit note's remaining balance of ${formatCents(remaining)}.` };

  const [paidFromAccount] = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.id, paidFromAccountId), eq(chartOfAccounts.companyId, companyId))).limit(1);
  if (!paidFromAccount) return { error: "Account not found." };

  const arAccount = await findAccountByCode(companyId, "1103");
  if (!arAccount) return { error: 'No "Accounts Receivable" account found (code 1103).' };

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
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not refund this credit note." };
  }

  revalidateAccounting();
  return { success: "Refund recorded." };
}

export async function voidCreditNoteAction(_prevState: CreditNoteFormState, formData: FormData): Promise<CreditNoteFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: voiding a credit note requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const creditNoteId = Number(formData.get("creditNoteId"));
  if (!Number.isInteger(creditNoteId)) return { error: "Invalid request." };

  const [creditNote] = await db.select().from(creditNotes).where(and(eq(creditNotes.id, creditNoteId), eq(creditNotes.companyId, companyId))).limit(1);
  if (!creditNote) return { error: "Credit note not found." };
  if (creditNote.status === "Voided") return { error: "This credit note is already voided." };

  const remaining = await creditNoteRemainingCents(creditNoteId, creditNote.totalCents);
  if (remaining < creditNote.totalCents) {
    return { error: "This credit note has been partially or fully allocated/refunded — unallocate that first." };
  }

  try {
    await db.transaction(async (tx) => {
      await voidJournalEntry(tx, { entryId: creditNote.journalEntryId, companyId, createdByUserId: session.user.id, actorName: actorName(session) });
      await tx.update(creditNotes).set({ status: "Voided" }).where(eq(creditNotes.id, creditNoteId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "Credit note voided", detail: creditNote.creditNoteNumber });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not void this credit note." };
  }

  revalidateAccounting();
  return { success: "Credit note voided." };
}
