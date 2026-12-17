"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { logSpendAction } from "./actions";

export function LogSpendForm({
  projectId,
  lines,
}: {
  projectId: number;
  lines: { id: number; item: string }[];
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(logSpendAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <input type="hidden" name="projectId" value={projectId} />
      <h3 className="font-heading font-semibold">{t("coa.logSpend")}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="budgetLineId">{t("projectAdmin.spend.lineItem")}</Label>
          <Select id="budgetLineId" name="budgetLineId" required>
            {lines.map((line) => (
              <option key={line.id} value={line.id}>
                {line.item}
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
        <Label htmlFor="note">{t("projectAdmin.spend.noteLabel")}</Label>
        <Input id="note" name="note" placeholder={t("projectAdmin.spend.notePlaceholder")} />
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? t("projectAdmin.spend.logging") : t("coa.logSpend")}
      </Button>
    </form>
  );
}
