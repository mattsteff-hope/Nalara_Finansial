"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { savePosSettingsAction, type PosFormState } from "./pos-actions";
import type { PosSettings } from "@/lib/pos-settings";

/** Outlet-level POS settings: tax, pax, shift style and the receipt profile. */
export function PosSettingsPanel({
  warehouseId,
  settings,
  canManage,
}: {
  warehouseId: number;
  settings: PosSettings;
  canManage: boolean;
}) {
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(savePosSettingsAction, undefined);

  return (
    <details className="rounded-lg border border-border p-4" open>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">POS settings</summary>
      <div className="mt-4 flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Tax applied at checkout, required guest count, shift style and the receipt profile. PB1 is the restaurant tax; PPN is VAT.
        </p>
        <form action={formAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input type="hidden" name="warehouseId" value={warehouseId} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="taxMode">Tax type</Label>
            <Select id="taxMode" name="taxMode" defaultValue={settings.taxMode} disabled={!canManage}>
              <option value="PB1">PB1 (restaurant tax)</option>
              <option value="PPN">PPN (VAT)</option>
              <option value="NONE">No tax</option>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="taxRatePercent">Tax rate (%)</Label>
            <Input id="taxRatePercent" name="taxRatePercent" defaultValue={String(settings.taxRateBps / 100)} inputMode="decimal" disabled={!canManage} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="shiftMode">Shift style</Label>
            <Select id="shiftMode" name="shiftMode" defaultValue={settings.shiftMode} disabled={!canManage}>
              <option value="daily">Daily close</option>
              <option value="per_shift">Per shift (morning / evening)</option>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="pricesIncludeTax" defaultChecked={settings.pricesIncludeTax} disabled={!canManage} className="size-4" />
            Menu prices already include tax
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="paxRequired" defaultChecked={settings.paxRequired} disabled={!canManage} className="size-4" />
            Guest count (pax) required
          </label>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="receiptMapsUrl">Maps link (printed as text)</Label>
            <Input id="receiptMapsUrl" name="receiptMapsUrl" defaultValue={settings.receiptMapsUrl ?? ""} disabled={!canManage} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="receiptHeader">Receipt header (optional)</Label>
            <Input id="receiptHeader" name="receiptHeader" defaultValue={settings.receiptHeader ?? ""} disabled={!canManage} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="receiptFooter">Receipt footer</Label>
            <Input id="receiptFooter" name="receiptFooter" defaultValue={settings.receiptFooter ?? ""} disabled={!canManage} />
          </div>
          {canManage && (
            <div className="flex items-end">
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? "Saving…" : "Save POS settings"}
              </Button>
            </div>
          )}
        </form>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}
        {!canManage && <p className="text-xs text-muted-foreground">Only an owner or manager can change these settings.</p>}
      </div>
    </details>
  );
}
