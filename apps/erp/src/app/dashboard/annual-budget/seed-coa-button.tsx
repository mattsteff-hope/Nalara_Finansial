"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { COA_TEMPLATE_OPTIONS } from "@nalara/accounting-core";
import { seedChartOfAccountsAction, type CompanyBudgetLineFormState } from "./actions";

export function SeedCoaButton() {
  const { t, lang } = useLanguage();
  const [state, formAction, pending] = useActionState<CompanyBudgetLineFormState, FormData>(
    seedChartOfAccountsAction,
    undefined,
  );

  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <p className="text-sm text-muted-foreground">{t("coa.empty")}</p>
      <Select name="coaTemplate" defaultValue="umum" className="w-64">
        {COA_TEMPLATE_OPTIONS.map((opt) => (
          <option key={opt.key} value={opt.key}>
            {lang === "id" ? opt.labelId : opt.labelEn}
          </option>
        ))}
      </Select>
      <Button type="submit" disabled={pending}>
        {pending ? "…" : t("coa.seedButton")}
      </Button>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
