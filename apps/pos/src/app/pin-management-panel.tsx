"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { setUserPinAction, type PinState } from "./pin/actions";

export type StaffPinRow = { id: string; name: string; role: string; hasPin: boolean };

function StaffPinRowForm({ user }: { user: StaffPinRow }) {
  const [state, formAction, pending] = useActionState<PinState, FormData>(setUserPinAction, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2 border-b border-border/60 py-2 text-sm last:border-0">
      <input type="hidden" name="userId" value={user.id} />
      <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
      <span className="text-xs text-muted-foreground">{user.role}</span>
      <span className={`text-xs ${user.hasPin ? "text-emerald-600" : "text-muted-foreground"}`}>{user.hasPin ? "PIN set" : "no PIN"}</span>
      <Input name="pin" placeholder="4-digit PIN" inputMode="numeric" maxLength={4} className="h-8 w-28" />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "…" : "Save"}
      </Button>
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
      {state?.success && <span className="text-xs text-emerald-600">{state.success}</span>}
    </form>
  );
}

/** Owner/manager: set the 4-digit PIN used for staff quick login and approvals. */
export function PinManagementPanel({ staff }: { staff: StaffPinRow[] }) {
  return (
    <details className="rounded-lg border border-border p-4">
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">Staff PINs</summary>
      <div className="mt-3 flex flex-col">
        <p className="mb-2 text-sm text-muted-foreground">
          Set a 4-digit PIN for each person. Waiters/kitchen use it to sign in on the shared POS device; owner/manager
          PINs also approve voids and refunds.
        </p>
        {staff.map((user) => (
          <StaffPinRowForm key={user.id} user={user} />
        ))}
        {staff.length === 0 && <p className="text-sm text-muted-foreground">No staff accounts yet.</p>}
      </div>
    </details>
  );
}
