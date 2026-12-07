"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { setAnnualBudgetAction } from "./actions";

export function AnnualBudgetForm({ defaultFiscalYear }: { defaultFiscalYear: string }) {
  const [state, formAction, pending] = useActionState(setAnnualBudgetAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">Set original annual budget</h3>
      <p className="text-xs text-muted-foreground">
        Built once per fiscal year, per the spec (typically every October for the next year). Client Admin only.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fiscalYear">Fiscal year</Label>
          <Input id="fiscalYear" name="fiscalYear" defaultValue={defaultFiscalYear} required />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="totalBudget">Original total budget</Label>
          <Input id="totalBudget" name="totalBudget" placeholder="5000000000" required />
        </div>
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p role="status" className="text-sm text-muted-foreground">
          {state.success}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Saving…" : "Save budget"}
      </Button>
    </form>
  );
}
