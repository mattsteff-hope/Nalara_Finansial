"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { addBudgetLineAction } from "./actions";

export function AddLineForm({ projectId }: { projectId: number }) {
  const [state, formAction, pending] = useActionState(addBudgetLineAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <input type="hidden" name="projectId" value={projectId} />
      <h3 className="font-heading font-semibold">Add a line item</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="item">Item</Label>
          <Input id="item" name="item" placeholder="Research & Fieldwork - Kupang" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="category">Category</Label>
          <Select id="category" name="category" defaultValue="Direct">
            <option value="Direct">Direct</option>
            <option value="Indirect">Indirect</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="budget">Budget</Label>
          <Input id="budget" name="budget" placeholder="15000000" required />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="notes">Notes (optional)</Label>
        <Input id="notes" name="notes" placeholder="Compliance / methodology notes" />
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Adding…" : "Add line"}
      </Button>
    </form>
  );
}
