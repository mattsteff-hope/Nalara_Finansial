"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import type { ManagerOverview } from "@/lib/pos-reports";

function money(cents: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(cents / 100);
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "accent" }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 font-heading text-xl font-semibold tabular-nums ${tone === "accent" ? "text-brand" : ""}`}>{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ManagerWorkspace({
  outlets,
  warehouseId,
  days,
  overview,
  recentCloses,
}: {
  outlets: { id: number; name: string }[];
  warehouseId: number;
  days: number;
  overview: ManagerOverview;
  recentCloses: { id: number; businessDate: string; salesCents: number; varianceCents: number }[];
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const maxDaily = Math.max(1, ...overview.daily.map((row) => row.salesCents));
  const grossMarginPercent = overview.revenueCents > 0 ? Math.round((overview.grossProfitCents / overview.revenueCents) * 100) : 0;
  const paymentTotal = Math.max(1, overview.paymentMix.reduce((sum, row) => sum + row.totalCents, 0));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold">{t("mgr.pageTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("mgr.pageSubtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[1, 7, 30].map((range) => (
            <Link
              key={range}
              href={`/manager?outlet=${warehouseId}&days=${range}`}
              className={`rounded-md border px-3 py-1.5 text-sm ${range === days ? "border-brand bg-brand/10 font-semibold text-brand" : "border-border text-muted-foreground hover:bg-accent/50"}`}
            >
              {range === 1 ? t("mgr.today") : range === 7 ? t("mgr.last7") : t("mgr.last30")}
            </Link>
          ))}
          {outlets.length > 1 && (
            <Select
              aria-label="Outlet"
              value={String(warehouseId)}
              onChange={(event) => router.push(`/manager?outlet=${event.target.value}&days=${days}`)}
              className="w-44"
            >
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>{outlet.name}</option>
              ))}
            </Select>
          )}
          <Link href="/" className="text-sm font-medium text-brand underline-offset-4 hover:underline">
            {t("mgr.backToPos")}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label={t("mgr.revenue")} value={money(overview.revenueCents)} tone="accent" />
        <Stat label={t("mgr.orders")} value={String(overview.orderCount)} />
        <Stat label={t("mgr.avgTicket")} value={money(overview.avgTicketCents)} />
        <Stat label={t("mgr.cogs")} value={money(overview.cogsCents)} />
        <Stat label={t("mgr.grossProfit")} value={money(overview.grossProfitCents)} hint={`${grossMarginPercent}%`} />
        <Stat label={t("mgr.openTabs")} value={String(overview.openTabs.count)} hint={money(overview.openTabs.totalCents)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-base font-semibold">{t("mgr.daily")}</h2>
          {overview.daily.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t("mgr.noSales")}</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {overview.daily.map((row) => (
                <li key={row.day} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{row.day}</span>
                  <span className="h-2 rounded-sm bg-brand/70" style={{ width: `${Math.max(2, Math.round((row.salesCents / maxDaily) * 55))}%` }} />
                  <span className="ml-auto tabular-nums">{money(row.salesCents)}</span>
                  <span className="w-10 text-right text-xs text-muted-foreground">{row.orderCount}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-base font-semibold">{t("mgr.paymentMix")}</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm">
            {overview.paymentMix.length === 0 && <li className="text-muted-foreground">{t("mgr.noSales")}</li>}
            {overview.paymentMix.map((row) => (
              <li key={row.method} className="flex items-center gap-3">
                <span className="w-16 shrink-0">{row.method}</span>
                <span className="h-2 rounded-sm bg-brand/70" style={{ width: `${Math.max(2, Math.round((row.totalCents / paymentTotal) * 55))}%` }} />
                <span className="ml-auto tabular-nums">{money(row.totalCents)}</span>
                <span className="w-10 text-right text-xs text-muted-foreground">{Math.round((row.totalCents / paymentTotal) * 100)}%</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">{t("mgr.discounts")}: {money(overview.discountCents)} · {t("mgr.ppn")}: {money(overview.ppnCents)}</p>
          <p className="mt-2 rounded-md bg-accent/40 p-2 text-xs text-muted-foreground">{t("mgr.labourNote")}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">{t("mgr.topItems")}</th>
                <th className="px-3 py-2 text-right">{t("mgr.qty")}</th>
                <th className="px-3 py-2 text-right">{t("mgr.revenue")}</th>
              </tr>
            </thead>
            <tbody>
              {overview.topItems.length === 0 && (
                <tr><td colSpan={3} className="px-3 py-4 text-muted-foreground">{t("mgr.noSales")}</td></tr>
              )}
              {overview.topItems.map((item) => (
                <tr key={item.name} className="border-b border-border/60 last:border-0">
                  <td className="px-3 py-2">{item.name}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(item.revenueCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-base font-semibold">{t("mgr.lowStock")}</h2>
          {overview.lowStock.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t("mgr.noLowStock")}</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {overview.lowStock.map((item) => (
                <li key={item.id} className="flex items-center justify-between border-b border-border/60 py-1 last:border-0">
                  <span>{item.sku} — {item.name}</span>
                  <span className="flex items-center gap-2 tabular-nums text-muted-foreground">
                    {item.quantityOnHand} / {item.parLevel} {item.unit}
                    <Badge className="bg-amber-100 text-amber-800">{t("mgr.belowPar")}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-4 font-heading text-sm font-semibold">{t("mgr.recentCloses")}</h3>
          {recentCloses.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">{t("mgr.noCloses")}</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1 text-sm">
              {recentCloses.map((close) => (
                <li key={close.id} className="flex justify-between border-b border-border/60 py-1 last:border-0">
                  <span>{close.businessDate}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {money(close.salesCents)} · {t("close.variance")} {money(close.varianceCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
