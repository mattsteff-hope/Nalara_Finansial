"use client";

import { useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage, type Lang } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { updateTaxSettingsAction, type TaxSettingsFormState } from "./tax-settings-actions";
import {
  calculatePphFinalUmkmAction,
  recordPphFinalUmkmPaymentAction,
  voidPphFinalUmkmAction,
  type PphFinalUmkmFormState,
} from "./pph-final-umkm-actions";
import type { AccountOption } from "./journal-entry-form";
import { useCanApprove } from "./role-context";
import { PaymentSettingsPanel, type PaymentProviderConfigRow } from "./payment-settings-panel";

export type TaxSettingsRow = {
  npwp: string | null;
  isPkp: boolean;
  pphFinalUmkmEnabled: boolean;
};

export type PphFinalUmkmPaymentRow = {
  id: number;
  paymentDate: string;
  amountCents: number;
  accountCode: string;
  accountName: string;
};

export type PphFinalUmkmRow = {
  id: number;
  periodMonth: string; // YYYY-MM-DD (1st of month)
  grossRevenueCents: number;
  taxRateBps: number;
  taxCents: number;
  status: string;
  payments: PphFinalUmkmPaymentRow[];
};

const STATUS_STYLE: Record<string, string> = {
  Unpaid: "bg-muted text-muted-foreground",
  Paid: "bg-status-positive-bg text-status-positive-fg",
  Voided: "bg-destructive/10 text-destructive",
};

function TaxSettingsPanel({ settings }: { settings: TaxSettingsRow }) {
  const [state, formAction, pending] = useActionState<TaxSettingsFormState, FormData>(updateTaxSettingsAction, undefined);
  const canApprove = useCanApprove();
  return (
    <details className="rounded-lg border border-border p-4" open={!settings.npwp}>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">Tax Settings</summary>
      <fieldset disabled={!canApprove} className="mt-4 flex flex-col gap-3">
        <form action={formAction} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="companyNpwp">Company NPWP</Label>
              <Input id="companyNpwp" name="npwp" defaultValue={settings.npwp ?? ""} placeholder="99.999.999.9-999.999" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isPkp" defaultChecked={settings.isPkp} />
            PKP (Pengusaha Kena Pajak — VAT-registered)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="pphFinalUmkmEnabled" defaultChecked={settings.pphFinalUmkmEnabled} />
            Elect PPh Final UMKM (0.5% of gross monthly turnover, PP 23/2018)
          </label>
          <Button type="submit" size="sm" disabled={pending} className="w-fit">
            {pending ? "…" : "Save tax settings"}
          </Button>
          {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
          {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
        </form>
      </fieldset>
    </details>
  );
}

function CalculatePphFinalForm({ enabled }: { enabled: boolean }) {
  const [state, formAction, pending] = useActionState<PphFinalUmkmFormState, FormData>(calculatePphFinalUmkmAction, undefined);
  if (!useCanApprove()) return null;
  if (!enabled) {
    return <p className="text-sm text-muted-foreground">Turn on &quot;Elect PPh Final UMKM&quot; in Tax Settings above to calculate this report.</p>;
  }
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="periodMonth">Month</Label>
        <Input id="periodMonth" name="periodMonth" type="month" defaultValue={new Date().toISOString().slice(0, 7)} required className="w-40" />
      </div>
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "…" : "Calculate & post"}
      </Button>
      {state?.error && <p className="w-full text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-sm text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function PaymentForm({ recordId, remainingCents, paidFromAccounts, lang }: { recordId: number; remainingCents: number; paidFromAccounts: AccountOption[]; lang: Lang }) {
  const [state, formAction, pending] = useActionState<PphFinalUmkmFormState, FormData>(recordPphFinalUmkmPaymentAction, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <input type="hidden" name="recordId" value={recordId} />
      <div className="flex flex-col gap-1">
        <Label htmlFor={`pfu-pay-date-${recordId}`} className="text-xs">
          Date
        </Label>
        <Input id={`pfu-pay-date-${recordId}`} name="paymentDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`pfu-pay-amount-${recordId}`} className="text-xs">
          Amount (up to {formatCents(remainingCents)})
        </Label>
        <Input id={`pfu-pay-amount-${recordId}`} name="amount" placeholder="0" required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`pfu-pay-account-${recordId}`} className="text-xs">
          Paid from
        </Label>
        <Select id={`pfu-pay-account-${recordId}`} name="paidFromAccountId" required className="h-8 w-48">
          {paidFromAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.code} — {accountDisplayName(a, lang)}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : "Record payment"}
      </Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function VoidButton({ recordId }: { recordId: number }) {
  const [state, formAction, pending] = useActionState<PphFinalUmkmFormState, FormData>(voidPphFinalUmkmAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="recordId" value={recordId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : "Void"}
      </Button>
      {state?.error && <p className="max-w-[220px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function RecordCard({ record, paidFromAccounts }: { record: PphFinalUmkmRow; paidFromAccounts: AccountOption[] }) {
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const paidCents = record.payments.reduce((sum, p) => sum + p.amountCents, 0);
  const remainingCents = record.taxCents - paidCents;
  const canApprove = useCanApprove();
  const canPay = canApprove && record.status !== "Voided" && record.status !== "Paid";
  const canVoid = canApprove && record.status !== "Voided" && record.payments.length === 0;
  const label = record.periodMonth.slice(0, 7);

  return (
    <div className={`rounded-lg border p-3 ${record.status === "Voided" ? "border-border/60 bg-muted/20 opacity-70" : "border-border"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen((o) => !o);
            }
          }}
          className="cursor-pointer rounded text-left transition-opacity hover:opacity-70 active:opacity-50"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{label}</span>
            <Badge className={STATUS_STYLE[record.status] ?? ""}>{record.status}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Gross revenue {formatCents(record.grossRevenueCents)} · Tax ({(record.taxRateBps / 100).toFixed(2)}%) {formatCents(record.taxCents)}
            {paidCents > 0 && record.status !== "Voided" && ` · ${formatCents(remainingCents)} remaining`}
          </p>
        </div>
        {canVoid && <VoidButton recordId={record.id} />}
      </div>

      {open && (
        <div className="mt-2 flex flex-col gap-3">
          {record.payments.length > 0 && (
            <div className="rounded-md border border-border/60 p-2">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Payments made</p>
              {record.payments.map((p) => (
                <p key={p.id} className="text-xs text-muted-foreground">
                  {p.paymentDate} · {formatCents(p.amountCents)} from {p.accountCode} {p.accountName}
                </p>
              ))}
            </div>
          )}
          {canPay && paidFromAccounts.length > 0 && (
            <PaymentForm recordId={record.id} remainingCents={remainingCents} paidFromAccounts={paidFromAccounts} lang={lang} />
          )}
        </div>
      )}
    </div>
  );
}

export function TaxView({
  settings,
  pphFinalUmkmRecords,
  paidFromAccounts,
  paymentProviderConfig,
}: {
  settings: TaxSettingsRow;
  pphFinalUmkmRecords: PphFinalUmkmRow[];
  paidFromAccounts: AccountOption[];
  paymentProviderConfig: PaymentProviderConfigRow;
}) {
  return (
    <div className="flex flex-col gap-6">
      <TaxSettingsPanel settings={settings} />
      <PaymentSettingsPanel config={paymentProviderConfig} bankAccounts={paidFromAccounts} />

      <div className="flex flex-col gap-3">
        <h3 className="font-heading font-semibold">PPh Final UMKM (0.5% monthly)</h3>
        <CalculatePphFinalForm enabled={settings.pphFinalUmkmEnabled} />
        {pphFinalUmkmRecords.length === 0 ? (
          <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
            No periods calculated yet.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {pphFinalUmkmRecords.map((r) => (
              <RecordCard key={r.id} record={r} paidFromAccounts={paidFromAccounts} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
