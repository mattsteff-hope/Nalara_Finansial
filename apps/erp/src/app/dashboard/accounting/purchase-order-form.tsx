"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { createPurchaseOrderAction, type PurchaseOrderFormState } from "./purchase-orders-actions";
import type { ContactRow } from "./contacts-panel";
import type { ItemRow, WarehouseRow } from "./inventory-view";
import type { ExpenseAccountOption } from "./bill-form";
import { FOREIGN_CURRENCIES } from "@/lib/exchange-rates";

type Row = {
  key: number;
  description: string;
  quantity: string;
  unitPrice: string;
  expenseAccountId: string;
  receivesInventory: boolean;
  itemId: string;
  warehouseId: string;
};

let rowKeySeq = 0;
function newRow(): Row {
  rowKeySeq += 1;
  return { key: rowKeySeq, description: "", quantity: "1", unitPrice: "", expenseAccountId: "", receivesInventory: false, itemId: "", warehouseId: "" };
}

/** New Purchase Order form (Phase 18) — creating one posts nothing; it's
 * a Draft until sent and (eventually) converted to a real bill. Same
 * dynamic-line-rows + multi-currency + optional inventory item pattern
 * as the Bill form, see there. */
export function PurchaseOrderForm({
  vendors,
  expenseAccounts,
  items,
  warehouses,
}: {
  vendors: ContactRow[];
  expenseAccounts: ExpenseAccountOption[];
  items: ItemRow[];
  warehouses: WarehouseRow[];
}) {
  const { lang } = useLanguage();
  const [state, formAction, pending] = useActionState<PurchaseOrderFormState, FormData>(createPurchaseOrderAction, undefined);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [includePpn, setIncludePpn] = useState(false);
  const [currency, setCurrency] = useState("IDR");
  const activeVendors = vendors.filter((v) => v.isActive);
  const activeItems = items.filter((i) => i.isActive);
  const activeWarehouses = warehouses.filter((w) => w.isActive);

  const lastHandled = useRef<PurchaseOrderFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandled.current) {
      lastHandled.current = state;
      setRows([newRow()]);
      setIncludePpn(false);
      setCurrency("IDR");
    }
  }, [state]);

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  if (activeVendors.length === 0) return <p className="text-sm text-muted-foreground">Add a vendor on the Bills tab before creating a purchase order.</p>;
  if (expenseAccounts.length === 0) return <p className="text-sm text-destructive">No Expense account found on your Chart of Accounts.</p>;

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">New purchase order</h3>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="poVendorId">Vendor</Label>
          <Select id="poVendorId" name="vendorId" required defaultValue="">
            <option value="" disabled>Choose vendor…</option>
            {activeVendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="poIssueDate">Issue date</Label>
          <Input id="poIssueDate" name="issueDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="poExpectedDate">Expected date (optional)</Label>
          <Input id="poExpectedDate" name="expectedDate" type="date" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="poCurrency">Currency</Label>
          <Select id="poCurrency" name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="IDR">IDR</option>
            {FOREIGN_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </div>
        {currency !== "IDR" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="poRateDate">Exchange rate date</Label>
            <Input id="poRateDate" name="rateDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="poMemo">Memo (optional)</Label>
        <Input id="poMemo" name="memo" placeholder="e.g. Q4 stock replenishment" />
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-[minmax(0,2fr)_80px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>Description</span><span>Qty</span><span>Unit price {currency !== "IDR" && `(${currency})`}</span><span>Expense account</span><span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="flex flex-col gap-1.5 rounded-md border border-transparent p-1 has-[:checked]:border-border/60">
            <div className="grid grid-cols-[minmax(0,2fr)_80px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2">
              <Input name="lineDescription" value={row.description} onChange={(e) => updateRow(row.key, { description: e.target.value })} />
              <Input name="lineQuantity" value={row.quantity} onChange={(e) => updateRow(row.key, { quantity: e.target.value })} />
              <Input name="lineUnitPrice" placeholder="0" value={row.unitPrice} onChange={(e) => updateRow(row.key, { unitPrice: e.target.value })} />
              {row.receivesInventory ? (
                <div className="flex items-center gap-2">
                  <Select value={row.itemId} onChange={(e) => updateRow(row.key, { itemId: e.target.value })} className="text-xs">
                    <option value="" disabled>Item…</option>
                    {activeItems.map((i) => <option key={i.id} value={i.id}>{i.sku} — {i.name}</option>)}
                  </Select>
                  <Select value={row.warehouseId} onChange={(e) => updateRow(row.key, { warehouseId: e.target.value })} className="text-xs">
                    <option value="" disabled>Warehouse…</option>
                    {activeWarehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </Select>
                </div>
              ) : (
                <Select name="lineExpenseAccountId" required value={row.expenseAccountId} onChange={(e) => updateRow(row.key, { expenseAccountId: e.target.value })}>
                  <option value="" disabled>Choose account…</option>
                  {expenseAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
                </Select>
              )}
              <Button type="button" variant="ghost" size="icon" className="text-muted-foreground" disabled={rows.length <= 1} onClick={() => setRows((p) => (p.length <= 1 ? p : p.filter((r) => r.key !== row.key)))} aria-label="Remove line">×</Button>
            </div>
            {activeItems.length > 0 && activeWarehouses.length > 0 && (
              <label className="flex w-fit items-center gap-1.5 pl-1 text-xs text-muted-foreground">
                <input type="checkbox" checked={row.receivesInventory} onChange={(e) => updateRow(row.key, { receivesInventory: e.target.checked, itemId: "", warehouseId: "", expenseAccountId: "" })} />
                Receives inventory item (instead of an expense account)
              </label>
            )}
            <input type="hidden" name="lineItemId" value={row.receivesInventory ? row.itemId : ""} />
            <input type="hidden" name="lineWarehouseId" value={row.receivesInventory ? row.warehouseId : ""} />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows((p) => [...p, newRow()])}>+ Add line</Button>
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-border/60 bg-muted/20 p-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="includePpn" checked={includePpn} onChange={(e) => setIncludePpn(e.target.checked)} />
          Include PPN (VAT Input / PPN Masukan)
        </label>
        {includePpn && (
          <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
            <Label htmlFor="poPpnRatePercent">PPN rate (%)</Label>
            <Input id="poPpnRatePercent" name="ppnRatePercent" placeholder="11" defaultValue="11" />
          </div>
        )}
      </div>

      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "…" : "Save purchase order"}</Button>
    </form>
  );
}
