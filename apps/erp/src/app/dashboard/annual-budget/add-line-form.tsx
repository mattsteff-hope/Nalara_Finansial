"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { addCompanyBudgetLineAction, type CompanyBudgetLineFormState } from "./actions";

export type SelectableAccount = {
  id: number;
  code: string;
  nameEn: string;
  nameId: string;
  accountType: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
};

const ACCOUNT_TYPE_ORDER = ["Asset", "Liability", "Equity", "Revenue", "Expense"] as const;

export function AddLineForm({ fiscalYear, accounts }: { fiscalYear: string; accounts: SelectableAccount[] }) {
  const { t, lang } = useLanguage();
  const [state, formAction, pending] = useActionState<CompanyBudgetLineFormState, FormData>(
    addCompanyBudgetLineAction,
    undefined,
  );

  if (accounts.length === 0) {
    return null;
  }

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <input type="hidden" name="fiscalYear" value={fiscalYear} />
      <h3 className="font-heading font-semibold">{t("coa.addLine")}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="coaAccountId">{t("coa.selectAccount")}</Label>
          <Select id="coaAccountId" name="coaAccountId" required>
            {ACCOUNT_TYPE_ORDER.map((accountType) => {
              const inType = accounts.filter((a) => a.accountType === accountType);
              if (inType.length === 0) return null;
              return (
                <optgroup key={accountType} label={t(`accountType.${accountType}`)}>
                  {inType.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.code} — {accountDisplayName(account, lang)}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="budget">{t("coa.budget")}</Label>
          <Input id="budget" name="budget" placeholder="15000000" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="notes">{t("budgetOps.notes")}</Label>
          <Input id="notes" name="notes" placeholder={t("je.lineMemoPlaceholder")} />
        </div>
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "…" : t("coa.addLine")}
      </Button>
    </form>
  );
}
