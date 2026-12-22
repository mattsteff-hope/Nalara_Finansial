import { and, desc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { db } from "@nalara/db";
import {
  actuals,
  budgetLines,
  chartOfAccounts,
  companyBudgetLines,
  companyWideSummary,
  projects,
} from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import type { AccountType } from "@nalara/accounting-core";
import { accountBalances, signedBalanceCents } from "@nalara/accounting-core";
import { formatCents } from "@nalara/accounting-core";
import { budgetHealthStatus } from "@nalara/accounting-core";
import { BUDGET_HEALTH_COLORS, BUDGET_HEALTH_LABELS } from "@/lib/colors";
import { Input } from "@nalara/ui/components/ui/input";
import { Button } from "@nalara/ui/components/ui/button";
import { StatTile, CategoryProgressBar } from "@/components/budgeting/charts";

const ACCOUNT_TYPE_ORDER = ["Asset", "Liability", "Equity", "Revenue", "Expense"] as const;

/**
 * "Comprehensive Company-Wide Roll-up" — the company-wide roll-up: the
 * Annual Company Budget (Chart-of-Accounts based, see
 * /dashboard/annual-budget) plus every project's own budget, combined
 * into one picture. Only IDR figures are summed into the grand totals
 * (projects can each pick their own currency, see projects.currency);
 * other-currency projects are shown in the by-project table with their
 * own totals but excluded from the sum to avoid silently mixing
 * currencies.
 *
 * Phase 9: promoted to a first-class option on the /dashboard hub, with
 * its own distinct page (this one) alongside the other features —
 * nothing about the data or the page itself changed, just its status.
 */
export default async function CompanyWideDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ fy?: string }>;
}) {
  const { fy } = await searchParams;
  const session = await requireSession();
  const { companyId } = session.user;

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

  const fySummary = companyId
    ? (
        await db
          .select()
          .from(companyWideSummary)
          .where(and(eq(companyWideSummary.companyId, companyId), eq(companyWideSummary.fiscalYear, fiscalYear)))
          .limit(1)
      )[0]
    : undefined;

  const annualCeilingCents = (fySummary?.totalBudgetCents ?? 0) + (fySummary?.emergencyAdditionsYtdCents ?? 0);

  // ---------- Annual Company Budget (Chart of Accounts) for this FY ----------
  const annualLinesRaw = companyId
    ? await db
        .select({
          id: companyBudgetLines.id,
          coaAccountId: companyBudgetLines.coaAccountId,
          budgetCents: companyBudgetLines.budgetCents,
          accountType: chartOfAccounts.accountType,
        })
        .from(companyBudgetLines)
        .innerJoin(chartOfAccounts, eq(companyBudgetLines.coaAccountId, chartOfAccounts.id))
        .where(and(eq(companyBudgetLines.companyId, companyId), eq(companyBudgetLines.fiscalYear, fiscalYear)))
    : [];

  // Actual spend, straight from the general ledger (Phase 10) — each
  // line's own account's signed balance for the fiscal year, restricted to
  // Posted entries. Nothing writes to company_budget_actuals anymore.
  const annualAccountIds = annualLinesRaw.map((l) => l.coaAccountId);
  const annualBalances =
    companyId && annualAccountIds.length
      ? await accountBalances(db, {
          companyId,
          accountIds: annualAccountIds,
          fromDate: `${fiscalYear}-01-01`,
          toDate: `${fiscalYear}-12-31`,
        })
      : new Map<number, { debitCents: number; creditCents: number }>();

  const annualActualByLine = new Map(
    annualLinesRaw.map((l) => {
      const bal = annualBalances.get(l.coaAccountId);
      const cents = bal ? signedBalanceCents(l.accountType as AccountType, bal.debitCents, bal.creditCents) : 0;
      return [l.id, cents];
    }),
  );

  const annualAllocatedCents = annualLinesRaw.reduce((sum, l) => sum + l.budgetCents, 0);
  const annualActualCents = annualLinesRaw.reduce((sum, l) => sum + (annualActualByLine.get(l.id) ?? 0), 0);

  const annualByType = ACCOUNT_TYPE_ORDER.map((accountType) => {
    const inType = annualLinesRaw.filter((l) => l.accountType === accountType);
    return {
      accountType,
      budgetCents: inType.reduce((sum, l) => sum + l.budgetCents, 0),
      actualCents: inType.reduce((sum, l) => sum + (annualActualByLine.get(l.id) ?? 0), 0),
    };
  }).filter((row) => row.budgetCents > 0 || row.actualCents > 0);

  // ---------- Every project's own budget/actual totals ----------
  const projectList = companyId
    ? await db
        .select({ id: projects.id, name: projects.name, periodLabel: projects.periodLabel, currency: projects.currency })
        .from(projects)
        .where(eq(projects.companyId, companyId))
        .orderBy(projects.sortOrder, projects.name)
    : [];

  const projectIds = projectList.map((p) => p.id);

  const projectBudgetTotals = projectIds.length
    ? await db
        .select({ projectId: budgetLines.projectId, total: sql<string>`COALESCE(SUM(${budgetLines.budgetCents}), 0)` })
        .from(budgetLines)
        .where(inArray(budgetLines.projectId, projectIds))
        .groupBy(budgetLines.projectId)
    : [];

  const projectActualTotals = projectIds.length
    ? await db
        .select({ projectId: budgetLines.projectId, total: sql<string>`COALESCE(SUM(${actuals.amountCents}), 0)` })
        .from(actuals)
        .innerJoin(budgetLines, eq(actuals.budgetLineId, budgetLines.id))
        .where(inArray(budgetLines.projectId, projectIds))
        .groupBy(budgetLines.projectId)
    : [];

  const budgetByProject = new Map(projectBudgetTotals.map((r) => [r.projectId, Number(r.total)]));
  const actualByProject = new Map(projectActualTotals.map((r) => [r.projectId, Number(r.total)]));

  const projectRows = projectList.map((p) => {
    const budgetCents = budgetByProject.get(p.id) ?? 0;
    const actualCents = actualByProject.get(p.id) ?? 0;
    return {
      ...p,
      budgetCents,
      actualCents,
      remainingCents: budgetCents - actualCents,
      health: budgetHealthStatus(budgetCents, actualCents),
    };
  });

  const idrProjectRows = projectRows.filter((p) => p.currency === "IDR");
  const otherProjectRows = projectRows.filter((p) => p.currency !== "IDR");

  const projectBudgetSumIdr = idrProjectRows.reduce((sum, p) => sum + p.budgetCents, 0);
  const projectActualSumIdr = idrProjectRows.reduce((sum, p) => sum + p.actualCents, 0);

  const grandBudgetCents = annualCeilingCents + projectBudgetSumIdr;
  const grandActualCents = annualActualCents + projectActualSumIdr;
  const grandAvailableCents = grandBudgetCents - grandActualCents;

  return (
    <main className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground">
          ← Back to dashboard
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold">Comprehensive Company-Wide Roll-up</h1>
            <p className="text-sm text-muted-foreground">
              Company Budget Level plus every project, combined — FY{fiscalYear}
            </p>
          </div>
          <form action="/dashboard/company-wide" method="GET" className="flex items-end gap-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="fy" className="text-xs text-muted-foreground">
                Fiscal year
              </label>
              <Input id="fy" name="fy" defaultValue={fiscalYear} className="w-24" />
            </div>
            <Button type="submit" size="sm" variant="outline">
              Go
            </Button>
          </form>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile
          variant="brand"
          label="Total budgeted"
          value={formatCents(grandBudgetCents)}
          sublabel="Annual budget + all IDR projects"
        />
        <StatTile label="Total actual" value={formatCents(grandActualCents)} />
        <StatTile
          label="Total available"
          value={formatCents(grandAvailableCents)}
          tone={grandAvailableCents < 0 ? "#d03b3b" : undefined}
        />
      </div>

      {otherProjectRows.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Only IDR figures are included in the totals above. {otherProjectRows.length} project(s) in other
          currencies are listed below with their own totals but excluded from the company-wide sum to avoid
          mixing currencies.
        </p>
      )}

      <div className="rounded-lg border border-border p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading font-semibold">Annual Company Budget (Chart of Accounts)</h3>
          <Button asChild size="sm" variant="outline">
            <Link href="/dashboard/annual-budget">View detail →</Link>
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatTile label="Authorized ceiling" value={formatCents(annualCeilingCents)} sublabel="Original + emergency additions" />
          <StatTile label="Allocated to accounts" value={formatCents(annualAllocatedCents)} />
          <StatTile label="Actual" value={formatCents(annualActualCents)} />
        </div>
        {annualByType.length > 0 && (
          <div className="mt-4 flex flex-col gap-3">
            {annualByType.map((row) => (
              <CategoryProgressBar
                key={row.accountType}
                category={row.accountType}
                budgetCents={row.budgetCents}
                actualCents={row.actualCents}
                currency="IDR"
              />
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg border border-border p-4">
        <h3 className="mb-3 font-heading font-semibold">By project</h3>
        {projectRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No projects yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2">Project</th>
                  <th className="px-3 py-2">Currency</th>
                  <th className="px-3 py-2">Budget</th>
                  <th className="px-3 py-2">Actual</th>
                  <th className="px-3 py-2">Remaining</th>
                  <th className="px-3 py-2">Health</th>
                </tr>
              </thead>
              <tbody>
                {projectRows.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-none transition-colors hover:bg-muted/40">
                    <td className="px-3 py-2">
                      <Link href={`/dashboard/projects/${p.id}`} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                      {p.periodLabel && <span className="ml-2 text-xs text-muted-foreground">{p.periodLabel}</span>}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{p.currency}</td>
                    <td className="px-3 py-2">{formatCents(p.budgetCents, p.currency)}</td>
                    <td className="px-3 py-2">{formatCents(p.actualCents, p.currency)}</td>
                    <td className="px-3 py-2" style={{ color: p.remainingCents < 0 ? "#d03b3b" : undefined }}>
                      {formatCents(p.remainingCents, p.currency)}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-medium"
                        style={{ color: BUDGET_HEALTH_COLORS[p.health] }}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: BUDGET_HEALTH_COLORS[p.health] }}
                        />
                        {BUDGET_HEALTH_LABELS[p.health]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
