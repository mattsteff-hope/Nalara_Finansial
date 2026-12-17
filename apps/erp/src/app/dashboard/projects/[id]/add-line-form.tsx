"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { addBudgetLineAction } from "./actions";

export function AddLineForm({ projectId }: { projectId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(addBudgetLineAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <input type="hidden" name="projectId" value={projectId} />
      <h3 className="font-heading font-semibold">{t("projectAdmin.lines.addTitle")}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="item">{t("projectAdmin.lines.item")}</Label>
          <Input
            id="item"
            name="item"
            placeholder={t("projectAdmin.lines.itemPlaceholder")}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="category">{t("coa.category")}</Label>
          <Select id="category" name="category" defaultValue="Direct">
            <option value="Direct">{t("projectAdmin.category.Direct")}</option>
            <option value="Indirect">{t("projectAdmin.category.Indirect")}</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="budget">{t("coa.budget")}</Label>
          <Input id="budget" name="budget" placeholder="15000000" required />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="notes">{t("projectAdmin.lines.notesLabel")}</Label>
        <Input id="notes" name="notes" placeholder={t("projectAdmin.lines.notesPlaceholder")} />
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? t("projectAdmin.lines.adding") : t("projectAdmin.lines.add")}
      </Button>
    </form>
  );
}
