"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { logCompanyBudgetSpendAction, type AccountingFormState } from "../accounting/actions";

export type SpendableLine = {
  id: number;
  code: string;
  nameEn: string;
  nameId: string;
};

export function LogSpendForm({
  lines,
  paidFromAccounts,
}: {
  lines: SpendableLine[];
  paidFromAccounts: SpendableLine[];
}) {
  const { t, lang } = useLanguage();
  const [state, formAction, pending] = useActionState<AccountingFormState, FormData>(
    logCompanyBudgetSpendAction,
    undefined,
  );
  const [includePpn, setIncludePpn] = useState(false);

  // Same React-19-form-reset race as the Journal Entry form (see
  // src/app/dashboard/accounting/journal-entry-form.tsx) — reconcile our
  // one bit of controlled state back to what the browser's automatic
  // reset-after-success just did, rather than leaving it desynced.
  const lastHandledState = useRef<AccountingFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      setIncludePpn(false);
    }
  }, [state]);

  if (lines.length === 0) {
    return null;
  }

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("coa.logSpend")}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="companyBudgetLineId">{t("coa.account")}</Label>
          <Select id="companyBudgetLineId" name="companyBudgetLineId" required>
            {lines.map((line) => (
              <option key={line.id} value={line.id}>
                {line.code} — {accountDisplayName(line, lang)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="amount">{t("je.amount")}</Label>
          <Input id="amount" name="amount" placeholder="450000" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="date">{t("je.date")}</Label>
          <Input id="date" name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="paidFromAccountId">{t("pos.inventory.paidFrom")}</Label>
        {paidFromAccounts.length === 0 ? (
          <p className="text-sm text-destructive">{t("budgetOps.error.noAssetAccount")}</p>
        ) : (
          <Select id="paidFromAccountId" name="paidFromAccountId" required>
            {paidFromAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.code} — {accountDisplayName(account, lang)}
              </option>
            ))}
          </Select>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="note">{t("budgetOps.noteOptional")}</Label>
        <Input id="note" name="note" placeholder={t("budgetOps.notePlaceholder")} />
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-border/60 bg-muted/20 p-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            id="includePpn"
            name="includePpn"
            checked={includePpn}
            onChange={(e) => setIncludePpn(e.target.checked)}
          />
          {t("budgetOps.ppn.include")}
        </label>
        {includePpn && (
          <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
            <Label htmlFor="ppnRatePercent">{t("budgetOps.ppn.rateLabel")}</Label>
            <Input id="ppnRatePercent" name="ppnRatePercent" placeholder="11" defaultValue="11" />
            <p className="text-xs text-muted-foreground">{t("budgetOps.ppn.rateHint")}</p>
          </div>
        )}
      </div>

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
      <Button type="submit" disabled={pending || paidFromAccounts.length === 0} className="w-fit">
        {pending ? "…" : t("coa.logSpend")}
      </Button>
    </form>
  );
}
