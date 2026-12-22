"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { inviteTeammateAction } from "./actions";
import { ROLE_OPTIONS } from "./role-options";

export function InviteTeammateForm() {
  const [state, formAction, pending] = useActionState(inviteTeammateAction, undefined);

  return (
    <div className="flex flex-col gap-2">
      <form action={formAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="invite-email">Invite a teammate</Label>
          <Input id="invite-email" name="email" type="email" placeholder="teammate@company.com" required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="invite-role">Role</Label>
          <Select id="invite-role" name="role" defaultValue="Bookkeeper" className="sm:w-44">
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.value}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send invite"}
        </Button>
      </form>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p role="status" className="text-sm text-muted-foreground">{state.success}</p>}
      <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        {ROLE_OPTIONS.map((r) => (
          <li key={r.value}>
            <span className="font-medium text-foreground">{r.value}:</span> {r.description}
          </li>
        ))}
      </ul>
    </div>
  );
}
