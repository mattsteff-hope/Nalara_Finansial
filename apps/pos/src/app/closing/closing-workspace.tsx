"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { closeDayAction, type ClosingFormState } from "../closing-actions";

type DaySummary = {
  businessDate: string;
  orderCount: number;
  salesCents: number;
  cashSalesCents: number;
  cardSalesCents: number;
  qrisSalesCents: number;
  otherSalesCents: number;
  discountCents: number;
  ppnCents: number;
  cogsCents: number;
  stockVarianceCents: number;
};

type ExistingClose = {
  id: number;
  businessDate: string;
  orderCount: number;
  salesCents: number;
  cashSalesCents: number;
  cardSalesCents: number;
  qrisSalesCents: number;
  otherSalesCents: number;
  discountCents: number;
  ppnCents: number;
  cogsCents: number;
  stockVarianceCents: number;
  openingFloatCents: number;
  expectedCashCents: number;
  countedCashCents: number;
  varianceCents: number;
  checkedBy: string | null;
  closedAt: string;
};

function money(cents: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(cents / 100);
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "accent" | "muted" }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 font-heading text-lg font-semibold tabular-nums ${tone === "accent" ? "text-brand" : ""}`}>{value}</p>
    </div>
  );
}

export function ClosingWorkspace({
  outlets,
  warehouseId,
  businessDate,
  today,
  summary,
  existingClose,
  recentCloses,
}: {
  outlets: { id: number; name: string }[];
  warehouseId: number;
  businessDate: string;
  today: string;
  summary: DaySummary;
  existingClose: ExistingClose | null;
  recentCloses: { id: number; businessDate: string; salesCents: number; varianceCents: number; closedAt: string }[];
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const [state, formAction, pending] = useActionState<ClosingFormState, FormData>(closeDayAction, undefined);
  const [openingFloat, setOpeningFloat] = useState("0");
  const [countedCash, setCountedCash] = useState("");

  const openingFloatCents = Math.round((Number(openingFloat) || 0) * 100);
  const countedCashCents = countedCash === "" ? null : Math.round(Number(countedCash) * 100);
  const expectedCashCents = openingFloatCents + summary.cashSalesCents;
  const varianceCents = countedCashCents === null ? null : countedCashCents - expectedCashCents;

  const display = existingClose ?? {
    ...summary,
    openingFloatCents: 0,
    expectedCashCents: 0,
    countedCashCents: 0,
    varianceCents: 0,
    checkedBy: null,
  };
  const grossProfitCents = display.salesCents - display.cogsCents;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold">{t("close.pageTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("close.pageSubtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex items-center gap-2" action="/closing" method="get">
            <input type="hidden" name="outlet" value={warehouseId} />
            <Input type="date" name="date" defaultValue={businessDate} max={today} className="w-40" aria-label={t("close.date")} />
            <Button type="submit" size="sm" variant="outline">{t("close.load")}</Button>
          </form>
          {outlets.length > 1 && (
            <Select
              aria-label="Outlet"
              value={String(warehouseId)}
              onChange={(event) => router.push(`/closing?outlet=${event.target.value}&date=${businessDate}`)}
              className="w-44"
            >
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>{outlet.name}</option>
              ))}
            </Select>
          )}
          <Link href="/" className="text-sm font-medium text-brand underline-offset-4 hover:underline">
            {t("close.backToPos")}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label={t("close.sales")} value={money(display.salesCents)} tone="accent" />
        <Stat label={t("close.orders")} value={String(display.orderCount)} />
        <Stat label={t("close.cogs")} value={money(display.cogsCents)} />
        <Stat label={t("close.grossProfit")} value={money(grossProfitCents)} />
        <Stat label={t("close.ppn")} value={money(display.ppnCents)} />
        <Stat label={t("close.stockVariance")} value={money(display.stockVarianceCents)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-base font-semibold">{t("close.paymentMix")}</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {[
              { label: t("close.method.cash"), value: display.cashSalesCents },
              { label: t("close.method.card"), value: display.cardSalesCents },
              { label: t("close.method.qris"), value: display.qrisSalesCents },
              { label: t("close.method.other"), value: display.otherSalesCents },
            ].map((row) => (
              <li key={row.label} className="flex justify-between border-b border-border/60 py-1 last:border-0">
                <span>{row.label}</span>
                <span className="tabular-nums">{money(row.value)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">{t("close.discounts")}: {money(display.discountCents)}</p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-base font-semibold">{t("close.cashTitle")}</h2>
          {existingClose ? (
            <div className="mt-2 flex flex-col gap-1 text-sm">
              <p className="flex justify-between"><span>{t("close.openingFloat")}</span><span className="tabular-nums">{money(existingClose.openingFloatCents)}</span></p>
              <p className="flex justify-between"><span>{t("close.cashSales")}</span><span className="tabular-nums">{money(existingClose.cashSalesCents)}</span></p>
              <p className="flex justify-between"><span>{t("close.expected")}</span><span className="tabular-nums">{money(existingClose.expectedCashCents)}</span></p>
              <p className="flex justify-between"><span>{t("close.counted")}</span><span className="tabular-nums">{money(existingClose.countedCashCents)}</span></p>
              <p className="flex justify-between font-semibold">
                <span>{t("close.variance")}</span>
                <span className={`tabular-nums ${existingClose.varianceCents < 0 ? "text-destructive" : "text-emerald-600"}`}>{money(existingClose.varianceCents)}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {t("close.closedAt")}: {new Date(existingClose.closedAt).toLocaleString("id-ID")}
                {existingClose.checkedBy ? ` · ${t("close.checkedBy")}: ${existingClose.checkedBy}` : ""}
              </p>
              <Badge className="mt-2 w-fit bg-emerald-100 text-emerald-800">{t("close.closedBadge")}</Badge>
            </div>
          ) : (
            <form action={formAction} className="mt-3 flex flex-col gap-3">
              <input type="hidden" name="warehouseId" value={warehouseId} />
              <input type="hidden" name="businessDate" value={businessDate} />
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="openingFloat">{t("close.openingFloat")}</Label>
                  <Input id="openingFloat" name="openingFloat" type="number" min="0" step="0.01" value={openingFloat} onChange={(event) => setOpeningFloat(event.target.value)} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="countedCash">{t("close.counted")}</Label>
                  <Input id="countedCash" name="countedCash" type="number" min="0" step="0.01" required value={countedCash} onChange={(event) => setCountedCash(event.target.value)} />
                </div>
              </div>
              <div className="rounded-md bg-accent/40 p-3 text-sm">
                <p className="flex justify-between"><span>{t("close.cashSales")}</span><span className="tabular-nums">{money(summary.cashSalesCents)}</span></p>
                <p className="flex justify-between"><span>{t("close.expected")}</span><span className="tabular-nums">{money(expectedCashCents)}</span></p>
                <p className="flex justify-between font-semibold">
                  <span>{t("close.variance")}</span>
                  <span className={`tabular-nums ${varianceCents !== null && varianceCents < 0 ? "text-destructive" : ""}`}>{varianceCents === null ? "—" : money(varianceCents)}</span>
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="checkedBy">{t("close.checkedBy")}</Label>
                  <Input id="checkedBy" name="checkedBy" placeholder={t("close.checkedByPlaceholder")} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="closeMemo">{t("close.memo")}</Label>
                  <Input id="closeMemo" name="memo" placeholder={t("close.memoPlaceholder")} />
                </div>
              </div>
              {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
              {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}
              <div>
                <Button type="submit" disabled={pending}>{pending ? t("close.closing") : t("close.closeDay")}</Button>
              </div>
              <p className="text-xs text-muted-foreground">{t("close.overShortHint")}</p>
            </form>
          )}
        </div>
      </div>

      <div>
        <h2 className="mb-2 font-heading text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t("close.recent")}</h2>
        {recentCloses.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("close.noRecent")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {recentCloses.map((close) => (
              <li key={close.id} className="flex flex-wrap justify-between gap-2 border-b border-border/60 py-1.5 last:border-0">
                <span>{close.businessDate} · {t("close.sales")} {money(close.salesCents)}</span>
                <span className={close.varianceCents < 0 ? "text-destructive" : "text-emerald-600"}>
                  {t("close.variance")} {money(close.varianceCents)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
