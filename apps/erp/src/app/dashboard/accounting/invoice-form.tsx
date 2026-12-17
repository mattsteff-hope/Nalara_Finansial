"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { createInvoiceAction, type InvoiceFormState } from "./invoices-actions";
import type { ContactRow } from "./contacts-panel";
import type { ItemRow, WarehouseRow } from "./inventory-view";
import { FOREIGN_CURRENCIES } from "@/lib/exchange-rates";

export type RevenueAccountOption = { id: number; code: string; nameEn: string; nameId: string };

type Row = {
  key: number;
  description: string;
  quantity: string;
  unitPrice: string;
  revenueAccountId: string;
  sellsInventory: boolean;
  itemId: string;
  warehouseId: string;
};

let rowKeySeq = 0;
function newRow(): Row {
  rowKeySeq += 1;
  return { key: rowKeySeq, description: "", quantity: "1", unitPrice: "", revenueAccountId: "", sellsInventory: false, itemId: "", warehouseId: "" };
}

/**
 * New Invoice form (Phase 11) — issuing posts immediately: Dr Accounts
 * Receivable / Cr each line's revenue account / Cr VAT Output if PPN
 * applies. Same dynamic-line-rows pattern as the Journal Entry form.
 * Phase 12 (Inventory): a line can optionally also sell a tracked item,
 * which issues that quantity of stock and posts COGS alongside revenue.
 */
export function InvoiceForm({
  customers,
  revenueAccounts,
  items,
  warehouses,
}: {
  customers: ContactRow[];
  revenueAccounts: RevenueAccountOption[];
  items: ItemRow[];
  warehouses: WarehouseRow[];
}) {
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState<InvoiceFormState, FormData>(createInvoiceAction, undefined);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [includePpn, setIncludePpn] = useState(false);
  const [currency, setCurrency] = useState("IDR");
  const activeCustomers = customers.filter((c) => c.isActive);
  const activeItems = items.filter((i) => i.isActive);
  const activeWarehouses = warehouses.filter((w) => w.isActive);

  const lastHandledState = useRef<InvoiceFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      setRows([newRow()]);
      setIncludePpn(false);
      setCurrency("IDR");
    }
  }, [state]);

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function addRow() {
    setRows((prev) => [...prev, newRow()]);
  }
  function removeRow(key: number) {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.key !== key)));
  }

  if (activeCustomers.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("acctSales.invoice.noCustomer")}</p>;
  }
  if (revenueAccounts.length === 0) {
    return (
      <p className="text-sm text-destructive">
        {t("acctSales.invoice.noRevenueAccount")}
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("acctSales.invoice.title")}</h3>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="customerId">{t("acctSales.field.customer")}</Label>
          <Select id="customerId" name="customerId" required defaultValue="">
            <option value="" disabled>
              {t("acctSales.placeholder.chooseCustomer")}
            </option>
            {activeCustomers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="issueDate">{t("acctSales.field.issueDate")}</Label>
          <Input id="issueDate" name="issueDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dueDate">{t("acctSales.field.dueDate")}</Label>
          <Input id="dueDate" name="dueDate" type="date" required />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="currency">{t("acctSales.field.currency")}</Label>
          <Select id="currency" name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="IDR">IDR</option>
            {FOREIGN_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
        {currency !== "IDR" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rateDate">{t("acctSales.field.rateDate")}</Label>
            <Input id="rateDate" name="rateDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
            <p className="text-xs text-muted-foreground">{t("acctSales.placeholder.rateDateHint")}</p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="memo">{t("acctSales.field.memoOptional")}</Label>
        <Input id="memo" name="memo" placeholder={t("acctSales.placeholder.invoiceMemo")} />
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-[minmax(0,2fr)_80px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>{t("acctSales.field.description")}</span>
          <span>{t("acctSales.field.qty")}</span>
          <span>
            {t("acctSales.field.unitPrice")} {currency !== "IDR" && `(${currency})`}
          </span>
          <span>{t("acctSales.field.revenueAccount")}</span>
          <span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="flex flex-col gap-1.5 rounded-md border border-transparent p-1 has-[:checked]:border-border/60">
            <div className="grid grid-cols-[minmax(0,2fr)_80px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2">
              <Input
                name="lineDescription"
                placeholder={t("acctSales.placeholder.invoiceLine")}
                value={row.description}
                onChange={(e) => updateRow(row.key, { description: e.target.value })}
              />
              <Input
                name="lineQuantity"
                placeholder="1"
                value={row.quantity}
                onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
              />
              <Input
                name="lineUnitPrice"
                placeholder="0"
                value={row.unitPrice}
                onChange={(e) => updateRow(row.key, { unitPrice: e.target.value })}
              />
              <Select
                name="lineRevenueAccountId"
                required
                value={row.revenueAccountId}
                onChange={(e) => updateRow(row.key, { revenueAccountId: e.target.value })}
              >
                <option value="" disabled>
                  {t("je.chooseAccount")}
                </option>
                {revenueAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {accountDisplayName(a, lang)}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground"
                disabled={rows.length <= 1}
                onClick={() => removeRow(row.key)}
                aria-label={t("je.removeLine")}
              >
                ×
              </Button>
            </div>
            {activeItems.length > 0 && activeWarehouses.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pl-1 text-xs">
                <label className="flex items-center gap-1.5 text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={row.sellsInventory}
                    onChange={(e) => updateRow(row.key, { sellsInventory: e.target.checked, itemId: "", warehouseId: "" })}
                  />
                  {t("acctSales.invoice.sellsInventory")}
                </label>
                {row.sellsInventory && (
                  <>
                    <Select
                      value={row.itemId}
                      onChange={(e) => updateRow(row.key, { itemId: e.target.value })}
                      className="h-7 w-auto text-xs"
                    >
                      <option value="" disabled>
                        {t("acctSales.placeholder.item")}
                      </option>
                      {activeItems.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.sku} — {i.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      value={row.warehouseId}
                      onChange={(e) => updateRow(row.key, { warehouseId: e.target.value })}
                      className="h-7 w-auto text-xs"
                    >
                      <option value="" disabled>
                        {t("acctSales.placeholder.warehouse")}
                      </option>
                      {activeWarehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </Select>
                  </>
                )}
              </div>
            )}
            <input type="hidden" name="lineItemId" value={row.sellsInventory ? row.itemId : ""} />
            <input type="hidden" name="lineWarehouseId" value={row.sellsInventory ? row.warehouseId : ""} />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={addRow}>
          {t("je.addLine")}
        </Button>
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-border/60 bg-muted/20 p-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="includePpn"
            checked={includePpn}
            onChange={(e) => setIncludePpn(e.target.checked)}
          />
          {t("acctSales.ppn.include")}
        </label>
        {includePpn && (
          <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
            <Label htmlFor="ppnRatePercent">{t("acctSales.field.ppnRate")}</Label>
            <Input id="ppnRatePercent" name="ppnRatePercent" placeholder="11" defaultValue="11" />
          </div>
        )}
      </div>

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}

      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "…" : t("acctSales.invoice.submit")}
      </Button>
    </form>
  );
}
