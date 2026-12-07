"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, employees, payRunPayments, payRuns, payslips } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry, voidJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { calculatePph21MonthlyCents, type PtkpStatus } from "@/lib/pph21";

const PPH21_PAYABLE_CODE = "2104"; // Income Tax Payable — Art. 21 (Employee)

/**
 * Basic Payroll (Phase 14) — gross/deductions/net only, no PPh 21
 * progressive withholding or BPJS contribution-splitting engine in this
 * pass (see the comment on employees in src/db/schema.ts). One pay run
 * covers any number of employees and posts one balanced entry for the
 * whole run: Dr Salary Expense (sum of gross) / Cr Salaries Payable (sum
 * of net) / Cr the chosen deductions account (sum of deductions, only if
 * > 0) — the deductions account is picked per run (e.g. "Income Tax
 * Payable — Art. 21" if the deduction figure represents withheld tax).
 * Paying a run works exactly like paying a bill: partial payments
 * allowed, status recomputed from SUM(pay_run_payments) each time.
 */

const SALARIES_PAYABLE_CODE = "2108"; // Accrued Expenses — used as the salaries-payable clearing account
const SALARY_EXPENSE_CODE = "6101"; // Salaries & Wages Expense

export type PayrollFormState = { error?: string; success?: string } | undefined;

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

// ---------- Employees ----------

export async function createEmployeeAction(_prevState: PayrollFormState, formData: FormData): Promise<PayrollFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const position = String(formData.get("position") ?? "").trim();
  if (!name) return { error: "Employee name is required." };

  const baseSalaryCents = parseAmountToCents(String(formData.get("baseSalary") ?? ""));
  if (baseSalaryCents === null || baseSalaryCents < 0) return { error: "Enter a valid base salary." };

  const npwp = String(formData.get("npwp") ?? "").trim();
  const ptkpStatus = String(formData.get("ptkpStatus") ?? "TK0").trim() as PtkpStatus;
  const validPtkp: PtkpStatus[] = ["TK0", "TK1", "TK2", "TK3", "K0", "K1", "K2", "K3"];
  if (!validPtkp.includes(ptkpStatus)) return { error: "Choose a valid PTKP status." };

  await db.transaction(async (tx) => {
    await tx.insert(employees).values({
      companyId,
      name,
      email: email || null,
      position: position || null,
      baseSalaryCents,
      npwp: npwp || null,
      ptkpStatus,
    });
    await logAudit(tx, { companyId, userName: actorName(session), action: "Employee added", detail: `${name}, ${formatCents(baseSalaryCents)}/mo.` });
  });

  revalidateAccounting();
  return { success: "Employee added." };
}

export async function toggleEmployeeActiveAction(_prevState: PayrollFormState, formData: FormData): Promise<PayrollFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const employeeId = Number(formData.get("employeeId"));
  if (!Number.isInteger(employeeId)) return { error: "Invalid request." };

  const [employee] = await db.select().from(employees).where(and(eq(employees.id, employeeId), eq(employees.companyId, companyId))).limit(1);
  if (!employee) return { error: "Employee not found." };
  const nextActive = !employee.isActive;

  await db.transaction(async (tx) => {
    await tx.update(employees).set({ isActive: nextActive }).where(eq(employees.id, employee.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: nextActive ? "Employee reactivated" : "Employee deactivated",
      detail: employee.name,
    });
  });

  revalidateAccounting();
}

// ---------- Pay runs ----------

export async function createPayRunAction(_prevState: PayrollFormState, formData: FormData): Promise<PayrollFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: creating a pay run requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const periodLabel = String(formData.get("periodLabel") ?? "").trim();
  const payDate = String(formData.get("payDate") ?? "");
  if (!periodLabel) return { error: "Period label is required (e.g. \"September 2026\")." };
  if (!payDate) return { error: "Pay date is required." };

  const employeeIdsRaw = formData.getAll("rowEmployeeId").map(String);
  const grossRaw = formData.getAll("rowGross").map(String);
  const deductionsRaw = formData.getAll("rowDeductions").map(String);
  const notesRaw = formData.getAll("rowNotes").map(String);
  // Auto-calculate PPh 21 (TER method, src/lib/pph21.ts) from each
  // employee's gross pay + PTKP status/NPWP — on by default, opt-out for
  // companies handling Art. 21 withholding outside Nalara.
  const autoCalculatePph21 = formData.get("autoCalculatePph21") === "on";

  const rows: { employeeId: number; grossCents: number; deductionsCents: number; notes: string | null }[] = [];
  for (let i = 0; i < employeeIdsRaw.length; i++) {
    const rawEmployeeId = employeeIdsRaw[i]?.trim();
    if (!rawEmployeeId) continue; // an unselected row — skip silently

    const employeeId = Number(rawEmployeeId);
    if (!Number.isInteger(employeeId)) return { error: `Row ${i + 1}: invalid employee.` };

    const grossCents = parseAmountToCents(grossRaw[i] ?? "");
    if (grossCents === null || grossCents <= 0) return { error: `Row ${i + 1}: enter a valid gross pay.` };

    const deductionsInput = (deductionsRaw[i] ?? "").trim();
    const deductionsCents = deductionsInput ? parseAmountToCents(deductionsInput) : 0;
    if (deductionsCents === null || deductionsCents < 0) return { error: `Row ${i + 1}: enter a valid deductions amount.` };
    if (deductionsCents >= grossCents) return { error: `Row ${i + 1}: deductions can't be greater than or equal to gross pay.` };

    rows.push({ employeeId, grossCents, deductionsCents, notes: notesRaw[i]?.trim() || null });
  }
  if (rows.length === 0) return { error: "Add at least one employee to this pay run." };

  const duplicateIds = rows.map((r) => r.employeeId).filter((id, i, arr) => arr.indexOf(id) !== i);
  if (duplicateIds.length > 0) return { error: "The same employee appears more than once in this pay run." };

  const employeeIds = rows.map((r) => r.employeeId);
  const employeeRows = await db
    .select()
    .from(employees)
    .where(and(eq(employees.companyId, companyId), inArray(employees.id, employeeIds)));
  const employeeById = new Map(employeeRows.map((e) => [e.id, e]));
  for (const r of rows) {
    if (!employeeById.has(r.employeeId)) return { error: "One of the selected employees wasn't found." };
  }

  const fullRows = rows.map((r) => {
    const employee = employeeById.get(r.employeeId)!;
    const pph21Cents = autoCalculatePph21
      ? calculatePph21MonthlyCents(r.grossCents, employee.ptkpStatus as PtkpStatus, Boolean(employee.npwp))
      : 0;
    return { ...r, pph21Cents, netCents: r.grossCents - r.deductionsCents - pph21Cents };
  });
  if (fullRows.some((r) => r.netCents < 0)) {
    return { error: "PPh 21 + deductions exceed gross pay on one or more rows — check the amounts entered." };
  }

  const totalGrossCents = fullRows.reduce((sum, r) => sum + r.grossCents, 0);
  const totalDeductionsCents = fullRows.reduce((sum, r) => sum + r.deductionsCents, 0);
  const totalPph21Cents = fullRows.reduce((sum, r) => sum + r.pph21Cents, 0);
  const totalNetCents = totalGrossCents - totalDeductionsCents - totalPph21Cents;

  const deductionsAccountIdRaw = String(formData.get("deductionsAccountId") ?? "").trim();
  let deductionsAccountId: number | null = null;
  if (totalDeductionsCents > 0) {
    if (!deductionsAccountIdRaw) return { error: "Choose which liability account the deductions are payable to." };
    deductionsAccountId = Number(deductionsAccountIdRaw);
    if (!Number.isInteger(deductionsAccountId)) return { error: "Choose a valid deductions account." };
  }

  const expenseAccount = await findAccountByCode(companyId, SALARY_EXPENSE_CODE);
  if (!expenseAccount) return { error: `No "Salaries & Wages Expense" account found (code ${SALARY_EXPENSE_CODE}).` };
  const payableAccount = await findAccountByCode(companyId, SALARIES_PAYABLE_CODE);
  if (!payableAccount) return { error: `No salaries-payable account found (code ${SALARIES_PAYABLE_CODE}).` };

  if (deductionsAccountId !== null) {
    const [account] = await db
      .select()
      .from(chartOfAccounts)
      .where(and(eq(chartOfAccounts.id, deductionsAccountId), eq(chartOfAccounts.companyId, companyId)))
      .limit(1);
    if (!account) return { error: "Deductions account not found." };
  }

  let pph21Account: Awaited<ReturnType<typeof findAccountByCode>> = null;
  if (totalPph21Cents > 0) {
    pph21Account = await findAccountByCode(companyId, PPH21_PAYABLE_CODE);
    if (!pph21Account) return { error: `No "Income Tax Payable — Art. 21" account found (code ${PPH21_PAYABLE_CODE}).` };
  }

  const journalLines = [
    { coaAccountId: expenseAccount.id, direction: "debit" as const, amountCents: totalGrossCents, memo: `Payroll — ${periodLabel}` },
    { coaAccountId: payableAccount.id, direction: "credit" as const, amountCents: totalNetCents, memo: `Salaries payable — ${periodLabel}` },
  ];
  if (totalDeductionsCents > 0 && deductionsAccountId !== null) {
    journalLines.push({ coaAccountId: deductionsAccountId, direction: "credit" as const, amountCents: totalDeductionsCents, memo: `Payroll deductions — ${periodLabel}` });
  }
  if (totalPph21Cents > 0 && pph21Account) {
    journalLines.push({ coaAccountId: pph21Account.id, direction: "credit" as const, amountCents: totalPph21Cents, memo: `PPh 21 withheld — ${periodLabel}` });
  }

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: payDate,
        memo: `Pay run — ${periodLabel}`,
        lines: journalLines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      const [payRun] = await tx
        .insert(payRuns)
        .values({
          companyId,
          periodLabel,
          payDate,
          totalGrossCents,
          totalDeductionsCents,
          totalNetCents,
          totalPph21Cents,
          status: "Unpaid",
          journalEntryId: entryId,
          createdByUserId: session.user.id,
        })
        .returning({ id: payRuns.id });

      await tx.insert(payslips).values(
        fullRows.map((r) => ({
          payRunId: payRun.id,
          employeeId: r.employeeId,
          grossCents: r.grossCents,
          deductionsCents: r.deductionsCents,
          netCents: r.netCents,
          pph21Cents: r.pph21Cents,
          notes: r.notes,
        })),
      );

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Pay run created",
        detail: `${periodLabel}: ${rows.length} employee(s), ${formatCents(totalNetCents)} net.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create this pay run." };
  }

  revalidateAccounting();
  return { success: "Pay run created." };
}

export async function recordPayRunPaymentAction(_prevState: PayrollFormState, formData: FormData): Promise<PayrollFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: recording a pay run payment requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const payRunId = Number(formData.get("payRunId"));
  const paymentDate = String(formData.get("paymentDate") ?? "");
  const paidFromAccountId = Number(formData.get("paidFromAccountId"));
  if (!Number.isInteger(payRunId)) return { error: "Invalid request." };
  if (!paymentDate) return { error: "Payment date is required." };
  if (!Number.isInteger(paidFromAccountId)) return { error: "Choose which account this was paid from." };

  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: "Enter a valid, positive amount." };

  const [payRun] = await db.select().from(payRuns).where(and(eq(payRuns.id, payRunId), eq(payRuns.companyId, companyId))).limit(1);
  if (!payRun) return { error: "Pay run not found." };
  if (payRun.status === "Voided") return { error: "This pay run was voided." };
  if (payRun.status === "Paid") return { error: "This pay run is already fully paid." };

  const [{ paidSoFar }] = await db
    .select({ paidSoFar: sql<string>`COALESCE(SUM(${payRunPayments.amountCents}), 0)` })
    .from(payRunPayments)
    .where(eq(payRunPayments.payRunId, payRunId));
  const remainingCents = payRun.totalNetCents - Number(paidSoFar);
  if (amountCents > remainingCents) {
    return { error: `That's more than the remaining balance of ${formatCents(remainingCents)}.` };
  }

  const [paidFromAccount] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, paidFromAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!paidFromAccount) return { error: "Paid-from account not found." };

  const payableAccount = await findAccountByCode(companyId, SALARIES_PAYABLE_CODE);
  if (!payableAccount) return { error: `No salaries-payable account found (code ${SALARIES_PAYABLE_CODE}).` };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: paymentDate,
        memo: `Pay run payment — ${payRun.periodLabel}`,
        lines: [
          { coaAccountId: payableAccount.id, direction: "debit", amountCents },
          { coaAccountId: paidFromAccount.id, direction: "credit", amountCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx.insert(payRunPayments).values({
        payRunId,
        paymentDate,
        amountCents,
        paidFromAccountId,
        journalEntryId: entryId,
        createdByUserId: session.user.id,
      });

      const newPaidTotal = Number(paidSoFar) + amountCents;
      const newStatus = newPaidTotal >= payRun.totalNetCents ? "Paid" : "PartiallyPaid";
      await tx.update(payRuns).set({ status: newStatus }).where(eq(payRuns.id, payRunId));

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Pay run payment recorded",
        detail: `${payRun.periodLabel}: ${formatCents(amountCents)} paid, now ${newStatus}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not record this payment." };
  }

  revalidateAccounting();
  return { success: "Payment recorded." };
}

export async function voidPayRunAction(_prevState: PayrollFormState, formData: FormData): Promise<PayrollFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: voiding a pay run requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const payRunId = Number(formData.get("payRunId"));
  if (!Number.isInteger(payRunId)) return { error: "Invalid request." };

  const [payRun] = await db.select().from(payRuns).where(and(eq(payRuns.id, payRunId), eq(payRuns.companyId, companyId))).limit(1);
  if (!payRun) return { error: "Pay run not found." };
  if (payRun.status === "Voided") return { error: "This pay run is already voided." };

  const [{ paymentCount }] = await db
    .select({ paymentCount: sql<string>`COUNT(*)` })
    .from(payRunPayments)
    .where(eq(payRunPayments.payRunId, payRunId));
  if (Number(paymentCount) > 0) {
    return { error: "This pay run has payments recorded — void those first." };
  }

  try {
    await db.transaction(async (tx) => {
      await voidJournalEntry(tx, {
        entryId: payRun.journalEntryId,
        companyId,
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });
      await tx.update(payRuns).set({ status: "Voided" }).where(eq(payRuns.id, payRunId));
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Pay run voided",
        detail: payRun.periodLabel,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not void this pay run." };
  }

  revalidateAccounting();
  return { success: "Pay run voided." };
}
