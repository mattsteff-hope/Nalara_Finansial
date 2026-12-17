"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { FOREIGN_CURRENCIES } from "@/lib/exchange-rates";
import { setExchangeRateAction, type ExchangeRateFormState } from "./exchange-rates-actions";

export type ExchangeRateRow = {
  id: number;
  currency: string;
  rateDate: string;
  rateToIdrMicros: number;
  source: string;
};

function RateForm() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<ExchangeRateFormState, FormData>(setExchangeRateAction, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("acctOps.fx.setTitle")}</h3>
      <p className="text-xs text-muted-foreground">
        {t("acctOps.fx.hint")}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rateCurrency">{t("acctOps.common.currency")}</Label>
          <Select id="rateCurrency" name="currency" required defaultValue="">
            <option value="" disabled>
              {t("acctOps.common.choose")}
            </option>
            {FOREIGN_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rateDate">{t("je.date")}</Label>
          <Input id="rateDate" name="rateDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rate">{t("acctOps.fx.rateLabel")}</Label>
          <Input id="rate" name="rate" placeholder={t("acctOps.fx.ratePlaceholder")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="source">{t("acctOps.common.source")}</Label>
          <Input id="source" name="source" defaultValue="Bank Indonesia" />
        </div>
      </div>

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}

      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "…" : t("acctOps.fx.save")}
      </Button>
    </form>
  );
}

function RatesTable({ rates }: { rates: ExchangeRateRow[] }) {
  const { t } = useLanguage();
  if (rates.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("acctOps.fx.empty")}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
            <th className="py-1 pr-2">{t("acctOps.common.currency")}</th>
            <th className="py-1 pr-2">{t("je.date")}</th>
            <th className="py-1 pr-2 text-right">{t("acctOps.fx.rateCol")}</th>
            <th className="py-1">{t("acctOps.common.source")}</th>
          </tr>
        </thead>
        <tbody>
          {rates.map((r) => (
            <tr key={r.id} className="border-b border-border/40">
              <td className="py-1.5 pr-2 font-medium">{r.currency}</td>
              <td className="py-1.5 pr-2 text-muted-foreground">{r.rateDate}</td>
              <td className="py-1.5 pr-2 text-right">
                {(r.rateToIdrMicros / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 4 })}
              </td>
              <td className="py-1.5 text-muted-foreground">{r.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ExchangeRatesView({ rates }: { rates: ExchangeRateRow[] }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-6">
      <RateForm />
      <div className="rounded-lg border border-border p-4">
        <h3 className="mb-2 font-heading font-semibold">{t("acctOps.fx.historyTitle")}</h3>
        <RatesTable rates={rates} />
      </div>
    </div>
  );
}
