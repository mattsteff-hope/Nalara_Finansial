"use client";

import { useActionState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import {
  createPosInventoryItemAction,
  toggleInventoryItemActiveAction,
  purchasePosInventoryStockAction,
  type PosFormState,
} from "./pos-actions";
import type { InventoryItemOption, WarehouseOption } from "./menu-manager";

export type AccountOption = { id: number; code: string; nameEn: string; accountType: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense" };

/**
 * Inventory & Purchasing, POS side (Phase 30) — a POS-only client
 * couldn't add an inventory item at all before this (createPosMenuItemAction
 * on the Items form above only lets you LINK a menu item to an
 * inventory item that already existed, created from ERP's Inventory
 * settings), and had no way to record a purchase either. This mirrors
 * apps/erp's ItemsPanel/StockAdjustmentForm (inventory-actions.ts),
 * scoped to purchasing (receiving stock) only — a write-off/correction
 * stays an ERP-only capability, see purchasePosInventoryStockAction's
 * header comment. Once an item exists here, it shows up in the Items
 * form's "deduct stock" inventory-item picker above, and a completed
 * sale already auto-journals both sides (settleOrderCore in
 * pos-actions.ts: Dr deposit/Cr revenue, then Dr COGS/Cr Inventory for
 * any tracked line) — nothing new needed there.
 */
function ItemsForm({
  items,
  assetAccounts,
  expenseAccounts,
  defaultInventoryAccountId,
  defaultCogsAccountId,
}: {
  items: InventoryItemOption[];
  assetAccounts: AccountOption[];
  expenseAccounts: AccountOption[];
  defaultInventoryAccountId: number | null;
  defaultCogsAccountId: number | null;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(createPosInventoryItemAction, undefined);
  const [, toggleAction] = useActionState<PosFormState, FormData>(toggleInventoryItemActiveAction, undefined);

  return (
    <details className="rounded-lg border border-border p-4" open>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">{t("pos.inventory.itemsTitle")}</summary>
      <div className="mt-4 flex flex-col gap-4">
        <form action={formAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invSku">{t("pos.inventory.sku")}</Label>
            <Input id="invSku" name="sku" placeholder={t("pos.inventory.skuPlaceholder")} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invName">{t("pos.inventory.itemName")}</Label>
            <Input id="invName" name="name" placeholder={t("pos.inventory.itemNamePlaceholder")} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invUnit">{t("pos.inventory.unit")}</Label>
            <Input id="invUnit" name="unit" defaultValue="pcs" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invInventoryAccount">{t("pos.inventory.inventoryAccount")}</Label>
            <Select id="invInventoryAccount" name="inventoryAccountId" required defaultValue={defaultInventoryAccountId ?? ""}>
              <option value="" disabled>
                {t("pos.inventory.chooseAccount")}
              </option>
              {assetAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} {a.nameEn}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invCogsAccount">{t("pos.inventory.cogsAccount")}</Label>
            <Select id="invCogsAccount" name="cogsAccountId" required defaultValue={defaultCogsAccountId ?? ""}>
              <option value="" disabled>
                {t("pos.inventory.chooseAccount")}
              </option>
              {expenseAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} {a.nameEn}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-end">
            <Button type="submit" size="sm" disabled={pending} className="transition-transform active:scale-[0.98]">
              {pending ? "…" : t("pos.inventory.addItem")}
            </Button>
          </div>
        </form>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pos.inventory.noItems")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm transition-colors hover:border-border/80">
                <span className="font-medium">
                  {item.sku} — {item.name}
                </span>
                <form action={toggleAction}>
                  <input type="hidden" name="itemId" value={item.id} />
                  <Button type="submit" size="sm" variant="outline">
                    {item.isActive ? t("pos.menu.deactivate") : t("pos.menu.reactivate")}
                  </Button>
                </form>
                {!item.isActive && <Badge className="bg-destructive/10 text-destructive">{t("pos.menu.inactive")}</Badge>}
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function PurchaseForm({ items, warehouses, accounts }: { items: InventoryItemOption[]; warehouses: WarehouseOption[]; accounts: AccountOption[] }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(purchasePosInventoryStockAction, undefined);
  const activeItems = items.filter((i) => i.isActive);
  const activeWarehouses = warehouses.filter((w) => w.isActive);

  if (activeItems.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("pos.inventory.needItemAndOutlet")}</p>;
  }

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("pos.inventory.purchaseTitle")}</h3>
      <p className="text-xs text-muted-foreground">{t("pos.inventory.purchaseHint")}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchItemId">{t("pos.menu.inventoryItem")}</Label>
          <Select id="purchItemId" name="itemId" required defaultValue="">
            <option value="" disabled>
              {t("pos.menu.chooseItem")}
            </option>
            {activeItems.map((i) => (
              <option key={i.id} value={i.id}>
                {i.sku} — {i.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchWarehouseId">{t("pos.menu.warehouse")}</Label>
          <Select id="purchWarehouseId" name="warehouseId" required defaultValue={activeWarehouses[0]?.id ?? ""}>
            <option value="" disabled>
              {t("pos.menu.chooseWarehouse")}
            </option>
            {activeWarehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchaseDate">{t("pos.inventory.date")}</Label>
          <Input id="purchaseDate" name="purchaseDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchQuantity">{t("pos.inventory.quantity")}</Label>
          <Input id="purchQuantity" name="quantity" inputMode="numeric" placeholder="0" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchUnitCost">{t("pos.inventory.unitCost")}</Label>
          <Input id="purchUnitCost" name="unitCost" inputMode="decimal" placeholder="0" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchOffsetAccount">{t("pos.inventory.paidFrom")}</Label>
          <Select id="purchOffsetAccount" name="offsetAccountId" required defaultValue="">
            <option value="" disabled>
              {t("pos.inventory.chooseAccount")}
            </option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} {a.nameEn}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="purchMemo">{t("pos.inventory.memo")}</Label>
        <Input id="purchMemo" name="memo" placeholder={t("pos.inventory.memoPlaceholder")} />
      </div>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}

      <Button type="submit" disabled={pending} className="w-fit transition-transform active:scale-[0.98]">
        {pending ? "…" : t("pos.inventory.postPurchase")}
      </Button>
    </form>
  );
}

export function InventoryPurchasingPanel({
  items,
  warehouses,
  accounts,
  defaultInventoryAccountId,
  defaultCogsAccountId,
}: {
  items: InventoryItemOption[];
  warehouses: WarehouseOption[];
  accounts: AccountOption[];
  defaultInventoryAccountId: number | null;
  defaultCogsAccountId: number | null;
}) {
  const { t } = useLanguage();
  const assetAccounts = accounts.filter((a) => a.accountType === "Asset");
  const expenseAccounts = accounts.filter((a) => a.accountType === "Expense");

  return (
    <details className="rounded-lg border border-border p-4" open>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">{t("pos.inventory.panelTitle")}</summary>
      <div className="mt-4 flex flex-col gap-4">
        <ItemsForm items={items} assetAccounts={assetAccounts} expenseAccounts={expenseAccounts} defaultInventoryAccountId={defaultInventoryAccountId} defaultCogsAccountId={defaultCogsAccountId} />
        <PurchaseForm items={items} warehouses={warehouses} accounts={accounts} />
      </div>
    </details>
  );
}
