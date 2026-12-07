"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { useLanguage } from "@nalara/i18n";
import {
  createOutletAction,
  updateOutletDetailsAction,
  regenerateOutletKioskLinkAction,
  type PosFormState,
} from "./pos-actions";

/**
 * Store setup / outlet management, POS side (Phase 29). Outlets
 * (packages/db warehouses rows) have always been manageable from
 * apps/erp's Inventory settings — that stays the primary path for
 * clients who run both apps or manage many outlets centrally. This
 * panel is the same CRUD surface reimplemented inside apps/pos itself
 * (Server Actions can't cross the app boundary, see pos-actions.ts),
 * so a POS-only client can create their first outlet, add an address
 * and phone number, and generate a self-order kiosk link, without ever
 * having to open the ERP app. Deliberately mirrors
 * inventory-view.tsx's WarehousesPanel/WarehouseDetailsRow shape.
 */

export type OutletRow = {
  id: number;
  name: string;
  address: string | null;
  phone: string | null;
  kioskLink: string | null;
};

function AddOutletForm() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(createOutletAction, undefined);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="outletName">{t("pos.outlet.nameLabel")}</Label>
        <Input id="outletName" name="name" placeholder={t("pos.outlet.namePlaceholder")} required className="w-56" />
      </div>
      <Button type="submit" size="sm" disabled={pending} className="transition-transform active:scale-[0.98]">
        {pending ? "…" : t("pos.outlet.addOutlet")}
      </Button>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

function OutletDetailsRow({ outlet }: { outlet: OutletRow }) {
  const { t } = useLanguage();
  const [detailsState, detailsAction, detailsPending] = useActionState<PosFormState, FormData>(updateOutletDetailsAction, undefined);
  const [kioskState, kioskAction, kioskPending] = useActionState<PosFormState, FormData>(regenerateOutletKioskLinkAction, undefined);

  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="cursor-pointer text-sm font-medium transition-opacity hover:opacity-70">{outlet.name}</summary>
      <div className="mt-3 flex flex-col gap-3">
        <form action={detailsAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input type="hidden" name="warehouseId" value={outlet.id} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`address-${outlet.id}`}>{t("pos.outlet.address")}</Label>
            <Input id={`address-${outlet.id}`} name="address" defaultValue={outlet.address ?? ""} placeholder={t("pos.outlet.addressPlaceholder")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`phone-${outlet.id}`}>{t("pos.outlet.phone")}</Label>
            <Input id={`phone-${outlet.id}`} name="phone" defaultValue={outlet.phone ?? ""} placeholder={t("pos.outlet.phonePlaceholder")} />
          </div>
          <div>
            <Button type="submit" size="sm" variant="outline" disabled={detailsPending}>
              {detailsPending ? "…" : t("pos.outlet.save")}
            </Button>
          </div>
        </form>
        {detailsState?.error && <p className="text-sm text-destructive">{detailsState.error}</p>}
        {detailsState?.success && <p className="text-sm text-emerald-600">{detailsState.success}</p>}

        <div className="flex flex-col gap-1.5 border-t border-border/60 pt-3">
          <Label>{t("pos.outlet.kioskLink")}</Label>
          {outlet.kioskLink ? (
            <p className="break-all rounded-md bg-muted px-2 py-1.5 text-xs">{outlet.kioskLink}</p>
          ) : (
            <p className="text-xs text-muted-foreground">{t("pos.outlet.noKioskLink")}</p>
          )}
          <form action={kioskAction} className="flex items-center gap-2">
            <input type="hidden" name="warehouseId" value={outlet.id} />
            <Button type="submit" size="sm" variant="outline" disabled={kioskPending} className="w-fit">
              {kioskPending ? "…" : outlet.kioskLink ? t("pos.outlet.regenerateLink") : t("pos.outlet.generateLink")}
            </Button>
          </form>
          {kioskState?.error && <p className="text-sm text-destructive">{kioskState.error}</p>}
        </div>
      </div>
    </details>
  );
}

export function StoreSetupPanel({ outlets }: { outlets: OutletRow[] }) {
  const { t } = useLanguage();

  return (
    <details className="rounded-lg border border-border p-4" open>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">{t("pos.outlet.panelTitle")}</summary>
      <div className="mt-4 flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t("pos.outlet.panelHint")}</p>
        <AddOutletForm />
        {outlets.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pos.outlet.noneYet")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {outlets.map((outlet) => (
              <OutletDetailsRow key={outlet.id} outlet={outlet} />
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
