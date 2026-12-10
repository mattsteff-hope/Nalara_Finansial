"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Select } from "@nalara/ui/components/ui/select";
import { Tabs } from "@nalara/ui/components/ui/tabs";
import { useLanguage } from "@nalara/i18n";
import type { MarginReportRow, ReceivingReport, SalesGroup, SalesReportRow, StockVarianceReport } from "@/lib/pos-reports";

function money(cents: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(cents / 100);
}

function RangeLinks({ warehouseId, days, groupBy }: { warehouseId: number; days: number; groupBy: SalesGroup }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {[7, 30, 90].map((range) => (
        <Link
          key={range}
          href={`/reports?outlet=${warehouseId}&days=${range}&group=${groupBy}`}
          className={`rounded-md border px-3 py-1.5 text-sm ${range === days ? "border-brand bg-brand/10 font-semibold text-brand" : "border-border text-muted-foreground hover:bg-accent/50"}`}
        >
          {range === 7 ? t("rep.last7") : range === 30 ? t("rep.last30") : t("rep.last90")}
        </Link>
      ))}
    </div>
  );
}

export function ReportsWorkspace({
  outlets,
  warehouseId,
  days,
  groupBy,
  sales,
  margin,
  stockVariance,
  receiving,
}: {
  outlets: { id: number; name: string }[];
  warehouseId: number;
  days: number;
  groupBy: SalesGroup;
  sales: SalesReportRow[];
  margin: MarginReportRow[];
  stockVariance: StockVarianceReport;
  receiving: ReceivingReport;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const maxSales = Math.max(1, ...sales.map((row) => row.revenueCents));
  const totalRevenue = sales.reduce((sum, row) => sum + row.revenueCents, 0);
  const totalMargin = margin.reduce((sum, row) => sum + row.marginCents, 0);
  const totalCost = margin.reduce((sum, row) => sum + row.costCents, 0);
  // Margin cards use the native-sales rows only (imported history has no cost basis).
  const marginRevenue = margin.reduce((sum, row) => sum + row.revenueCents, 0);
  const marginPercent = marginRevenue > 0 ? Math.round((totalMargin / marginRevenue) * 100) : 0;

  const groupLabels: Record<SalesGroup, string> = {
    day: t("rep.group.day"),
    category: t("rep.group.category"),
    item: t("rep.group.item"),
    payment: t("rep.group.payment"),
  };

  function SalesTab() {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{t("rep.groupBy")}</span>
          {(Object.keys(groupLabels) as SalesGroup[]).map((group) => (
            <Link
              key={group}
              href={`/reports?outlet=${warehouseId}&days=${days}&group=${group}`}
              className={`rounded-md border px-2.5 py-1 text-sm ${group === groupBy ? "border-brand bg-brand/10 font-semibold text-brand" : "border-border text-muted-foreground hover:bg-accent/50"}`}
            >
              {groupLabels[group]}
            </Link>
          ))}
        </div>
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">{groupLabels[groupBy]}</th>
                {groupBy !== "day" && groupBy !== "payment" && <th className="px-3 py-2 text-right">{t("rep.qty")}</th>}
                {groupBy !== "item" && groupBy !== "category" && <th className="px-3 py-2 text-right">{t("rep.orders")}</th>}
                <th className="px-3 py-2 text-right">{t("rep.revenue")}</th>
                <th className="px-3 py-2 w-1/3" />
              </tr>
            </thead>
            <tbody>
              {sales.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-4 text-muted-foreground">{t("rep.noData")}</td></tr>
              )}
              {sales.map((row) => (
                <tr key={row.key} className="border-b border-border/60 last:border-0">
                  <td className="px-3 py-2">{row.label}</td>
                  {groupBy !== "day" && groupBy !== "payment" && <td className="px-3 py-2 text-right tabular-nums">{row.quantity}</td>}
                  {groupBy !== "item" && groupBy !== "category" && <td className="px-3 py-2 text-right tabular-nums">{row.orderCount}</td>}
                  <td className="px-3 py-2 text-right tabular-nums">{money(row.revenueCents)}</td>
                  <td className="px-3 py-2">
                    <span className="block h-2 rounded-sm bg-brand/70" style={{ width: `${Math.max(2, Math.round((row.revenueCents / maxSales) * 100))}%` }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted-foreground">{t("rep.salesTotal")}: <span className="font-semibold text-foreground">{money(totalRevenue)}</span></p>
        <p className="text-xs text-muted-foreground">{t("rep.importedNote")}</p>
      </div>
    );
  }

  function MarginTab() {
    return (
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs uppercase text-muted-foreground">{t("rep.revenue")}</p><p className="font-heading text-lg font-semibold tabular-nums">{money(marginRevenue)}</p></div>
          <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs uppercase text-muted-foreground">{t("rep.cogs")}</p><p className="font-heading text-lg font-semibold tabular-nums">{money(totalCost)}</p></div>
          <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs uppercase text-muted-foreground">{t("rep.margin")}</p><p className="font-heading text-lg font-semibold tabular-nums">{money(totalMargin)}</p></div>
          <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs uppercase text-muted-foreground">{t("rep.marginPct")}</p><p className="font-heading text-lg font-semibold tabular-nums">{marginPercent}%</p></div>
        </div>
        <p className="text-xs text-muted-foreground">{t("rep.marginNote")}</p>
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">{t("rep.item")}</th>
                <th className="px-3 py-2 text-right">{t("rep.qty")}</th>
                <th className="px-3 py-2 text-right">{t("rep.revenue")}</th>
                <th className="px-3 py-2 text-right">{t("rep.cogs")}</th>
                <th className="px-3 py-2 text-right">{t("rep.margin")}</th>
                <th className="px-3 py-2 text-right">{t("rep.marginPct")}</th>
              </tr>
            </thead>
            <tbody>
              {margin.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-4 text-muted-foreground">{t("rep.noData")}</td></tr>
              )}
              {margin.map((row) => (
                <tr key={`${row.menuItemId}-${row.name}`} className="border-b border-border/60 last:border-0">
                  <td className="px-3 py-2">
                    {row.name}
                    {!row.hasRecipe && <span className="ml-2 text-xs text-muted-foreground">({t("rep.noRecipe")})</span>}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{row.quantity}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(row.revenueCents)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(row.costCents)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(row.marginCents)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${row.marginPercent < 0 ? "text-destructive" : ""}`}>{row.hasRecipe ? `${row.marginPercent}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  function StockTab() {
    return (
      <div className="flex flex-col gap-3">
        {stockVariance.takes.length === 0 && <p className="text-sm text-muted-foreground">{t("rep.noStockTakes")}</p>}
        {stockVariance.takes.map((take) => (
          <div key={take.id} className="rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <p className="font-heading text-sm font-semibold">{take.businessDateLabel} · {take.memo || `#${take.id}`}</p>
              <p className={`text-sm tabular-nums ${take.netVarianceCents < 0 ? "text-destructive" : "text-emerald-600"}`}>{money(take.netVarianceCents)}</p>
            </div>
            <table className="mt-2 w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-2 py-1">{t("rep.item")}</th>
                  <th className="px-2 py-1 text-right">{t("rep.expected")}</th>
                  <th className="px-2 py-1 text-right">{t("rep.counted")}</th>
                  <th className="px-2 py-1 text-right">{t("rep.variance")}</th>
                  <th className="px-2 py-1 text-right">{t("rep.value")}</th>
                </tr>
              </thead>
              <tbody>
                {take.lines.map((line) => (
                  <tr key={line.id} className="border-t border-border/60">
                    <td className="px-2 py-1">{line.sku} — {line.name}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{line.expectedQuantity} {line.unit}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{line.countedQuantity} {line.unit}</td>
                    <td className={`px-2 py-1 text-right tabular-nums ${line.varianceQuantity < 0 ? "text-destructive" : ""}`}>{line.varianceQuantity}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{money(line.varianceCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    );
  }

  function PurchasesTab() {
    return (
      <div className="flex flex-col gap-3">
        {receiving.receipts.length === 0 && <p className="text-sm text-muted-foreground">{t("rep.noReceipts")}</p>}
        {receiving.receipts.map((receipt) => (
          <div key={receipt.id} className="rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <p className="font-heading text-sm font-semibold">{new Date(receipt.createdAt).toLocaleDateString("id-ID")} · {receipt.label}</p>
              <p className="text-sm tabular-nums">{money(receipt.totalCents)}</p>
            </div>
            <table className="mt-2 w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-2 py-1">{t("rep.item")}</th>
                  <th className="px-2 py-1 text-right">{t("rep.qty")}</th>
                  <th className="px-2 py-1 text-right">{t("rep.unitCost")}</th>
                  <th className="px-2 py-1 text-right">{t("rep.lineTotal")}</th>
                </tr>
              </thead>
              <tbody>
                {receipt.lines.map((line) => (
                  <tr key={line.id} className="border-t border-border/60">
                    <td className="px-2 py-1">{line.sku} — {line.name}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{line.quantity} {line.unit}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{money(line.unitCostCents)}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{money(line.totalCostCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    );
  }

  const tabs = [
    { key: "sales", label: t("rep.tab.sales"), content: <SalesTab /> },
    { key: "margin", label: t("rep.tab.margin"), content: <MarginTab /> },
    { key: "stock", label: t("rep.tab.stock"), content: <StockTab /> },
    { key: "purchases", label: t("rep.tab.purchases"), content: <PurchasesTab /> },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold">{t("rep.pageTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("rep.pageSubtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RangeLinks warehouseId={warehouseId} days={days} groupBy={groupBy} />
          {outlets.length > 1 && (
            <Select
              aria-label="Outlet"
              value={String(warehouseId)}
              onChange={(event) => router.push(`/reports?outlet=${event.target.value}&days=${days}&group=${groupBy}`)}
              className="w-44"
            >
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>{outlet.name}</option>
              ))}
            </Select>
          )}
          <Link href="/" className="text-sm font-medium text-brand underline-offset-4 hover:underline">{t("rep.backToPos")}</Link>
        </div>
      </div>
      <Tabs tabs={tabs} />
    </div>
  );
}
