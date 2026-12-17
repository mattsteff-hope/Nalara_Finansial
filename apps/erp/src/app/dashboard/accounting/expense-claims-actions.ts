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
import { getServerI18n } from "@/lib/lang-server";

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

const STATUS_KEYS: Record<string, string> = {
  Submitted: "acctPurchases.claim.status.Submitted",
  Approved: "acctPurchases.claim.status.Approved",
  Rejected: "acctPurchases.claim.status.Rejected",
  PartiallyReimbursed: "acctPurchases.claim.status.PartiallyReimbursed",
  Reimbursed: "acctPurchases.claim.status.Reimbursed",
  Voided: "acctPurchases.claim.status.Voided",
};

function authErrorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("read-only")) return "acctPurchases.error.readOnly";
  if (message.includes("linked to a company")) return "acctPurchases.error.notLinked";
  return "acctPurchases.error.notAuthorized";
}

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
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(authErrorKey(error)) };
  }

  const employeeId = Number(formData.get("employeeId"));
  const claimDate = String(formData.get("claimDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(employeeId)) return { error: t("acctPurchases.claim.error.chooseEmployee") };
  if (!claimDate) return { error: t("acctPurchases.claim.error.claimDateRequired") };

  const [employee] = await db.select().from(employees).where(and(eq(employees.id, employeeId), eq(employees.companyId, companyId))).limit(1);
  if (!employee) return { error: t("acctPurchases.claim.error.employeeNotFound") };

  const descriptions = formData.getAll("lineDescription").map(String);
  const amounts = formData.getAll("lineAmount").map(String);
  const expenseAccountIds = formData.getAll("lineExpenseAccountId").map(String);

  const lines: { description: string; amountCents: number; expenseAccountId: number }[] = [];
  for (let i = 0; i < descriptions.length; i++) {
    const description = descriptions[i]?.trim();
    const rawAmount = amounts[i];
    if (!description && (!rawAmount || !rawAmount.trim())) continue;
    if (!description) {
      return { error: t("acctPurchases.line.error.claimDescription", { line: i + 1 }) };
    }
    const amountCents = parseAmountToCents(rawAmount ?? "");
    if (amountCents === null || amountCents <= 0) {
      return { error: t("acctPurchases.line.error.amount", { line: i + 1 }) };
    }
    const expenseAccountId = Number(expenseAccountIds[i]);
    if (!Number.isInteger(expenseAccountId)) {
      return { error: t("acctPurchases.line.error.expenseAccount", { line: i + 1 }) };
    }
    lines.push({ description, amountCents, expenseAccountId });
  }
  if (lines.length === 0) return { error: t("acctPurchases.line.error.noLines") };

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
  } catch {
    return { error: t("acctPurchases.claim.error.createFailed") };
  }

  revalidateAccounting();
  return { success: t("acctPurchases.claim.success.submitted") };
}

export async function approveExpenseClaimAction(_prevState: ExpenseClaimFormState, formData: FormData): Promise<ExpenseClaimFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(authErrorKey(error)) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctPurchases.claim.error.approveForbidden", { role: roleLabel(session.user.role) }) };
  }

  const claimId = Number(formData.get("claimId"));
  if (!Number.isInteger(claimId)) return { error: t("acctPurchases.error.invalidRequest") };

  const [claim] = await db.select().from(expenseClaims).where(and(eq(expenseClaims.id, claimId), eq(expenseClaims.companyId, companyId))).limit(1);
  if (!claim) return { error: t("acctPurchases.claim.error.notFound") };
  if (claim.status !== "Submitted") {
    return { error: t("acctPurchases.claim.error.status", { status: t(STATUS_KEYS[claim.status] ?? claim.status) }) };
  }

  const [employee] = await db.select().from(employees).where(eq(employees.id, claim.employeeId)).limit(1);
  if (!employee) return { error: t("acctPurchases.claim.error.employeeNotFound") };

  const lines = await db.select().from(expenseClaimLines).where(eq(expenseClaimLines.expenseClaimId, claimId)).orderBy(expenseClaimLines.sortOrder);
  if (lines.length === 0) return { error: t("acctPurchases.claim.error.noLines") };

  const payableAccount = await findAccountByCode(companyId, REIMBURSEMENT_PAYABLE_CODE);
  if (!payableAccount) return { error: t("acctPurchases.error.noReimbursementPayableAccount") };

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
  } catch {
    return { error: t("acctPurchases.claim.error.approveFailed") };
  }

  revalidateAccounting();
  return { success: t("acctPurchases.claim.success.approved") };
}

export async function rejectExpenseClaimAction(_prevState: ExpenseClaimFormState, formData: FormData): Promise<ExpenseClaimFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(authErrorKey(error)) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctPurchases.claim.error.rejectForbidden", { role: roleLabel(session.user.role) }) };
  }

  const claimId = Number(formData.get("claimId"));
  if (!Number.isInteger(claimId)) return { error: t("acctPurchases.error.invalidRequest") };

  const [claim] = await db.select().from(expenseClaims).where(and(eq(expenseClaims.id, claimId), eq(expenseClaims.companyId, companyId))).limit(1);
  if (!claim) return { error: t("acctPurchases.claim.error.notFound") };
  if (claim.status !== "Submitted") {
    return { error: t("acctPurchases.claim.error.status", { status: t(STATUS_KEYS[claim.status] ?? claim.status) }) };
  }

  try {
    await db.transaction(async (tx) => {
      await tx.update(expenseClaims).set({ status: "Rejected" }).where(eq(expenseClaims.id, claimId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "Expense claim rejected", detail: claim.claimNumber });
    });
  } catch {
    return { error: t("acctPurchases.claim.error.rejectFailed") };
  }

  revalidateAccounting();
  return { success: t("acctPurchases.claim.success.rejected") };
}

export async function reimburseExpenseClaimAction(_prevState: ExpenseClaimFormState, formData: FormData): Promise<ExpenseClaimFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(authErrorKey(error)) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctPurchases.claim.error.reimburseForbidden", { role: roleLabel(session.user.role) }) };
  }

  const claimId = Number(formData.get("claimId"));
  const paymentDate = String(formData.get("paymentDate") ?? "");
  const paidFromAccountId = Number(formData.get("paidFromAccountId"));
  if (!Number.isInteger(claimId)) return { error: t("acctPurchases.error.invalidRequest") };
  if (!paymentDate) return { error: t("acctPurchases.error.paymentDateRequired") };
  if (!Number.isInteger(paidFromAccountId)) return { error: t("acctPurchases.error.choosePaidFrom") };
  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: t("acctPurchases.error.invalidAmount") };

  const [claim] = await db.select().from(expenseClaims).where(and(eq(expenseClaims.id, claimId), eq(expenseClaims.companyId, companyId))).limit(1);
  if (!claim) return { error: t("acctPurchases.claim.error.notFound") };
  if (claim.status !== "Approved" && claim.status !== "PartiallyReimbursed") {
    return {
      error: t("acctPurchases.claim.error.notApproved", {
        status: t(STATUS_KEYS[claim.status] ?? claim.status),
      }),
    };
  }

  const [{ paidSoFar }] = await db
    .select({ paidSoFar: sql<string>`COALESCE(SUM(${expenseClaimReimbursements.amountCents}), 0)` })
    .from(expenseClaimReimbursements)
    .where(eq(expenseClaimReimbursements.expenseClaimId, claimId));
  const remainingCents = claim.totalCents - Number(paidSoFar);
  if (amountCents > remainingCents) {
    return { error: t("acctPurchases.error.overRemaining", { amount: formatCents(remainingCents) }) };
  }

  const [paidFromAccount] = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.id, paidFromAccountId), eq(chartOfAccounts.companyId, companyId))).limit(1);
  if (!paidFromAccount) return { error: t("acctPurchases.error.accountNotFound") };

  const payableAccount = await findAccountByCode(companyId, REIMBURSEMENT_PAYABLE_CODE);
  if (!payableAccount) return { error: t("acctPurchases.error.noReimbursementPayableAccount") };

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
  } catch {
    return { error: t("acctPurchases.claim.error.reimburseFailed") };
  }

  revalidateAccounting();
  return { success: t("acctPurchases.claim.success.reimbursed") };
}

export async function voidExpenseClaimAction(_prevState: ExpenseClaimFormState, formData: FormData): Promise<ExpenseClaimFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(authErrorKey(error)) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctPurchases.claim.error.voidForbidden", { role: roleLabel(session.user.role) }) };
  }

  const claimId = Number(formData.get("claimId"));
  if (!Number.isInteger(claimId)) return { error: t("acctPurchases.error.invalidRequest") };

  const [claim] = await db.select().from(expenseClaims).where(and(eq(expenseClaims.id, claimId), eq(expenseClaims.companyId, companyId))).limit(1);
  if (!claim) return { error: t("acctPurchases.claim.error.notFound") };
  if (claim.status === "Voided") return { error: t("acctPurchases.claim.error.alreadyVoided") };
  if (claim.status === "PartiallyReimbursed" || claim.status === "Reimbursed") {
    return { error: t("acctPurchases.claim.error.reimbursementsExist") };
  }

  try {
    await db.transaction(async (tx) => {
      if (claim.approvalJournalEntryId) {
        await voidJournalEntry(tx, { entryId: claim.approvalJournalEntryId, companyId, createdByUserId: session.user.id, actorName: actorName(session) });
      }
      await tx.update(expenseClaims).set({ status: "Voided" }).where(eq(expenseClaims.id, claimId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "Expense claim voided", detail: claim.claimNumber });
    });
  } catch {
    return { error: t("acctPurchases.claim.error.voidFailed") };
  }

  revalidateAccounting();
  return { success: t("acctPurchases.claim.success.voided") };
}
