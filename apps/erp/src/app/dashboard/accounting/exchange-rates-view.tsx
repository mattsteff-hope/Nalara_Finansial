"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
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
  const [state, formAction, pending] = useActionState<ExchangeRateFormState, FormData>(setExchangeRateAction, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">Set exchange rate</h3>
      <p className="text-xs text-muted-foreground">
        Enter the daily Bank Indonesia rate (IDR per 1 unit of the foreign currency). Invoices and bills in that
        currency use the rate on or before the document date — the most recent one entered if that exact day is
        missing.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rateCurrency">Currency</Label>
          <Select id="rateCurrency" name="currency" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {FOREIGN_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rateDate">Date</Label>
          <Input id="rateDate" name="rateDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rate">Rate (IDR per unit)</Label>
          <Input id="rate" name="rate" placeholder="e.g. 15750.25" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="source">Source</Label>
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
        {pending ? "…" : "Save rate"}
      </Button>
    </form>
  );
}

function RatesTable({ rates }: { rates: ExchangeRateRow[] }) {
  if (rates.length === 0) {
    return <p className="text-sm text-muted-foreground">No exchange rates entered yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
            <th className="py-1 pr-2">Currency</th>
            <th className="py-1 pr-2">Date</th>
            <th className="py-1 pr-2 text-right">Rate (IDR)</th>
            <th className="py-1">Source</th>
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
  return (
    <div className="flex flex-col gap-6">
      <RateForm />
      <div className="rounded-lg border border-border p-4">
        <h3 className="mb-2 font-heading font-semibold">Rate history</h3>
        <RatesTable rates={rates} />
      </div>
    </div>
  );
}
