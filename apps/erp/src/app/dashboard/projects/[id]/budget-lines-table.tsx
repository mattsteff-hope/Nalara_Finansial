"use client";

import { useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Select } from "@nalara/ui/components/ui/select";
import { formatCents } from "@nalara/accounting-core";
import { LINE_STATUS_STYLES } from "@/lib/colors";
import { removeBudgetLineAction, updateBudgetLineAction, type BudgetLineFormState } from "./actions";

export type BudgetLineRowData = {
  id: number;
  item: string;
  category: "Direct" | "Indirect" | "Contingency";
  budgetCents: number;
  actualCents: number;
  notes: string | null;
  status: string;
  isAutoContingency: boolean;
};

export function BudgetLinesTable({
  projectId,
  lines,
  currency,
}: {
  projectId: number;
  lines: BudgetLineRowData[];
  currency: string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
            <th className="px-3 py-2">Item</th>
            <th className="px-3 py-2">Category</th>
            <th className="px-3 py-2">Budget</th>
            <th className="px-3 py-2">Actual</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <BudgetLineRow key={line.id} projectId={projectId} line={line} currency={currency} />
          ))}
          {lines.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-6 text-center text-sm text-muted-foreground">
                No line items yet, add one below.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function BudgetLineRow({
  projectId,
  line,
  currency,
}: {
  projectId: number;
  line: BudgetLineRowData;
  currency: string;
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateFormAction, updatePending] = useActionState<BudgetLineFormState, FormData>(
    updateBudgetLineAction,
    undefined,
  );
  const [, removeFormAction, removePending] = useActionState<BudgetLineFormState, FormData>(
    removeBudgetLineAction,
    undefined,
  );

  const statusStyle = LINE_STATUS_STYLES[line.status] ?? LINE_STATUS_STYLES.Pending;

  if (editing) {
    return (
      <tr className="border-b border-border last:border-none">
        <td colSpan={6} className="px-3 py-3">
          <form
            action={(formData) => {
              updateFormAction(formData);
              setEditing(false);
            }}
            className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-3"
          >
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="lineId" value={line.id} />
            <Input name="item" defaultValue={line.item} className="sm:flex-1" required />
            <Input name="budget" defaultValue={(line.budgetCents / 100).toString()} className="sm:w-32" required />
            <Select name="status" defaultValue={line.status} className="sm:w-32">
              <option value="Pending">Pending</option>
              <option value="Review">Review</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </Select>
            <Input name="notes" defaultValue={line.notes ?? ""} placeholder="Notes" className="sm:w-40" />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={updatePending}>
                Save
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
          {updateState?.error && <p className="mt-2 text-sm text-destructive">{updateState.error}</p>}
        </td>
      </tr>
    );
  }

  return (
    <tr className="border-b border-border last:border-none">
      <td className="px-3 py-2">
        {line.item}
        {line.isAutoContingency && <span className="ml-2 text-xs text-muted-foreground">(auto)</span>}
      </td>
      <td className="px-3 py-2">{line.category}</td>
      <td className="px-3 py-2">{formatCents(line.budgetCents, currency)}</td>
      <td className="px-3 py-2">{formatCents(line.actualCents, currency)}</td>
      <td className="px-3 py-2">
        <Badge style={{ backgroundColor: statusStyle.bg, color: statusStyle.fg }}>{line.status}</Badge>
      </td>
      <td className="px-3 py-2 text-right">
        {!line.isAutoContingency && (
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <form
              action={(formData) => {
                if (confirm(`Remove "${line.item}"? This cannot be undone.`)) {
                  removeFormAction(formData);
                }
              }}
            >
              <input type="hidden" name="projectId" value={projectId} />
              <input type="hidden" name="lineId" value={line.id} />
              <Button type="submit" size="sm" variant="ghost" disabled={removePending} className="text-destructive">
                Remove
              </Button>
            </form>
          </div>
        )}
      </td>
    </tr>
  );
}
