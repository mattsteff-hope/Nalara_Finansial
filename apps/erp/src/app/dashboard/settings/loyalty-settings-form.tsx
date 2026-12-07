"use client";

import { useActionState, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { updateLoyaltySettingsAction, type LoyaltySettingsActionState } from "./loyalty-actions";

/**
 * Client Admin editor for the loyalty program (Phase 27): a company-wide
 * on/off switch plus its own earn and redeem rates — reuses the ERP
 * customers table for identification (no separate POS-only customer
 * directory) and the existing checkout discount pipeline for redemption
 * (see apps/pos/src/lib/pos.ts and pos-actions.ts). Off by default:
 * there is no platform default rate, a company sets its own before it
 * can turn this on. Same top-level useActionState + &lt;form&gt; shape as
 * company-profile-form.tsx.
 */
export function LoyaltySettingsForm({
  defaultEnabled,
  defaultEarnRateCents,
  defaultRedeemValueCents,
}: {
  defaultEnabled: boolean;
  defaultEarnRateCents: number;
  defaultRedeemValueCents: number;
}) {
  const initialState: LoyaltySettingsActionState = undefined;
  const [state, formAction, pending] = useActionState(updateLoyaltySettingsAction, initialState);
  const [enabled, setEnabled] = useState(defaultEnabled);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          name="loyaltyEnabled"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="size-4"
        />
        Enable the loyalty program
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="loyalty-earn-rate">Customer earns 1 point per Rp spent</Label>
          <Input
            id="loyalty-earn-rate"
            name="earnRate"
            inputMode="decimal"
            placeholder="10000"
            defaultValue={defaultEarnRateCents > 0 ? String(defaultEarnRateCents / 100) : ""}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="loyalty-redeem-value">Each point is worth Rp off when redeemed</Label>
          <Input
            id="loyalty-redeem-value"
            name="redeemValue"
            inputMode="decimal"
            placeholder="100"
            defaultValue={defaultRedeemValueCents > 0 ? String(defaultRedeemValueCents / 100) : ""}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Customers are looked up by phone or name at checkout from your existing customer records, and redeemed
        points apply as a flat discount on the sale, no separate rewards catalog.
      </p>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save loyalty settings"}
        </Button>
        {state?.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}
        {state?.success && <p role="status" className="text-sm text-muted-foreground">{state.success}</p>}
      </div>
    </form>
  );
}
