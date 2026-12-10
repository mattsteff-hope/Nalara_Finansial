"use client";

import { useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import {
  createPosCategoryAction,
  createPosMenuItemAction,
  toggleCategoryActiveAction,
  toggleMenuItemActiveAction,
  createPosTableAction,
  toggleTableActiveAction,
  type PosFormState,
} from "./pos-actions";
import type { PosTableRow } from "./floor-grid";
import { InventoryPurchasingPanel, type AccountOption } from "./inventory-purchasing-panel";

export type PosCategoryRow = { id: number; name: string; isActive: boolean; station: string; course: string };

export type PosMenuItemRow = {
  id: number;
  name: string;
  priceCents: number;
  categoryId: number | null;
  categoryName: string | null;
  isTaxable: boolean;
  isActive: boolean;
  itemSku: string | null;
  warehouseName: string | null;
};

export type RevenueAccountOption = { id: number; code: string; nameEn: string };
export type InventoryItemOption = { id: number; sku: string; name: string; isActive: boolean };
export type WarehouseOption = { id: number; name: string; isActive: boolean };

function CategoriesPanel({ categories }: { categories: PosCategoryRow[] }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(createPosCategoryAction, undefined);
  const [, toggleAction] = useActionState<PosFormState, FormData>(toggleCategoryActiveAction, undefined);

  return (
    <details className="rounded-lg border border-border p-4" open>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">{t("pos.menu.categoriesTitle")}</summary>
      <div className="mt-4 flex flex-col gap-3">
        <form action={formAction} className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="categoryName">{t("pos.menu.categoryNameLabel")}</Label>
            <Input id="categoryName" name="name" placeholder={t("pos.menu.categoryNamePlaceholder")} required className="w-56" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="categoryStation">{t("pos.menu.station")}</Label>
            <Select id="categoryStation" name="station" defaultValue="Kitchen" className="w-36">
              {["Kitchen", "Bar", "Grill", "Dessert", "Cold", "Other"].map((station) => (
                <option key={station} value={station}>{station}</option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="categoryCourse">{t("pos.menu.course")}</Label>
            <Select id="categoryCourse" name="course" defaultValue="Main" className="w-36">
              {["Starter", "Main", "Dessert"].map((course) => (
                <option key={course} value={course}>{t(`pos.menu.course.${course.toLowerCase()}`)}</option>
              ))}
            </Select>
          </div>
          <Button type="submit" size="sm" disabled={pending} className="transition-transform active:scale-[0.98]">
            {pending ? "…" : t("pos.menu.add")}
          </Button>
        </form>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        {categories.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pos.menu.noCategories")}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <form key={c.id} action={toggleAction}>
                <input type="hidden" name="categoryId" value={c.id} />
                <button
                  type="submit"
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-150 active:scale-95 ${c.isActive ? "bg-muted hover:bg-muted/70" : "bg-destructive/10 text-destructive line-through hover:bg-destructive/15"}`}
                  title={c.isActive ? "Click to deactivate" : "Click to reactivate"}
                >
                  {c.name}
                  <span className="ml-1.5 opacity-60">{c.station} · {c.course}</span>
                </button>
              </form>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function MenuItemsPanel({
  items,
  categories,
  revenueAccounts,
  inventoryItems,
  warehouses,
  defaultRevenueAccountId,
}: {
  items: PosMenuItemRow[];
  categories: PosCategoryRow[];
  revenueAccounts: RevenueAccountOption[];
  inventoryItems: InventoryItemOption[];
  warehouses: WarehouseOption[];
  defaultRevenueAccountId: number | null;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(createPosMenuItemAction, undefined);
  const [, toggleAction] = useActionState<PosFormState, FormData>(toggleMenuItemActiveAction, undefined);
  const [tracked, setTracked] = useState(false);
  const activeCategories = categories.filter((c) => c.isActive);
  const activeInventoryItems = inventoryItems.filter((i) => i.isActive);
  const activeWarehouses = warehouses.filter((w) => w.isActive);

  return (
    <details className="rounded-lg border border-border p-4" open>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">{t("pos.menu.itemsTitle")}</summary>
      <div className="mt-4 flex flex-col gap-4">
        <form action={formAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="itemName">{t("pos.menu.itemName")}</Label>
            <Input id="itemName" name="name" placeholder={t("pos.menu.itemNamePlaceholder")} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="itemPrice">{t("pos.menu.itemPrice")}</Label>
            <Input id="itemPrice" name="price" inputMode="decimal" placeholder="35000" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="itemCategory">{t("pos.menu.itemCategory")}</Label>
            <Select id="itemCategory" name="categoryId" defaultValue="">
              <option value="">{t("pos.menu.noCategory")}</option>
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="itemRevenueAccount">{t("pos.menu.revenueAccount")}</Label>
            <Select id="itemRevenueAccount" name="revenueAccountId" required defaultValue={defaultRevenueAccountId ?? ""}>
              <option value="" disabled>
                {t("pos.menu.chooseAccount")}
              </option>
              {revenueAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} {a.nameEn}
                </option>
              ))}
            </Select>
          </div>
          <label className="mt-6 flex items-center gap-2 text-sm">
            <input type="checkbox" name="isTaxable" defaultChecked className="size-4" />
            {t("pos.menu.taxable")}
          </label>
          <label className="mt-6 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={tracked} onChange={(e) => setTracked(e.target.checked)} className="size-4" />
            {t("pos.menu.deductStock")}
          </label>
          {tracked && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="itemItemId">{t("pos.menu.inventoryItem")}</Label>
                <Select id="itemItemId" name="itemId" required defaultValue="">
                  <option value="" disabled>
                    {t("pos.menu.chooseItem")}
                  </option>
                  {activeInventoryItems.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.sku} — {i.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="itemWarehouseId">{t("pos.menu.warehouse")}</Label>
                <Select id="itemWarehouseId" name="warehouseId" required defaultValue="">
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
            </>
          )}
          <div className="sm:col-span-2 lg:col-span-3">
            <Button type="submit" size="sm" disabled={pending} className="transition-transform active:scale-[0.98]">
              {pending ? "…" : t("pos.menu.addMenuItem")}
            </Button>
          </div>
        </form>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pos.menu.noItems")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm transition-colors hover:border-border/80"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatCents(item.priceCents)}
                    {item.categoryName ? ` · ${item.categoryName}` : ""}
                    {item.itemSku ? ` · ${t("pos.menu.tracks")} ${item.itemSku} @ ${item.warehouseName}` : ""}
                    {!item.isTaxable ? ` · ${t("pos.menu.nonTaxable")}` : ""}
                  </span>
                </div>
                <form action={toggleAction}>
                  <input type="hidden" name="menuItemId" value={item.id} />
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

/** Manages this outlet's floor plan (Phase 26): add a table, deactivate one that's gone. Table status (Available/Occupied/…) is operational and lives on the Floor tab, not here. */
function TablesPanel({ tables, currentOutletId }: { tables: PosTableRow[]; currentOutletId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(createPosTableAction, undefined);
  const [, toggleAction] = useActionState<PosFormState, FormData>(toggleTableActiveAction, undefined);

  return (
    <details className="rounded-lg border border-border p-4" open>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">{t("pos.tables.title")}</summary>
      <div className="mt-4 flex flex-col gap-3">
        <form action={formAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input type="hidden" name="warehouseId" value={currentOutletId} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tableName">{t("pos.tables.name")}</Label>
            <Input id="tableName" name="name" placeholder={t("pos.tables.namePlaceholder")} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tableSection">{t("pos.tables.section")}</Label>
            <Input id="tableSection" name="section" placeholder={t("pos.tables.sectionPlaceholder")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tableSeats">{t("pos.tables.seats")}</Label>
            <Input id="tableSeats" name="seats" inputMode="numeric" placeholder="4" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tableShape">{t("pos.tables.shape")}</Label>
            <Select id="tableShape" name="shape" defaultValue="square">
              <option value="square">{t("pos.tables.shapeSquare")}</option>
              <option value="round">{t("pos.tables.shapeRound")}</option>
              <option value="rectangle">{t("pos.tables.shapeRectangle")}</option>
            </Select>
          </div>
          <div className="flex items-end">
            <Button type="submit" size="sm" disabled={pending} className="transition-transform active:scale-[0.98]">
              {pending ? "…" : t("pos.tables.add")}
            </Button>
          </div>
        </form>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        {tables.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pos.tables.none")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {tables.map((tbl) => (
              <div key={tbl.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm transition-colors hover:border-border/80">
                <div className="flex min-w-0 flex-col">
                  <span className="font-medium">{tbl.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {tbl.section ? `${tbl.section} · ` : ""}
                    {tbl.seats !== null ? `${t("pos.floor.seats", { count: tbl.seats })} · ` : ""}
                    {t(`pos.tables.shape${tbl.shape.charAt(0).toUpperCase()}${tbl.shape.slice(1)}` as "pos.tables.shapeSquare" | "pos.tables.shapeRound" | "pos.tables.shapeRectangle")}
                  </span>
                </div>
                <form action={toggleAction}>
                  <input type="hidden" name="tableId" value={tbl.id} />
                  <Button type="submit" size="sm" variant="outline" disabled={tbl.status === "Occupied" && tbl.isActive}>
                    {tbl.isActive ? t("pos.menu.deactivate") : t("pos.menu.reactivate")}
                  </Button>
                </form>
                {!tbl.isActive && <Badge className="bg-destructive/10 text-destructive">{t("pos.menu.inactive")}</Badge>}
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

export function MenuManager({
  categories,
  items,
  revenueAccounts,
  inventoryItems,
  warehouses,
  tables,
  currentOutletId,
  accounts,
  defaultRevenueAccountId,
  defaultInventoryAccountId,
  defaultCogsAccountId,
}: {
  categories: PosCategoryRow[];
  items: PosMenuItemRow[];
  revenueAccounts: RevenueAccountOption[];
  inventoryItems: InventoryItemOption[];
  warehouses: WarehouseOption[];
  tables: PosTableRow[];
  currentOutletId: number;
  accounts: AccountOption[];
  defaultRevenueAccountId: number | null;
  defaultInventoryAccountId: number | null;
  defaultCogsAccountId: number | null;
}) {
  return (
    <div className="flex flex-col gap-4">
      <CategoriesPanel categories={categories} />
      <MenuItemsPanel
        items={items}
        categories={categories}
        revenueAccounts={revenueAccounts}
        inventoryItems={inventoryItems}
        warehouses={warehouses}
        defaultRevenueAccountId={defaultRevenueAccountId}
      />
      <InventoryPurchasingPanel
        items={inventoryItems}
        warehouses={warehouses}
        accounts={accounts}
        defaultInventoryAccountId={defaultInventoryAccountId}
        defaultCogsAccountId={defaultCogsAccountId}
      />
      <TablesPanel tables={tables} currentOutletId={currentOutletId} />
    </div>
  );
}
