"use client";

import { formatCents } from "@nalara/accounting-core";
import { useLanguage } from "@nalara/i18n";

export type CashflowBucketRow = {
  key: string;
  label: string;
  inflowCents: number;
  outflowCents: number;
  netCents: number;
  projectedBalanceCents: number;
};

/**
 * Cash-flow forecasting (Phase 16) — read-only, no new schema: projects
 * the current combined balance of every bank/cash (Asset) account forward
 * against outstanding invoice inflows and bill outflows, bucketed by due
 * date (Overdue, then the current + next 3 calendar months, then
 * Beyond). Pure arithmetic over data every other tab already shows —
 * nothing here is stored.
 */
export function CashflowView({ currentCashCents, buckets }: { currentCashCents: number; buckets: CashflowBucketRow[] }) {
  const { t } = useLanguage();
  const lowestProjected = buckets.reduce((min, b) => Math.min(min, b.projectedBalanceCents), currentCashCents);

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-lg border border-border p-4">
        <p className="text-xs text-muted-foreground">{t("acctCore.cashflow.currentBalance")}</p>
        <p className="font-heading text-2xl font-semibold">{formatCents(currentCashCents)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{t("acctCore.cashflow.description")}</p>
        {lowestProjected < 0 && (
          <p className="mt-2 text-sm text-destructive">
            {t("acctCore.cashflow.negativeWarning", { amount: formatCents(lowestProjected) })}
          </p>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/20 text-left text-xs font-medium text-muted-foreground">
              <th className="py-2 pl-4 pr-2">{t("acctCore.cashflow.period")}</th>
              <th className="py-2 pr-2 text-right">{t("acctCore.cashflow.inflows")}</th>
              <th className="py-2 pr-2 text-right">{t("acctCore.cashflow.outflows")}</th>
              <th className="py-2 pr-2 text-right">{t("acctCore.cashflow.net")}</th>
              <th className="py-2 pr-4 text-right">{t("acctCore.cashflow.projectedBalance")}</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((b) => (
              <tr key={b.key} className={`border-b border-border/40 ${b.key === "overdue" && (b.inflowCents > 0 || b.outflowCents > 0) ? "bg-destructive/5" : ""}`}>
                <td className="py-1.5 pl-4 pr-2 font-medium">{b.label}</td>
                <td className="py-1.5 pr-2 text-right text-status-positive-fg">{b.inflowCents > 0 ? `+${formatCents(b.inflowCents)}` : "—"}</td>
                <td className="py-1.5 pr-2 text-right text-destructive">{b.outflowCents > 0 ? `-${formatCents(b.outflowCents)}` : "—"}</td>
                <td className={`py-1.5 pr-2 text-right ${b.netCents < 0 ? "text-destructive" : "text-muted-foreground"}`}>
                  {b.netCents === 0 ? "—" : `${b.netCents > 0 ? "+" : ""}${formatCents(b.netCents)}`}
                </td>
                <td className={`py-1.5 pr-4 text-right font-medium ${b.projectedBalanceCents < 0 ? "text-destructive" : ""}`}>
                  {formatCents(b.projectedBalanceCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
