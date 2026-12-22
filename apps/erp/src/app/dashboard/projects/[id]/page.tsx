import { and, desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@nalara/db";
import { actuals, auditLog, budgetLines, projects } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { formatCents } from "@nalara/accounting-core";
import { Tabs } from "@nalara/ui/components/ui/tabs";
import { StatTile, CategoryProgressBar, BudgetVsActualChart, CategoryDonutChart, SpendTrendChart } from "@/components/budgeting/charts";
import { CATEGORY_COLORS } from "@/lib/colors";
import { BudgetLinesTable, type BudgetLineRowData } from "./budget-lines-table";
import { AddLineForm } from "./add-line-form";
import { LogSpendForm } from "./log-spend-form";
import { ImportPanel } from "./import-panel";
import { AuditTrailTable } from "./audit-trail-table";

/**
 * The project workspace: Overview / Budget & Actuals / Audit Trail, per
 * the budgeting module spec. Tenant isolation follows the same pattern as
 * requireProjectAccess() in ./actions.ts — companyId is re-verified here
 * too, this page never trusts the [id] param alone.
 */
export default async function ProjectWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const projectId = Number(id);
  if (!Number.isInteger(projectId)) notFound();

  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) notFound();

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.companyId, companyId)))
    .limit(1);
  if (!project) notFound();

  const lines = await db
    .select()
    .from(budgetLines)
    .where(eq(budgetLines.projectId, projectId))
    .orderBy(budgetLines.category, budgetLines.sortOrder, budgetLines.id);

  const actualTotals = await db
    .select({ budgetLineId: actuals.budgetLineId, total: sql<string>`sum(${actuals.amountCents})` })
    .from(actuals)
    .innerJoin(budgetLines, eq(actuals.budgetLineId, budgetLines.id))
    .where(eq(budgetLines.projectId, projectId))
    .groupBy(actuals.budgetLineId);

  const actualByLine = new Map(actualTotals.map((row) => [row.budgetLineId, Number(row.total)]));

  // Monthly totals for the Overview tab's spend-trend line chart.
  const monthlyActualsRaw = await db
    .select({
      month: sql<string>`to_char(${actuals.spendDate}, 'YYYY-MM')`,
      total: sql<string>`sum(${actuals.amountCents})`,
    })
    .from(actuals)
    .innerJoin(budgetLines, eq(actuals.budgetLineId, budgetLines.id))
    .where(eq(budgetLines.projectId, projectId))
    .groupBy(sql`to_char(${actuals.spendDate}, 'YYYY-MM')`)
    .orderBy(sql`to_char(${actuals.spendDate}, 'YYYY-MM')`);
  const monthlyActuals = monthlyActualsRaw.map((row) => ({
    label: formatMonthLabel(row.month),
    amountCents: Number(row.total),
  }));

  const lineRows: BudgetLineRowData[] = lines.map((line) => ({
    id: line.id,
    item: line.item,
    category: line.category as "Direct" | "Indirect" | "Contingency",
    budgetCents: line.budgetCents,
    actualCents: actualByLine.get(line.id) ?? 0,
    notes: line.notes,
    status: line.status,
    isAutoContingency: line.isAutoContingency,
  }));

  const categories: ("Direct" | "Indirect" | "Contingency")[] = ["Direct", "Indirect", "Contingency"];
  const categoryRows = categories.map((category) => {
    const rowsInCategory = lineRows.filter((l) => l.category === category);
    return {
      category,
      budgetCents: rowsInCategory.reduce((sum, l) => sum + l.budgetCents, 0),
      actualCents: rowsInCategory.reduce((sum, l) => sum + l.actualCents, 0),
    };
  });

  const totalBudgetCents = lineRows.reduce((sum, l) => sum + l.budgetCents, 0);
  const totalActualCents = lineRows.reduce((sum, l) => sum + l.actualCents, 0);
  const remainingCents = totalBudgetCents - totalActualCents;

  const auditRows = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.projectId, projectId))
    .orderBy(desc(auditLog.createdAt))
    .limit(200);

  const existingLinesForImport = lineRows.map((l) => ({ id: l.id, item: l.item, category: l.category }));
  const linesForSpendForm = lineRows.filter((l) => !l.isAutoContingency).map((l) => ({ id: l.id, item: l.item }));

  return (
    <main className="flex flex-1 flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground">
            ← Back to dashboard
          </Link>
          <h1 className="font-heading text-2xl font-semibold">{project.name}</h1>
          <p className="text-sm text-muted-foreground">
            {project.periodLabel ? `${project.periodLabel} · ` : ""}
            {project.currency} · Contingency {project.contingencyPercent}%
          </p>
        </div>
      </div>

      <Tabs
        defaultTab="overview"
        tabs={[
          {
            key: "overview",
            label: "Overview",
            content: (
              <div className="flex flex-col gap-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <StatTile
                    variant="brand"
                    label="Total budget"
                    value={formatCents(totalBudgetCents, project.currency)}
                  />
                  <StatTile label="Total actual" value={formatCents(totalActualCents, project.currency)} />
                  <StatTile
                    label="Remaining"
                    value={formatCents(remainingCents, project.currency)}
                    tone={remainingCents < 0 ? "#d03b3b" : undefined}
                  />
                </div>

                <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
                  <h3 className="font-heading font-semibold">By category</h3>
                  {categoryRows.map((row) => (
                    <CategoryProgressBar
                      key={row.category}
                      category={row.category}
                      budgetCents={row.budgetCents}
                      actualCents={row.actualCents}
                      currency={project.currency}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-border p-4">
                    <h3 className="mb-4 font-heading font-semibold">Budget vs. actual</h3>
                    <BudgetVsActualChart rows={categoryRows} currency={project.currency} />
                  </div>
                  <div className="rounded-lg border border-border p-4">
                    <h3 className="mb-4 font-heading font-semibold">Budget composition</h3>
                    <CategoryDonutChart
                      title="Budget composition by category"
                      currency={project.currency}
                      segments={categoryRows.map((row) => ({
                        label: row.category,
                        valueCents: row.budgetCents,
                        color: CATEGORY_COLORS[row.category],
                      }))}
                    />
                  </div>
                  <div className="rounded-lg border border-border p-4 lg:col-span-2">
                    <h3 className="mb-4 font-heading font-semibold">Spend over time</h3>
                    <SpendTrendChart title="Monthly actual spend" currency={project.currency} points={monthlyActuals} />
                  </div>
                </div>
              </div>
            ),
          },
          {
            key: "budget",
            label: "Budget & Actuals",
            content: (
              <div className="flex flex-col gap-6">
                <BudgetLinesTable projectId={projectId} lines={lineRows} currency={project.currency} />
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <AddLineForm projectId={projectId} />
                  <LogSpendForm projectId={projectId} lines={linesForSpendForm} />
                </div>
                <ImportPanel projectId={projectId} existingLines={existingLinesForImport} />
              </div>
            ),
          },
          {
            key: "audit",
            label: "Audit Trail",
            content: <AuditTrailTable rows={auditRows} />,
          },
        ]}
      />
    </main>
  );
}

const MONTH_ABBREVIATIONS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** "2026-09" -> "Sep 2026", for the spend-trend chart's x-axis labels. */
function formatMonthLabel(yyyyMm: string): string {
  const [year, month] = yyyyMm.split("-");
  const index = Number(month) - 1;
  const abbrev = MONTH_ABBREVIATIONS[index] ?? month;
  return `${abbrev} ${year}`;
}
