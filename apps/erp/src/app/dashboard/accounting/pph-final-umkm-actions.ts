"use server";

import { and, eq, gte, lt, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, companyTaxSettings, invoices, pphFinalUmkmPayments, pphFinalUmkmRecords } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry, voidJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { DEFAULT_UMKM_RATE_BPS, calculatePphFinalUmkmCents } from "@/lib/pph-final-umkm";

/**
 * PPh Final UMKM (Phase 20) — the PP 23/2018 (now PP 55/2022) 0.5% final
 * tax on gross monthly turnover, for companies that elect it (see
 * company_tax_settings.pphFinalUmkmEnabled). "Gross turnover" here is
 * every non-voided invoice's subtotalCents (excluding PPN) issued within
 * the chosen calendar month — calculating a period is idempotent
 * (unique on companyId+periodMonth) and posts Dr Final Income Tax
 * Expense (7102) / Cr Final Income Tax Payable (2107) immediately, the
 * same "quick and real" pattern as every other posting action in this
 * app. Paying it off works exactly like paying a bill.
 */

const FINAL_TAX_EXPENSE_CODE = "7102";
const FINAL_TAX_PAYABLE_CODE = "2107";
// Rate + calculation now live in src/lib/pph-final-umkm.ts (task #133 —
// a dependency-free module so the math is unit-testable).
const DEFAULT_RATE_BPS = DEFAULT_UMKM_RATE_BPS;

export type PphFinalUmkmFormState = { error?: string; success?: string } | undefined;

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

function firstOfMonth(yyyyMm: string): string {
  return `${yyyyMm}-01`;
}

function nextMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 1)); // m is 1-based input, Date month is 0-based -> this is next month's 1st
  return d.toISOString().slice(0, 10);
}

export async function calculatePphFinalUmkmAction(_prevState: PphFinalUmkmFormState, formData: FormData): Promise<PphFinalUmkmFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: calculating PPh Final UMKM requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const [settings] = await db.select().from(companyTaxSettings).where(eq(companyTaxSettings.companyId, companyId)).limit(1);
  if (!settings?.pphFinalUmkmEnabled) {
    return { error: "PPh Final UMKM isn't enabled for this company — turn it on in Tax Settings first." };
  }

  const periodInput = String(formData.get("periodMonth") ?? "").trim(); // "YYYY-MM"
  if (!/^\d{4}-\d{2}$/.test(periodInput)) return { error: "Choose a valid month." };
  const periodMonth = firstOfMonth(periodInput);
  const periodEnd = nextMonth(periodInput);

  const [existing] = await db
    .select()
    .from(pphFinalUmkmRecords)
    .where(and(eq(pphFinalUmkmRecords.companyId, companyId), eq(pphFinalUmkmRecords.periodMonth, periodMonth)))
    .limit(1);
  if (existing) return { error: "This period has already been calculated — see the record below." };

  const [{ grossRevenue }] = await db
    .select({ grossRevenue: sql<string>`COALESCE(SUM(${invoices.subtotalCents}), 0)` })
    .from(invoices)
    .where(
      and(
        eq(invoices.companyId, companyId),
        ne(invoices.status, "Voided"),
        gte(invoices.issueDate, periodMonth),
        lt(invoices.issueDate, periodEnd),
      ),
    );
  const grossRevenueCents = Number(grossRevenue);
  if (grossRevenueCents <= 0) return { error: "No invoiced revenue found for this period — nothing to calculate." };

  const taxCents = calculatePphFinalUmkmCents(grossRevenueCents, DEFAULT_RATE_BPS);

  const expenseAccount = await findAccountByCode(companyId, FINAL_TAX_EXPENSE_CODE);
  if (!expenseAccount) return { error: `No "Final Income Tax Expense" account found (code ${FINAL_TAX_EXPENSE_CODE}).` };
  const payableAccount = await findAccountByCode(companyId, FINAL_TAX_PAYABLE_CODE);
  if (!payableAccount) return { error: `No "Final Income Tax Payable" account found (code ${FINAL_TAX_PAYABLE_CODE}).` };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: periodEnd, // posted as of month-end, matching common practice
        memo: `PPh Final UMKM — ${periodInput}`,
        lines: [
          { coaAccountId: expenseAccount.id, direction: "debit", amountCents: taxCents, memo: `PPh Final UMKM — ${periodInput}` },
          { coaAccountId: payableAccount.id, direction: "credit", amountCents: taxCents, memo: `PPh Final UMKM payable — ${periodInput}` },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx.insert(pphFinalUmkmRecords).values({
        companyId,
        periodMonth,
        grossRevenueCents,
        taxRateBps: DEFAULT_RATE_BPS,
        taxCents,
        status: "Unpaid",
        journalEntryId: entryId,
        createdByUserId: session.user.id,
      });

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "PPh Final UMKM calculated",
        detail: `${periodInput}: ${formatCents(grossRevenueCents)} gross revenue, ${formatCents(taxCents)} tax (0.5%).`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not calculate PPh Final UMKM for this period." };
  }

  revalidateAccounting();
  return { success: "PPh Final UMKM calculated and posted." };
}

export async function recordPphFinalUmkmPaymentAction(_prevState: PphFinalUmkmFormState, formData: FormData): Promise<PphFinalUmkmFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: recording a tax payment requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const recordId = Number(formData.get("recordId"));
  const paymentDate = String(formData.get("paymentDate") ?? "");
  const paidFromAccountId = Number(formData.get("paidFromAccountId"));
  if (!Number.isInteger(recordId)) return { error: "Invalid request." };
  if (!paymentDate) return { error: "Payment date is required." };
  if (!Number.isInteger(paidFromAccountId)) return { error: "Choose which account this was paid from." };

  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: "Enter a valid, positive amount." };

  const [record] = await db
    .select()
    .from(pphFinalUmkmRecords)
    .where(and(eq(pphFinalUmkmRecords.id, recordId), eq(pphFinalUmkmRecords.companyId, companyId)))
    .limit(1);
  if (!record) return { error: "Record not found." };
  if (record.status === "Voided") return { error: "This record was voided." };
  if (record.status === "Paid") return { error: "This period is already fully paid." };

  const [{ paidSoFar }] = await db
    .select({ paidSoFar: sql<string>`COALESCE(SUM(${pphFinalUmkmPayments.amountCents}), 0)` })
    .from(pphFinalUmkmPayments)
    .where(eq(pphFinalUmkmPayments.recordId, recordId));
  const remainingCents = record.taxCents - Number(paidSoFar);
  if (amountCents > remainingCents) {
    return { error: `That's more than the remaining balance of ${formatCents(remainingCents)}.` };
  }

  const [paidFromAccount] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, paidFromAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!paidFromAccount) return { error: "Paid-from account not found." };

  const payableAccount = await findAccountByCode(companyId, FINAL_TAX_PAYABLE_CODE);
  if (!payableAccount) return { error: `No "Final Income Tax Payable" account found (code ${FINAL_TAX_PAYABLE_CODE}).` };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: paymentDate,
        memo: `PPh Final UMKM payment — ${record.periodMonth}`,
        lines: [
          { coaAccountId: payableAccount.id, direction: "debit", amountCents },
          { coaAccountId: paidFromAccount.id, direction: "credit", amountCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx.insert(pphFinalUmkmPayments).values({
        recordId,
        paymentDate,
        amountCents,
        paidFromAccountId,
        journalEntryId: entryId,
        createdByUserId: session.user.id,
      });

      const newPaidTotal = Number(paidSoFar) + amountCents;
      const newStatus = newPaidTotal >= record.taxCents ? "Paid" : "Unpaid";
      await tx.update(pphFinalUmkmRecords).set({ status: newStatus }).where(eq(pphFinalUmkmRecords.id, recordId));

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "PPh Final UMKM payment recorded",
        detail: `${record.periodMonth}: ${formatCents(amountCents)} paid, now ${newStatus}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not record this payment." };
  }

  revalidateAccounting();
  return { success: "Payment recorded." };
}

export async function voidPphFinalUmkmAction(_prevState: PphFinalUmkmFormState, formData: FormData): Promise<PphFinalUmkmFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: voiding a tax record requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const recordId = Number(formData.get("recordId"));
  if (!Number.isInteger(recordId)) return { error: "Invalid request." };

  const [record] = await db
    .select()
    .from(pphFinalUmkmRecords)
    .where(and(eq(pphFinalUmkmRecords.id, recordId), eq(pphFinalUmkmRecords.companyId, companyId)))
    .limit(1);
  if (!record) return { error: "Record not found." };
  if (record.status === "Voided") return { error: "This record is already voided." };

  const [{ paymentCount }] = await db
    .select({ paymentCount: sql<string>`COUNT(*)` })
    .from(pphFinalUmkmPayments)
    .where(eq(pphFinalUmkmPayments.recordId, recordId));
  if (Number(paymentCount) > 0) {
    return { error: "This record has payments recorded — void those first." };
  }

  try {
    await db.transaction(async (tx) => {
      await voidJournalEntry(tx, {
        entryId: record.journalEntryId,
        companyId,
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });
      await tx.update(pphFinalUmkmRecords).set({ status: "Voided" }).where(eq(pphFinalUmkmRecords.id, recordId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "PPh Final UMKM record voided", detail: record.periodMonth });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not void this record." };
  }

  revalidateAccounting();
  return { success: "Record voided." };
}
