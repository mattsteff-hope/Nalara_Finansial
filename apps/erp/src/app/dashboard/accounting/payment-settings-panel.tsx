"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { savePaymentProviderConfigAction, type PaymentProviderConfigFormState } from "./payment-provider-actions";
import type { AccountOption } from "./journal-entry-form";
import { useCanApprove } from "./role-context";

export type PaymentProviderConfigRow = {
  provider: string;
  merchantName: string | null;
  depositAccountId: number | null;
  isActive: boolean;
};

/**
 * Payment provider settings (Phase 20 — QRIS). Only "mock" actually
 * works today; the other options are listed so switching to a real
 * gateway later is a config change, not a rebuild — see
 * src/lib/payment-provider.ts.
 */
export function PaymentSettingsPanel({ config, bankAccounts }: { config: PaymentProviderConfigRow; bankAccounts: AccountOption[] }) {
  const { lang } = useLanguage();
  const [state, formAction, pending] = useActionState<PaymentProviderConfigFormState, FormData>(savePaymentProviderConfigAction, undefined);
  const canApprove = useCanApprove();

  return (
    <details className="rounded-lg border border-border p-4">
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">Payment Provider (QRIS)</summary>
      <fieldset disabled={!canApprove} className="mt-4">
        <form action={formAction} className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            Provider-agnostic by design — only the sandbox &quot;Mock&quot; provider is wired up today. Choosing Xendit or Midtrans here doesn&apos;t
            connect anything yet; it&apos;s a placeholder for when a live gateway is added.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="provider">Provider</Label>
              <Select id="provider" name="provider" defaultValue={config.provider}>
                <option value="mock">Mock (sandbox — works now)</option>
                <option value="xendit">Xendit (not yet connected)</option>
                <option value="midtrans">Midtrans (not yet connected)</option>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="merchantName">Merchant name (optional)</Label>
              <Input id="merchantName" name="merchantName" defaultValue={config.merchantName ?? ""} placeholder="Shown on the QR payment screen" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="depositAccountId">Deposit account</Label>
              <Select id="depositAccountId" name="depositAccountId" defaultValue={config.depositAccountId ?? ""}>
                <option value="">Default (Bank Accounts, 1102)</option>
                {bankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {accountDisplayName(a, lang)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isActive" defaultChecked={config.isActive} />
            Accept QRIS payments on invoices
          </label>
          <Button type="submit" size="sm" disabled={pending} className="w-fit">
            {pending ? "…" : "Save payment settings"}
          </Button>
          {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
          {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
        </form>
      </fieldset>
    </details>
  );
}
