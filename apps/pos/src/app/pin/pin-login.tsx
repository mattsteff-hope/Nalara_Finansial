"use client";

import { useActionState, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { pinLoginAction, type PinState } from "./actions";

type StaffUser = { id: string; name: string; role: string };

export function PinLogin({ users }: { users: StaffUser[] }) {
  const [selected, setSelected] = useState<StaffUser | null>(null);
  const [pin, setPin] = useState("");
  const [state, formAction, pending] = useActionState<PinState, FormData>(pinLoginAction, undefined);

  if (!selected) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">Choose your name, then enter your 4-digit PIN.</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {users.map((user) => (
            <button
              key={user.id}
              type="button"
              onClick={() => setSelected(user)}
              className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 text-left text-sm hover:bg-muted/40"
            >
              <span className="font-medium">{user.name}</span>
              <span className="text-xs text-muted-foreground">{user.role}</span>
            </button>
          ))}
          {users.length === 0 && <p className="text-sm text-muted-foreground">No staff PINs have been set yet.</p>}
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex max-w-xs flex-col items-center gap-3">
      <input type="hidden" name="userId" value={selected.id} />
      <input type="hidden" name="pin" value={pin} />
      <button type="button" onClick={() => { setSelected(null); setPin(""); }} className="self-start text-xs text-brand underline-offset-4 hover:underline">
        ← {selected.name}
      </button>
      <div className="flex h-12 w-48 items-center justify-center rounded-lg border border-border bg-muted/30 font-mono text-2xl tracking-[0.5em]">
        {pin.replace(/./g, "•") || "—"}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "←"].map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              if (key === "clear") setPin("");
              else if (key === "←") setPin((current) => current.slice(0, -1));
              else if (pin.length < 4) setPin((current) => current + key);
            }}
            className="h-12 w-12 rounded-lg border border-border bg-card text-lg font-medium hover:bg-muted/40"
          >
            {key === "clear" ? "C" : key}
          </button>
        ))}
      </div>
      <Button type="submit" disabled={pending || pin.length !== 4} className="w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
