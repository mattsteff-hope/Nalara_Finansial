"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { requestEmergencyBudgetAction } from "./actions";

export function EmergencyRequestForm({ defaultFiscalYear }: { defaultFiscalYear: string }) {
  const [state, formAction, pending] = useActionState(requestEmergencyBudgetAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">Request an Emergency Budget Addition</h3>
      <p className="text-xs text-muted-foreground">
        Adds a tracked, approval-gated adjustment on top of the locked baseline. It never overwrites the original budget.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fiscalYear">Fiscal year</Label>
          <Input id="fiscalYear" name="fiscalYear" defaultValue={defaultFiscalYear} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="amount">Amount</Label>
          <Input id="amount" name="amount" placeholder="150000000" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reason">Reason</Label>
          <Input id="reason" name="reason" placeholder="Flood response, Kupang district" required />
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
        {pending ? "Submitting…" : "Submit request"}
      </Button>
    </form>
  );
}
