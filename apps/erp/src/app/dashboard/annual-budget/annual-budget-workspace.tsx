"use client";

import { Tabs } from "@nalara/ui/components/ui/tabs";
import { StatTile, CategoryProgressBar } from "@/components/budgeting/charts";
import { formatCents } from "@nalara/accounting-core";
import { useLanguage } from "@nalara/i18n";
import { AuditTrailTable, type AuditRow } from "../projects/[id]/audit-trail-table";
import { AddLineForm, type SelectableAccount } from "./add-line-form";
import { LogSpendForm, type SpendableLine } from "./log-spend-form";
import { CoaBudgetLinesTable, type CoaBudgetLineRow } from "./coa-budget-lines-table";
import { SeedCoaButton } from "./seed-coa-button";
import { CoaManagement, type CoaManagementRow } from "./coa-management";
import { AnnualImportPanel } from "./import-panel";

const ACCOUNT_TYPE_ORDER = ["Asset", "Liability", "Equity", "Revenue", "Expense"] as const;

export function AnnualBudgetWorkspace({
  fiscalYear,
  hasAccounts,
  canSeed,
  lines,
  availableAccounts,
  assetAccounts,
  auditRows,
  managementAccounts,
  existingLinesForImport,
}: {
  fiscalYear: string;
  hasAccounts: boolean;
  canSeed: boolean;
  lines: CoaBudgetLineRow[];
  availableAccounts: SelectableAccount[];
  assetAccounts: SpendableLine[];
  auditRows: AuditRow[];
  managementAccounts: CoaManagementRow[];
  existingLinesForImport: { id: number; code: string; nameEn: string; nameId: string }[];
}) {
  const { t } = useLanguage();

  if (!hasAccounts) {
    return (
      <div className="rounded-lg border border-border p-8">
        {canSeed ? (
          <SeedCoaButton />
        ) : (
          <p className="text-sm text-muted-foreground">{t("coa.empty")}</p>
        )}
        <div className="mt-6">
          <CoaManagement accounts={managementAccounts} canManage={canSeed} />
        </div>
      </div>
    );
  }

  const totalBudgetCents = lines.reduce((sum, l) => sum + l.budgetCents, 0);
  const totalActualCents = lines.reduce((sum, l) => sum + l.actualCents, 0);
  const remainingCents = totalBudgetCents - totalActualCents;

  const byType = ACCOUNT_TYPE_ORDER.map((accountType) => {
    const inType = lines.filter((l) => l.accountType === accountType);
    return {
      accountType,
      budgetCents: inType.reduce((sum, l) => sum + l.budgetCents, 0),
      actualCents: inType.reduce((sum, l) => sum + l.actualCents, 0),
    };
  }).filter((row) => row.budgetCents > 0 || row.actualCents > 0);

  const spendableLines: SpendableLine[] = lines.map((l) => ({ id: l.id, code: l.code, nameEn: l.nameEn, nameId: l.nameId }));

  return (
    <Tabs
      defaultTab="overview"
      tabs={[
        {
          key: "overview",
          label: t("coa.overview"),
          content: (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <StatTile variant="brand" label={t("coa.totalBudget")} value={formatCents(totalBudgetCents)} />
                <StatTile label={t("coa.totalActual")} value={formatCents(totalActualCents)} />
                <StatTile
                  label={t("coa.remaining")}
                  value={formatCents(remainingCents)}
                  tone={remainingCents < 0 ? "var(--destructive)" : undefined}
                />
              </div>

              <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
                <h3 className="font-heading font-semibold">{t("coa.byType")}</h3>
                {byType.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("coa.noLinesYet")}</p>
                ) : (
                  byType.map((row) => (
                    <CategoryProgressBar
                      key={row.accountType}
                      category={t(`accountType.${row.accountType}`)}
                      budgetCents={row.budgetCents}
                      actualCents={row.actualCents}
                      currency="IDR"
                    />
                  ))
                )}
              </div>
            </div>
          ),
        },
        {
          key: "budget",
          label: t("coa.budgetByAccount"),
          content: (
            <div className="flex flex-col gap-6">
              <CoaBudgetLinesTable lines={lines} />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <AddLineForm fiscalYear={fiscalYear} accounts={availableAccounts} />
                <LogSpendForm lines={spendableLines} paidFromAccounts={assetAccounts} />
              </div>
              <AnnualImportPanel
                fiscalYear={fiscalYear}
                existingLines={existingLinesForImport}
                availableAccounts={availableAccounts}
              />
            </div>
          ),
        },
        {
          key: "coa",
          label: t("coa.manageTab"),
          content: <CoaManagement accounts={managementAccounts} canManage={canSeed} />,
        },
        {
          key: "audit",
          label: t("accounting.nav.auditTrail"),
          content: <AuditTrailTable rows={auditRows} />,
        },
      ]}
    />
  );
}
