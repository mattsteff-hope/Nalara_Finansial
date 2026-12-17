"use client";

import { useActionState, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import {
  adjustStockAction,
  createItemAction,
  createWarehouseAction,
  toggleItemActiveAction,
  updateWarehouseDetailsAction,
  regenerateKioskLinkAction,
  type InventoryFormState,
} from "./inventory-actions";
import type { AccountOption } from "./journal-entry-form";

export type WarehouseRow = { id: number; name: string; isActive: boolean; address: string | null; phone: string | null; kioskToken: string | null };

// The POS app deploys separately from this one (Phase 25, the ERP/POS
// app split), so its public URL isn't this app's own NEXT_PUBLIC_APP_URL
// — set NEXT_PUBLIC_POS_APP_URL in this app's env (locally and in
// production) to the POS app's real deployed URL once you're ready to
// print kiosk QR codes, it falls back to a local-dev guess otherwise.
const POS_APP_URL = process.env.NEXT_PUBLIC_POS_APP_URL ?? "http://localhost:3001";

export type ItemRow = {
  id: number;
  sku: string;
  name: string;
  unit: string;
  isActive: boolean;
  inventoryAccountCode: string;
  inventoryAccountName: string;
  cogsAccountCode: string;
  cogsAccountName: string;
};

export type StockRow = {
  itemId: number;
  itemSku: string;
  itemName: string;
  unit: string;
  warehouseId: number;
  warehouseName: string;
  quantityOnHand: number;
  averageCostCents: number;
};

export type MovementRow = {
  id: number;
  createdAt: string;
  itemSku: string;
  warehouseName: string;
  movementType: string;
  quantity: number;
  unitCostCents: number;
  totalCostCents: number;
  referenceType: string | null;
  memo: string | null;
};

/**
 * A warehouse's Phase 26 "outlet" details — address/phone (shown on
 * invoices/bills once threaded through, but here just kept for the
 * outlet itself) and the self-order kiosk link. Collapsed by default,
 * a plain inventory-only warehouse never needs to open this.
 */
function WarehouseDetailsRow({ warehouse }: { warehouse: WarehouseRow }) {
  const [detailsState, detailsAction, detailsPending] = useActionState<InventoryFormState, FormData>(updateWarehouseDetailsAction, undefined);
  const [kioskState, kioskAction, kioskPending] = useActionState<InventoryFormState, FormData>(regenerateKioskLinkAction, undefined);
  const kioskUrl = warehouse.kioskToken ? `${POS_APP_URL}/kiosk/${warehouse.kioskToken}` : null;

  return (
    <details className="rounded-md border border-border/60 p-3">
      <summary className="cursor-pointer text-sm font-medium transition-opacity hover:opacity-70">{warehouse.name}</summary>
      <div className="mt-3 flex flex-col gap-4">
        <form action={detailsAction} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <input type="hidden" name="warehouseId" value={warehouse.id} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`address-${warehouse.id}`}>Address</Label>
            <Input id={`address-${warehouse.id}`} name="address" defaultValue={warehouse.address ?? ""} placeholder="Street, city" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`phone-${warehouse.id}`}>Phone</Label>
            <Input id={`phone-${warehouse.id}`} name="phone" defaultValue={warehouse.phone ?? ""} placeholder="e.g. 021-555-0100" />
          </div>
          <Button type="submit" size="sm" variant="outline" disabled={detailsPending} className="w-fit">
            {detailsPending ? "…" : "Save"}
          </Button>
        </form>
        {detailsState?.error && <p className="text-sm text-destructive">{detailsState.error}</p>}
        {detailsState?.success && <p className="text-sm text-status-positive-fg">{detailsState.success}</p>}

        <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
          <Label>Self-order kiosk link</Label>
          {kioskUrl ? (
            <p className="break-all rounded-md bg-muted px-2 py-1 font-mono text-xs">{kioskUrl}</p>
          ) : (
            <p className="text-xs text-muted-foreground">No kiosk link yet — generate one to start taking self-order kiosk orders at this outlet.</p>
          )}
          <form action={kioskAction}>
            <input type="hidden" name="warehouseId" value={warehouse.id} />
            <Button type="submit" size="sm" variant="outline" disabled={kioskPending} className="w-fit">
              {kioskPending ? "…" : kioskUrl ? "Regenerate link" : "Generate kiosk link"}
            </Button>
          </form>
          {kioskState?.error && <p className="text-sm text-destructive">{kioskState.error}</p>}
          {kioskState?.success && <p className="text-sm text-status-positive-fg">{kioskState.success}</p>}
        </div>
      </div>
    </details>
  );
}

function WarehousesPanel({ warehouses }: { warehouses: WarehouseRow[] }) {
  const [state, formAction, pending] = useActionState<InventoryFormState, FormData>(createWarehouseAction, undefined);
  return (
    <details className="rounded-lg border border-border p-4">
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">Warehouses</summary>
      <div className="mt-4 flex flex-col gap-3">
        <form action={formAction} className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="warehouseName">Name</Label>
            <Input id="warehouseName" name="name" placeholder="e.g. Main Warehouse" required className="w-56" />
          </div>
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "…" : "Add"}
          </Button>
        </form>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
        {warehouses.length === 0 ? (
          <p className="text-sm text-muted-foreground">No warehouses yet — add one above before receiving stock.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {warehouses.map((w) => (
              <WarehouseDetailsRow key={w.id} warehouse={w} />
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function ItemsPanel({ items, accounts }: { items: ItemRow[]; accounts: AccountOption[] }) {
  const { lang } = useLanguage();
  const [state, formAction, pending] = useActionState<InventoryFormState, FormData>(createItemAction, undefined);
  const assetAccounts = accounts.filter((a) => a.accountType === "Asset");
  const expenseAccounts = accounts.filter((a) => a.accountType === "Expense");

  return (
    <details className="rounded-lg border border-border p-4" open>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">Items</summary>
      <div className="mt-4 flex flex-col gap-4">
        <form action={formAction} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_90px_minmax(0,1.4fr)_minmax(0,1.4fr)_auto] sm:items-end">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sku">SKU</Label>
            <Input id="sku" name="sku" placeholder="e.g. SKU-001" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="itemName">Name</Label>
            <Input id="itemName" name="name" placeholder="e.g. Widget" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="unit">Unit</Label>
            <Input id="unit" name="unit" defaultValue="pcs" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inventoryAccountId">Inventory account</Label>
            <Select id="inventoryAccountId" name="inventoryAccountId" required defaultValue="">
              <option value="" disabled>
                Choose…
              </option>
              {assetAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {accountDisplayName(a, lang)}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cogsAccountId">COGS account</Label>
            <Select id="cogsAccountId" name="cogsAccountId" required defaultValue="">
              <option value="" disabled>
                Choose…
              </option>
              {expenseAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {accountDisplayName(a, lang)}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" size="sm" disabled={pending} className="w-fit">
            {pending ? "…" : "Add"}
          </Button>
        </form>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No items yet — add one above.</p>
        ) : (
          <div className="flex flex-col gap-1">
            {items.map((item) => (
              <ItemRowItem key={item.id} item={item} />
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function ItemRowItem({ item }: { item: ItemRow }) {
  const [state, formAction, pending] = useActionState<InventoryFormState, FormData>(toggleItemActiveAction, undefined);
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 px-3 py-2 text-sm ${item.isActive ? "" : "opacity-60"}`}>
      <div>
        <span className="font-medium">{item.sku}</span> — {item.name}
        <span className="ml-2 text-xs text-muted-foreground">
          {item.unit} · Inv: {item.inventoryAccountCode} · COGS: {item.cogsAccountCode}
        </span>
        {!item.isActive && (
          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">Inactive</span>
        )}
      </div>
      <form action={formAction}>
        <input type="hidden" name="itemId" value={item.id} />
        <Button type="submit" variant="ghost" size="sm" disabled={pending}>
          {pending ? "…" : item.isActive ? "Deactivate" : "Reactivate"}
        </Button>
      </form>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
    </div>
  );
}

function StockTable({ stock }: { stock: StockRow[] }) {
  if (stock.length === 0) {
    return <p className="text-sm text-muted-foreground">No stock on hand yet.</p>;
  }
  const totalValue = stock.reduce((sum, s) => sum + s.quantityOnHand * s.averageCostCents, 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
              <th className="py-1 pr-2">Item</th>
              <th className="py-1 pr-2">Warehouse</th>
              <th className="py-1 pr-2 text-right">On hand</th>
              <th className="py-1 pr-2 text-right">Avg cost</th>
              <th className="py-1 text-right">Value</th>
            </tr>
          </thead>
          <tbody>
            {stock.map((s) => (
              <tr key={`${s.itemId}-${s.warehouseId}`} className="border-b border-border/40">
                <td className="py-1 pr-2">
                  {s.itemSku} — {s.itemName}
                </td>
                <td className="py-1 pr-2 text-muted-foreground">{s.warehouseName}</td>
                <td className="py-1 pr-2 text-right">
                  {s.quantityOnHand} {s.unit}
                </td>
                <td className="py-1 pr-2 text-right">{formatCents(s.averageCostCents)}</td>
                <td className="py-1 text-right font-medium">{formatCents(s.quantityOnHand * s.averageCostCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-right text-sm font-medium">Total inventory value: {formatCents(totalValue)}</p>
    </div>
  );
}

function StockAdjustmentForm({ items, warehouses, accounts }: { items: ItemRow[]; warehouses: WarehouseRow[]; accounts: AccountOption[] }) {
  const { lang } = useLanguage();
  const [state, formAction, pending] = useActionState<InventoryFormState, FormData>(adjustStockAction, undefined);
  const [direction, setDirection] = useState<"increase" | "decrease">("increase");
  const activeItems = items.filter((i) => i.isActive);
  const activeWarehouses = warehouses.filter((w) => w.isActive);

  if (activeItems.length === 0 || activeWarehouses.length === 0) {
    return <p className="text-sm text-muted-foreground">Add at least one item and warehouse before adjusting stock.</p>;
  }

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">Adjust stock</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="adjItemId">Item</Label>
          <Select id="adjItemId" name="itemId" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {activeItems.map((i) => (
              <option key={i.id} value={i.id}>
                {i.sku} — {i.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="adjWarehouseId">Warehouse</Label>
          <Select id="adjWarehouseId" name="warehouseId" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {activeWarehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="adjustmentDate">Date</Label>
          <Input id="adjustmentDate" name="adjustmentDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="direction">Direction</Label>
          <Select id="direction" name="direction" value={direction} onChange={(e) => setDirection(e.target.value as "increase" | "decrease")}>
            <option value="increase">Increase (receive stock)</option>
            <option value="decrease">Decrease (write off / correct)</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="quantity">Quantity</Label>
          <Input id="quantity" name="quantity" placeholder="0" required />
        </div>
        {direction === "increase" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="unitCost">Unit cost</Label>
            <Input id="unitCost" name="unitCost" placeholder="0" required />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="offsetAccountId">{direction === "increase" ? "Paid from / offset account" : "Write off to"}</Label>
        <Select id="offsetAccountId" name="offsetAccountId" required defaultValue="">
          <option value="" disabled>
            Choose…
          </option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.code} — {accountDisplayName(a, lang)}
            </option>
          ))}
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="adjMemo">Memo (optional)</Label>
        <Input id="adjMemo" name="memo" placeholder="e.g. Initial stock count" />
      </div>

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}

      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "…" : "Post adjustment"}
      </Button>
    </form>
  );
}

function MovementsLog({ movements }: { movements: MovementRow[] }) {
  if (movements.length === 0) {
    return <p className="text-sm text-muted-foreground">No stock movements yet.</p>;
  }
  return (
    <div className="flex flex-col gap-1">
      {movements.map((m) => (
        <p key={m.id} className="text-xs text-muted-foreground">
          {m.createdAt} · {m.itemSku} at {m.warehouseName} · {m.movementType} {m.quantity > 0 ? "+" : ""}
          {m.quantity} @ {formatCents(m.unitCostCents)} = {formatCents(m.totalCostCents)}
          {m.referenceType && ` (${m.referenceType})`}
          {m.memo && ` — ${m.memo}`}
        </p>
      ))}
    </div>
  );
}

export function InventoryView({
  warehouses,
  items,
  stock,
  movements,
  accounts,
}: {
  warehouses: WarehouseRow[];
  items: ItemRow[];
  stock: StockRow[];
  movements: MovementRow[];
  accounts: AccountOption[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <WarehousesPanel warehouses={warehouses} />
      <ItemsPanel items={items} accounts={accounts} />
      <StockAdjustmentForm items={items} warehouses={warehouses} accounts={accounts} />
      <div className="rounded-lg border border-border p-4">
        <h3 className="mb-2 font-heading font-semibold">Stock on hand</h3>
        <StockTable stock={stock} />
      </div>
      <div className="rounded-lg border border-border p-4">
        <h3 className="mb-2 font-heading font-semibold">Recent movements</h3>
        <MovementsLog movements={movements} />
      </div>
    </div>
  );
}
