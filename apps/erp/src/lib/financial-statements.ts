/**
 * Shared FY-scoped financial-statement computation — Trial Balance,
 * Profit & Loss, and Balance Sheet — extracted from
 * src/app/dashboard/accounting/page.tsx (Phase 10) so the SAK EMKM
 * export (task #131, "The Table Stakes") reuses the exact same
 * aggregation instead of a second calc engine that could drift from the
 * Accounting page's own Reports tab. Both call sites end up agreeing by
 * construction, same reasoning as the header comment on that section of
 * page.tsx.
 */
import { db } from "@nalara/db";
import { chartOfAccounts } from "@nalara/db/schema";
import { eq } from "drizzle-orm";
import type { AccountType } from "@nalara/accounting-core";
import { accountBalances, signedBalanceCents } from "@nalara/accounting-core";
import type { ReportAccountRow, TrialBalanceRow } from "@/app/dashboard/accounting/reports-view";

export type FinancialStatements = {
  trialBalance: TrialBalanceRow[];
  revenueRows: ReportAccountRow[];
  expenseRows: ReportAccountRow[];
  netIncomeCents: number;
  assetRows: ReportAccountRow[];
  liabilityRows: ReportAccountRow[];
  equityRows: ReportAccountRow[];
};

export async function loadFinancialStatements(companyId: number, fiscalYear: string): Promise<FinancialStatements> {
  const allAccounts = await db
    .select()
    .from(chartOfAccounts)
    .where(eq(chartOfAccounts.companyId, companyId))
    .orderBy(chartOfAccounts.sortOrder, chartOfAccounts.code);
  const accounts = allAccounts.filter((a) => a.isActive);
  const accountIds = accounts.map((a) => a.id);

  const balances = accountIds.length
    ? await accountBalances(db, {
        companyId,
        accountIds,
        fromDate: `${fiscalYear}-01-01`,
        toDate: `${fiscalYear}-12-31`,
      })
    : new Map<number, { debitCents: number; creditCents: number }>();

  const trialBalance: TrialBalanceRow[] = accounts
    .map((a) => {
      const bal = balances.get(a.id) ?? { debitCents: 0, creditCents: 0 };
      const signed = signedBalanceCents(a.accountType as AccountType, bal.debitCents, bal.creditCents);
      const debitNormal = a.accountType === "Asset" || a.accountType === "Expense";
      return {
        code: a.code,
        nameEn: a.nameEn,
        nameId: a.nameId,
        debitCents: signed >= 0 ? (debitNormal ? signed : 0) : debitNormal ? 0 : -signed,
        creditCents: signed >= 0 ? (debitNormal ? 0 : signed) : debitNormal ? -signed : 0,
      };
    })
    .filter((row) => row.debitCents > 0 || row.creditCents > 0);

  function rowsFor(accountType: "Revenue" | "Expense" | "Asset" | "Liability" | "Equity"): ReportAccountRow[] {
    return accounts
      .filter((a) => a.accountType === accountType)
      .map((a) => {
        const bal = balances.get(a.id) ?? { debitCents: 0, creditCents: 0 };
        return {
          code: a.code,
          nameEn: a.nameEn,
          nameId: a.nameId,
          amountCents: signedBalanceCents(a.accountType as AccountType, bal.debitCents, bal.creditCents),
        };
      })
      .filter((row) => row.amountCents !== 0);
  }

  const revenueRows = rowsFor("Revenue");
  const expenseRows = rowsFor("Expense");
  const netIncomeCents = revenueRows.reduce((sum, r) => sum + r.amountCents, 0) - expenseRows.reduce((sum, r) => sum + r.amountCents, 0);
  const assetRows = rowsFor("Asset");
  const liabilityRows = rowsFor("Liability");
  const equityRows = rowsFor("Equity");

  return { trialBalance, revenueRows, expenseRows, netIncomeCents, assetRows, liabilityRows, equityRows };
}
