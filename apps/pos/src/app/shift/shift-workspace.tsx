"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { formatCents } from "@nalara/accounting-core";
import { ThemeToggle } from "../theme-toggle";
import { closeShiftAction, openShiftAction, type ShiftState } from "../shift-actions";

export type ShiftRow = {
  id: number;
  openedByName: string;
  openedAt: string;
  openingFloatCents: number;
  closedByName: string | null;
  closedAt: string | null;
  countedCashCents: number | null;
  expectedCashCents: number | null;
  varianceCents: number | null;
};

export type ShiftSummary = {
  orders: number;
  totalCents: number;
  cashCents: number;
  cardCents: number;
  qrisCents: number;
  otherCents: number;
};

export function ShiftWorkspace({
  warehouseId,
  outletName,
  openShift,
  summary,
  history,
}: {
  warehouseId: number;
  outletName: string;
  openShift: ShiftRow | null;
  summary: ShiftSummary;
  history: ShiftRow[];
}) {
  const [openState, openAction, openPending] = useActionState<ShiftState, FormData>(openShiftAction, undefined);
  const [closeState, closeAction, closePending] = useActionState<ShiftState, FormData>(closeShiftAction, undefined);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between print:hidden">
        <div>
          <h1 className="font-heading text-xl font-bold">Shift · {outletName}</h1>
          <p className="text-sm text-muted-foreground">Open the drawer, watch the X figures, close with a cash count.</p>
        </div>
        <div className="flex items-center gap-2"><ThemeToggle /><Button type="button" variant="outline" onClick={() => window.print()}>Print X/Z</Button></div>
      </div>

      {openShift ? (
        <div className="flex flex-col gap-4 rounded-xl border border-border p-4">
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><p className="text-xs text-muted-foreground">Opened by</p><p className="font-medium">{openShift.openedByName}</p></div>
            <div><p className="text-xs text-muted-foreground">Opened at</p><p className="font-medium">{new Date(openShift.openedAt).toLocaleString("id-ID")}</p></div>
            <div><p className="text-xs text-muted-foreground">Opening float</p><p className="font-medium">{formatCents(openShift.openingFloatCents)}</p></div>
            <div><p className="text-xs text-muted-foreground">Orders</p><p className="font-medium">{summary.orders}</p></div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><p className="text-xs text-muted-foreground">Sales</p><p className="font-medium">{formatCents(summary.totalCents)}</p></div>
            <div><p className="text-xs text-muted-foreground">Cash</p><p className="font-medium">{formatCents(summary.cashCents)}</p></div>
            <div><p className="text-xs text-muted-foreground">Card</p><p className="font-medium">{formatCents(summary.cardCents)}</p></div>
            <div><p className="text-xs text-muted-foreground">QRIS</p><p className="font-medium">{formatCents(summary.qrisCents)}</p></div>
          </div>
          <form action={closeAction} className="flex flex-wrap items-end gap-2 border-t border-border pt-3 print:hidden">
            <input type="hidden" name="shiftId" value={openShift.id} />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="countedCash">Counted cash in drawer (Rp)</Label>
              <Input id="countedCash" name="countedCash" inputMode="numeric" placeholder="0" required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="notes">Notes (optional)</Label>
              <Input id="notes" name="notes" />
            </div>
            <Button type="submit" disabled={closePending}>{closePending ? "Closing…" : "Close shift"}</Button>
            {closeState?.error && <p className="text-sm text-destructive">{closeState.error}</p>}
            {closeState?.success && <p className="text-sm text-emerald-600">{closeState.success}</p>}
          </form>
        </div>
      ) : (
        <form action={openAction} className="flex flex-wrap items-end gap-3 rounded-xl border border-border p-4 print:hidden">
          <input type="hidden" name="warehouseId" value={warehouseId} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="openingFloat">Opening float (Rp)</Label>
            <Input id="openingFloat" name="openingFloat" inputMode="numeric" placeholder="0" required />
          </div>
          <Button type="submit" disabled={openPending}>{openPending ? "Opening…" : "Open shift"}</Button>
          {openState?.error && <p className="text-sm text-destructive">{openState.error}</p>}
          {openState?.success && <p className="text-sm text-emerald-600">{openState.success}</p>}
        </form>
      )}

      <div className="rounded-xl border border-border p-4">
        <h2 className="font-heading font-semibold">Previous shifts</h2>
        <div className="mt-2 flex flex-col gap-1 text-sm">
          {history.length === 0 && <p className="text-muted-foreground">No closed shifts yet.</p>}
          {history.map((shift) => (
            <div key={shift.id} className="flex flex-wrap justify-between gap-2 border-b border-border/60 py-1 last:border-0">
              <span>{new Date(shift.openedAt).toLocaleString("id-ID")} · {shift.openedByName}</span>
              <span className="text-muted-foreground">
                Expected {shift.expectedCashCents !== null ? formatCents(shift.expectedCashCents) : "—"} · Counted{" "}
                {shift.countedCashCents !== null ? formatCents(shift.countedCashCents) : "—"} · Variance{" "}
                <span className={shift.varianceCents && shift.varianceCents !== 0 ? "text-destructive" : "text-emerald-600"}>
                  {shift.varianceCents !== null ? formatCents(shift.varianceCents) : "—"}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
