import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@nalara/db";
import {
  auditLog,
  chartOfAccounts,
  companyBudgetLines,
  companyWideSummary,
  emergencyBudgetRequests,
  users,
} from "@nalara/db/schema";
import { requireSession, ROLES } from "@nalara/auth";
import type { AccountType } from "@nalara/accounting-core";
import { accountBalances, signedBalanceCents } from "@nalara/accounting-core";
import { formatCents } from "@nalara/accounting-core";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { FiscalYearFilter } from "@/components/fiscal-year-filter";
import { StatTile } from "@/components/budgeting/charts";
import { getServerI18n } from "@/lib/lang-server";
import { AnnualBudgetForm } from "../company-wide/annual-budget-form";
import { EmergencyRequestForm } from "../company-wide/emergency-request-form";
import { EmergencyRequestsList, type EmergencyRequestRow } from "../company-wide/emergency-requests-list";
import { AnnualBudgetWorkspace } from "./annual-budget-workspace";
import type { CoaBudgetLineRow } from "./coa-budget-lines-table";
import type { SelectableAccount } from "./add-line-form";
import { CoaManagement, type CoaManagementRow } from "./coa-management";
import { SeedCoaButton } from "./seed-coa-button";
import type { SpendableLine } from "./log-spend-form";
import { FeatureUnavailable } from "@/components/feature-unavailable";
import { getCompanyEntitlements } from "@/lib/billing/server";
import { hasFeature } from "@/lib/billing/entitlements";

/**
 * "Company Budget Level" — the single, complete page for this feature
 * (Phase 9, "every feature gets its own distinct page" — previously this
 * page only held the Chart-of-Accounts detail, while the budget ceiling
 * summary + Emergency Budget Addition forms lived on the /dashboard hub
 * itself). Now holds both: the ceiling/emergency-additions section up
 * top (was on /dashboard), then the same CoA-based workspace (add/edit/
 * remove budget lines, log spend, an Audit Trail tab) below. Account
 * names are bilingual (EN/ID), see src/lib/i18n.tsx and src/lib/coa.ts
 * for the default Indonesian PSAK/tax-based CoA template.
 */
export default async function AnnualBudgetDetailPage({
  searchParams,
}: {
  searchParams: Promise<{ fy?: string }>;
}) {
  const { fy } = await searchParams;
  const { t } = await getServerI18n();
  const session = await requireSession();
  const { companyId, role } = session.user;
  const isClientAdmin = role === ROLES.CLIENT_ADMIN;
  const entitlements = companyId ? await getCompanyEntitlements(companyId) : null;
  const canUseBudgets = Boolean(entitlements && hasFeature(entitlements, "budgets"));

  const summary = companyId
    ? (
        await db
          .select()
          .from(companyWideSummary)
          .where(eq(companyWideSummary.companyId, companyId))
          .orderBy(desc(companyWideSummary.fiscalYear))
          .limit(1)
      )[0]
    : undefined;

  const defaultFiscalYear = summary?.fiscalYear ?? String(new Date().getFullYear());
  const fiscalYear = fy && /^\d{4}$/.test(fy) ? fy : defaultFiscalYear;

  const totalBudgetCents = summary?.totalBudgetCents ?? 0;
  const emergencyAdditionsCents = summary?.emergencyAdditionsYtdCents ?? 0;
  // spentYtdCents is computed further down from the general ledger (Phase
  // 10), once the budget lines' own accounts are known — see below.

  const requestRowsRaw = companyId
    ? await db
        .select({
          id: emergencyBudgetRequests.id,
          fiscalYear: emergencyBudgetRequests.fiscalYear,
          amountCents: emergencyBudgetRequests.amountCents,
          reason: emergencyBudgetRequests.reason,
          status: emergencyBudgetRequests.status,
          requestedByName: users.name,
          requestedByEmail: users.email,
        })
        .from(emergencyBudgetRequests)
        .innerJoin(users, eq(emergencyBudgetRequests.requestedByUserId, users.id))
        .where(eq(emergencyBudgetRequests.companyId, companyId))
        .orderBy(desc(emergencyBudgetRequests.createdAt))
        .limit(25)
    : [];

  const requestRows: EmergencyRequestRow[] = requestRowsRaw.map((r) => ({
    id: r.id,
    fiscalYear: r.fiscalYear,
    amountCents: r.amountCents,
    reason: r.reason,
    status: r.status,
    requestedByName: r.requestedByName ?? r.requestedByEmail ?? t("budgetOps.unknownUser"),
  }));

  // All accounts (active + inactive) for the management tab; existing budget
  // lines keep displaying correctly for deactivated accounts regardless.
  const allAccounts = companyId
    ? await db
        .select()
        .from(chartOfAccounts)
        .where(eq(chartOfAccounts.companyId, companyId))
        .orderBy(chartOfAccounts.sortOrder, chartOfAccounts.code)
    : [];

  const accounts = allAccounts.filter((a) => a.isActive);

  const lineRowsRaw = companyId
    ? await db
        .select({
          id: companyBudgetLines.id,
          coaAccountId: companyBudgetLines.coaAccountId,
          budgetCents: companyBudgetLines.budgetCents,
          notes: companyBudgetLines.notes,
          status: companyBudgetLines.status,
          code: chartOfAccounts.code,
          nameEn: chartOfAccounts.nameEn,
          nameId: chartOfAccounts.nameId,
          accountType: chartOfAccounts.accountType,
          category: chartOfAccounts.category,
        })
        .from(companyBudgetLines)
        .innerJoin(chartOfAccounts, eq(companyBudgetLines.coaAccountId, chartOfAccounts.id))
        .where(and(eq(companyBudgetLines.companyId, companyId), eq(companyBudgetLines.fiscalYear, fiscalYear)))
        .orderBy(chartOfAccounts.sortOrder, chartOfAccounts.code)
    : [];

  // Actual spend per line now comes straight from the general ledger
  // (Phase 10) — each line's own account's signed balance within the
  // fiscal year, restricted to Posted entries — instead of the old
  // company_budget_actuals table, which nothing writes to anymore.
  const lineAccountIds = lineRowsRaw.map((row) => row.coaAccountId);
  const balances =
    companyId && lineAccountIds.length
      ? await accountBalances(db, {
          companyId,
          accountIds: lineAccountIds,
          fromDate: `${fiscalYear}-01-01`,
          toDate: `${fiscalYear}-12-31`,
        })
      : new Map<number, { debitCents: number; creditCents: number }>();

  const actualByLine = new Map(
    lineRowsRaw.map((row) => {
      const bal = balances.get(row.coaAccountId);
      const cents = bal ? signedBalanceCents(row.accountType as AccountType, bal.debitCents, bal.creditCents) : 0;
      return [row.id, cents];
    }),
  );

  const lines: CoaBudgetLineRow[] = lineRowsRaw.map((row) => ({
    id: row.id,
    code: row.code,
    nameEn: row.nameEn,
    nameId: row.nameId,
    accountType: row.accountType as CoaBudgetLineRow["accountType"],
    category: row.category,
    budgetCents: row.budgetCents,
    actualCents: actualByLine.get(row.id) ?? 0,
    notes: row.notes,
    status: row.status,
  }));

  const spentYtdCents = lines.reduce((sum, l) => sum + l.actualCents, 0);
  const availableCents = totalBudgetCents + emergencyAdditionsCents - spentYtdCents;

  // "Paid from" options for the Log Spend form's required disbursement
  // account (Phase 10) — Asset accounts only (Bank Accounts, Cash, etc.),
  // active accounts regardless of whether they already have a budget line.
  const assetAccounts: SpendableLine[] = accounts
    .filter((account) => account.accountType === "Asset")
    .map((account) => ({ id: account.id, code: account.code, nameEn: account.nameEn, nameId: account.nameId }));

  const usedAccountIds = new Set(lineRowsRaw.map((row) => row.coaAccountId));
  const availableAccounts: SelectableAccount[] = accounts
    .filter((account) => !usedAccountIds.has(account.id))
    .map((account) => ({
      id: account.id,
      code: account.code,
      nameEn: account.nameEn,
      nameId: account.nameId,
      accountType: account.accountType as SelectableAccount["accountType"],
    }));

  const auditRows = companyId
    ? await db
        .select({
          id: auditLog.id,
          userName: auditLog.userName,
          action: auditLog.action,
          detail: auditLog.detail,
          createdAt: auditLog.createdAt,
        })
        .from(auditLog)
        .where(and(eq(auditLog.companyId, companyId), isNull(auditLog.projectId)))
        .orderBy(desc(auditLog.createdAt))
        .limit(200)
    : [];

  const managementAccounts: CoaManagementRow[] = allAccounts.map((account) => ({
    id: account.id,
    code: account.code,
    nameEn: account.nameEn,
    nameId: account.nameId,
    accountType: account.accountType as CoaManagementRow["accountType"],
    category: account.category,
    isActive: account.isActive,
  }));

  const existingLinesForImport = lineRowsRaw.map((row) => ({
    id: row.id,
    code: row.code,
    nameEn: row.nameEn,
    nameId: row.nameId,
  }));

  if (!canUseBudgets) {
    return (
      <main className="flex flex-1 flex-col gap-6">
        <DashboardPageHeader titleKey="page.annualBudget.title" />
        <FeatureUnavailable feature="budgets" />
        <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
          <h2 className="font-heading font-semibold">{t("coa.manageTab")}</h2>
          {accounts.length === 0 ? (
            isClientAdmin ? (
              <SeedCoaButton />
            ) : (
              <p className="text-sm text-muted-foreground">{t("coa.empty")}</p>
            )
          ) : null}
          <CoaManagement accounts={managementAccounts} canManage={isClientAdmin} />
        </div>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader
        titleKey="page.annualBudget.title"
        descriptionKey="page.annualBudget.description"
        values={{ year: fiscalYear }}
        actions={<FiscalYearFilter action="/dashboard/annual-budget" fiscalYear={fiscalYear} />}
      />

      <div className="flex flex-col gap-6 rounded-2xl border border-border bg-muted/30 p-4 sm:p-5">
        <div>
          <h2 className="font-heading font-semibold">{t("budgetOps.ceiling.title")}</h2>
          <p className="text-xs text-muted-foreground">{t("annualBudget.subtitle")}</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <StatTile variant="brand" label={t("annualBudget.originalBudget")} value={formatCents(totalBudgetCents)} />
          <StatTile label={t("annualBudget.emergencyAdditions")} value={formatCents(emergencyAdditionsCents)} />
          <StatTile label={t("annualBudget.spentYtd")} value={formatCents(spentYtdCents)} />
          <StatTile
            label={t("annualBudget.available")}
            value={formatCents(availableCents)}
            tone={availableCents < 0 ? "var(--destructive)" : undefined}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {isClientAdmin && <AnnualBudgetForm defaultFiscalYear={fiscalYear} />}
          <EmergencyRequestForm defaultFiscalYear={fiscalYear} />
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="font-heading font-semibold">{t("budgetOps.emergency.requestsTitle")}</h3>
          <EmergencyRequestsList requests={requestRows} canDecide={isClientAdmin} />
        </div>
      </div>

      <AnnualBudgetWorkspace
        fiscalYear={fiscalYear}
        hasAccounts={accounts.length > 0}
        canSeed={role === ROLES.CLIENT_ADMIN}
        lines={lines}
        availableAccounts={availableAccounts}
        assetAccounts={assetAccounts}
        auditRows={auditRows}
        managementAccounts={managementAccounts}
        existingLinesForImport={existingLinesForImport}
      />
    </main>
  );
}
