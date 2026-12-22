"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, employees, expenseClaimLines, expenseClaimReimbursements, expenseClaims } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry, voidJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";

/**
 * Expense Claims (Phase 18) — employee-submitted reimbursable spend,
 * distinct from a vendor Bill. Reuses the `employees` table Payroll
 * already built. Submitting posts nothing to the ledger (it isn't yet
 * the company's obligation). Approving posts Dr each line's expense
 * account / Cr Accrued Expenses (2108 — the same clearing account
 * Payroll reuses for salaries payable) for the total, now a real
 * liability. Reimbursing posts Dr Accrued Expenses / Cr the paid-from
 * account, the same payment pattern bills/pay runs use, including
 * partial reimbursement.
 */

const REIMBURSEMENT_PAYABLE_CODE = "2108"; // Accrued Expenses — reused, same as Payroll's salaries-payable clearing account

export type ExpenseClaimFormState = { error?: string; success?: string } | undefined;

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

export async function createExpenseClaimAction(_prevState: ExpenseClaimFormState, formData: FormData): Promise<ExpenseClaimFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const employeeId = Number(formData.get("employeeId"));
  const claimDate = String(formData.get("claimDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(employeeId)) return { error: "Choose an employee." };
  if (!claimDate) return { error: "Claim date is required." };

  const [employee] = await db.select().from(employees).where(and(eq(employees.id, employeeId), eq(employees.companyId, companyId))).limit(1);
  if (!employee) return { error: "Employee not found." };

  const descriptions = formData.getAll("lineDescription").map(String);
  const amounts = formData.getAll("lineAmount").map(String);
  const expenseAccountIds = formData.getAll("lineExpenseAccountId").map(String);

  const lines: { description: string; amountCents: number; expenseAccountId: number }[] = [];
  for (let i = 0; i < descriptions.length; i++) {
    const description = descriptions[i]?.trim();
    const rawAmount = amounts[i];
    if (!description && (!rawAmount || !rawAmount.trim())) continue;
    if (!description) return { error: `Line ${i + 1}: enter a description (e.g. what the receipt was for).` };
    const amountCents = parseAmountToCents(rawAmount ?? "");
    if (amountCents === null || amountCents <= 0) return { error: `Line ${i + 1}: enter a valid amount.` };
    const expenseAccountId = Number(expenseAccountIds[i]);
    if (!Number.isInteger(expenseAccountId)) return { error: `Line ${i + 1}: choose an expense account.` };
    lines.push({ description, amountCents, expenseAccountId });
  }
  if (lines.length === 0) return { error: "Add at least one line item." };

  const totalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);

  try {
    await db.transaction(async (tx) => {
      const [claim] = await tx
        .insert(expenseClaims)
        .values({
          companyId,
          employeeId,
          claimNumber: "PENDING",
          claimDate,
          memo: memo || null,
          totalCents,
          status: "Submitted",
          createdByUserId: session.user.id,
        })
        .returning({ id: expenseClaims.id });

      const claimNumber = `EXP-${String(claim.id).padStart(6, "0")}`;
      await tx.update(expenseClaims).set({ claimNumber }).where(eq(expenseClaims.id, claim.id));

      await tx.insert(expenseClaimLines).values(
        lines.map((l, index) => ({
          expenseClaimId: claim.id,
          description: l.description,
          expenseAccountId: l.expenseAccountId,
          amountCents: l.amountCents,
          sortOrder: index,
        })),
      );

      await logAudit(tx, { companyId, userName: actorName(session), action: "Expense claim submitted", detail: `${claimNumber} — ${employee.name}, ${formatCents(totalCents)}.` });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not submit this claim." };
  }

  revalidateAccounting();
  return { success: "Expense claim submitted." };
}

export async function approveExpenseClaimAction(_prevState: ExpenseClaimFormState, formData: FormData): Promise<ExpenseClaimFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: approving an expense claim requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const claimId = Number(formData.get("claimId"));
  if (!Number.isInteger(claimId)) return { error: "Invalid request." };

  const [claim] = await db.select().from(expenseClaims).where(and(eq(expenseClaims.id, claimId), eq(expenseClaims.companyId, companyId))).limit(1);
  if (!claim) return { error: "Claim not found." };
  if (claim.status !== "Submitted") return { error: `This claim is already ${claim.status.toLowerCase()}.` };

  const [employee] = await db.select().from(employees).where(eq(employees.id, claim.employeeId)).limit(1);
  if (!employee) return { error: "Employee not found." };

  const lines = await db.select().from(expenseClaimLines).where(eq(expenseClaimLines.expenseClaimId, claimId)).orderBy(expenseClaimLines.sortOrder);
  if (lines.length === 0) return { error: "This claim has no line items." };

  const payableAccount = await findAccountByCode(companyId, REIMBURSEMENT_PAYABLE_CODE);
  if (!payableAccount) return { error: `No reimbursement-payable account found (code ${REIMBURSEMENT_PAYABLE_CODE}).` };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: claim.claimDate,
        memo: `Expense claim approved — ${claim.claimNumber} (${employee.name})`,
        lines: [
          ...lines.map((l) => ({ coaAccountId: l.expenseAccountId, direction: "debit" as const, amountCents: l.amountCents, memo: l.description })),
          { coaAccountId: payableAccount.id, direction: "credit" as const, amountCents: claim.totalCents, memo: `Reimbursement payable — ${employee.name}` },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx.update(expenseClaims).set({ status: "Approved", approvalJournalEntryId: entryId }).where(eq(expenseClaims.id, claimId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "Expense claim approved", detail: `${claim.claimNumber}, ${formatCents(claim.totalCents)}.` });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not approve this claim." };
  }

  revalidateAccounting();
  return { success: "Expense claim approved." };
}

export async function rejectExpenseClaimAction(_prevState: ExpenseClaimFormState, formData: FormData): Promise<ExpenseClaimFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: rejecting an expense claim requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const claimId = Number(formData.get("claimId"));
  if (!Number.isInteger(claimId)) return { error: "Invalid request." };

  const [claim] = await db.select().from(expenseClaims).where(and(eq(expenseClaims.id, claimId), eq(expenseClaims.companyId, companyId))).limit(1);
  if (!claim) return { error: "Claim not found." };
  if (claim.status !== "Submitted") return { error: `This claim is already ${claim.status.toLowerCase()}.` };

  await db.transaction(async (tx) => {
    await tx.update(expenseClaims).set({ status: "Rejected" }).where(eq(expenseClaims.id, claimId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "Expense claim rejected", detail: claim.claimNumber });
  });

  revalidateAccounting();
  return { success: "Expense claim rejected." };
}

export async function reimburseExpenseClaimAction(_prevState: ExpenseClaimFormState, formData: FormData): Promise<ExpenseClaimFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: reimbursing an expense claim requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const claimId = Number(formData.get("claimId"));
  const paymentDate = String(formData.get("paymentDate") ?? "");
  const paidFromAccountId = Number(formData.get("paidFromAccountId"));
  if (!Number.isInteger(claimId)) return { error: "Invalid request." };
  if (!paymentDate) return { error: "Payment date is required." };
  if (!Number.isInteger(paidFromAccountId)) return { error: "Choose which account this was paid from." };
  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: "Enter a valid, positive amount." };

  const [claim] = await db.select().from(expenseClaims).where(and(eq(expenseClaims.id, claimId), eq(expenseClaims.companyId, companyId))).limit(1);
  if (!claim) return { error: "Claim not found." };
  if (claim.status !== "Approved" && claim.status !== "PartiallyReimbursed") return { error: `This claim is ${claim.status.toLowerCase()} — approve it first.` };

  const [{ paidSoFar }] = await db
    .select({ paidSoFar: sql<string>`COALESCE(SUM(${expenseClaimReimbursements.amountCents}), 0)` })
    .from(expenseClaimReimbursements)
    .where(eq(expenseClaimReimbursements.expenseClaimId, claimId));
  const remainingCents = claim.totalCents - Number(paidSoFar);
  if (amountCents > remainingCents) return { error: `That's more than the remaining balance of ${formatCents(remainingCents)}.` };

  const [paidFromAccount] = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.id, paidFromAccountId), eq(chartOfAccounts.companyId, companyId))).limit(1);
  if (!paidFromAccount) return { error: "Account not found." };

  const payableAccount = await findAccountByCode(companyId, REIMBURSEMENT_PAYABLE_CODE);
  if (!payableAccount) return { error: `No reimbursement-payable account found (code ${REIMBURSEMENT_PAYABLE_CODE}).` };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: paymentDate,
        memo: `Expense claim reimbursed — ${claim.claimNumber}`,
        lines: [
          { coaAccountId: payableAccount.id, direction: "debit", amountCents },
          { coaAccountId: paidFromAccount.id, direction: "credit", amountCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx.insert(expenseClaimReimbursements).values({
        expenseClaimId: claimId,
        paymentDate,
        amountCents,
        paidFromAccountId,
        journalEntryId: entryId,
        createdByUserId: session.user.id,
      });

      const newPaidTotal = Number(paidSoFar) + amountCents;
      const newStatus = newPaidTotal >= claim.totalCents ? "Reimbursed" : "PartiallyReimbursed";
      await tx.update(expenseClaims).set({ status: newStatus }).where(eq(expenseClaims.id, claimId));

      await logAudit(tx, { companyId, userName: actorName(session), action: "Expense claim reimbursement recorded", detail: `${claim.claimNumber}: ${formatCents(amountCents)}, now ${newStatus}.` });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not record this reimbursement." };
  }

  revalidateAccounting();
  return { success: "Reimbursement recorded." };
}

export async function voidExpenseClaimAction(_prevState: ExpenseClaimFormState, formData: FormData): Promise<ExpenseClaimFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: voiding an expense claim requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const claimId = Number(formData.get("claimId"));
  if (!Number.isInteger(claimId)) return { error: "Invalid request." };

  const [claim] = await db.select().from(expenseClaims).where(and(eq(expenseClaims.id, claimId), eq(expenseClaims.companyId, companyId))).limit(1);
  if (!claim) return { error: "Claim not found." };
  if (claim.status === "Voided") return { error: "This claim is already voided." };
  if (claim.status === "PartiallyReimbursed" || claim.status === "Reimbursed") {
    return { error: "This claim has reimbursements recorded — void isn't supported once payment has started." };
  }

  try {
    await db.transaction(async (tx) => {
      if (claim.approvalJournalEntryId) {
        await voidJournalEntry(tx, { entryId: claim.approvalJournalEntryId, companyId, createdByUserId: session.user.id, actorName: actorName(session) });
      }
      await tx.update(expenseClaims).set({ status: "Voided" }).where(eq(expenseClaims.id, claimId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "Expense claim voided", detail: claim.claimNumber });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not void this claim." };
  }

  revalidateAccounting();
  return { success: "Expense claim voided." };
}
