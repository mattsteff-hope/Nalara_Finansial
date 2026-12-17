"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { createBillAction, type BillFormState } from "./bills-actions";
import type { ContactRow } from "./contacts-panel";
import type { RevenueAccountOption as ExpenseAccountOption } from "./invoice-form";
import type { ItemRow, WarehouseRow } from "./inventory-view";
import { FOREIGN_CURRENCIES } from "@/lib/exchange-rates";
import { ReceiptScanner, type ReceiptScanResult } from "./receipt-scanner";

export type { ExpenseAccountOption };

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

/**
 * New Bill form (Phase 11) — the mirror of the Invoice form: entering a
 * bill posts Dr each line's expense account / Dr VAT Input if PPN
 * applies / Cr Accounts Payable, immediately. Phase 12 (Inventory): a
 * line can instead receive a tracked item into stock (Dr the item's
 * Inventory account) — the expense account select is replaced by an
 * item + warehouse pick for that line.
 */
export function BillForm({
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
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState<BillFormState, FormData>(createBillAction, undefined);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [includePpn, setIncludePpn] = useState(false);
  const [pph23Applicable, setPph23Applicable] = useState(false);
  const [currency, setCurrency] = useState("IDR");
  const [vendorId, setVendorId] = useState("");
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
  const [memo, setMemo] = useState("");
  const [scanNote, setScanNote] = useState<string | null>(null);
  const activeVendors = vendors.filter((v) => v.isActive);
  const activeItems = items.filter((i) => i.isActive);
  const activeWarehouses = warehouses.filter((w) => w.isActive);

  const lastHandledState = useRef<BillFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      setRows([newRow()]);
      setIncludePpn(false);
      setPph23Applicable(false);
      setCurrency("IDR");
      setVendorId("");
      setBillDate(new Date().toISOString().slice(0, 10));
      setMemo("");
      setScanNote(null);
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

  function handleReceiptExtracted(result: ReceiptScanResult) {
    if (result.matchedContactId) setVendorId(String(result.matchedContactId));
    if (result.date) setBillDate(result.date);
    if (result.totalCents != null) {
      setRows((prev) => {
        const [first, ...rest] = prev;
        return [
          {
            ...first,
            description: first.description || t("acctPurchases.scan.scannedDescription"),
            unitPrice: String(result.totalCents! / 100),
          },
          ...rest,
        ];
      });
    }
    if (!memo) setMemo(t("acctPurchases.scan.scannedMemo"));
    setScanNote(
      result.matchedContactId
        ? null
        : result.vendorName
          ? t("acctPurchases.scan.vendorNotFound", { vendor: result.vendorName })
          : null,
    );
  }

  if (activeVendors.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("acctPurchases.bill.noVendor")}</p>;
  }
  if (expenseAccounts.length === 0) {
    return (
      <p className="text-sm text-destructive">{t("acctPurchases.bill.noExpenseAccount")}</p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("acctPurchases.bill.new")}</h3>

      <ReceiptScanner contacts={activeVendors.map((v) => ({ id: v.id, name: v.name }))} onExtracted={handleReceiptExtracted} />
      {scanNote && <p className="text-xs text-status-warning-fg">{scanNote}</p>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="vendorId">{t("acctPurchases.common.vendor")}</Label>
          <Select id="vendorId" name="vendorId" required value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
            <option value="" disabled>
              {t("acctPurchases.common.chooseVendor")}
            </option>
            {activeVendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="billDate">{t("acctPurchases.common.billDate")}</Label>
          <Input id="billDate" name="billDate" type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dueDate">{t("acctPurchases.common.dueDate")}</Label>
          <Input id="dueDate" name="dueDate" type="date" required />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="currency">{t("acctPurchases.common.currency")}</Label>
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
            <Label htmlFor="rateDate">{t("acctPurchases.common.exchangeRateDate")}</Label>
            <Input id="rateDate" name="rateDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
            <p className="text-xs text-muted-foreground">{t("acctPurchases.bill.rateHint")}</p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="memo">{t("acctPurchases.common.memoOptional")}</Label>
        <Input
          id="memo"
          name="memo"
          placeholder={t("acctPurchases.bill.memoPlaceholder")}
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-[minmax(0,2fr)_80px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>{t("acctPurchases.common.description")}</span>
          <span>{t("acctPurchases.common.qty")}</span>
          <span>
            {t("acctPurchases.common.unitPrice")} {currency !== "IDR" && `(${currency})`}
          </span>
          <span>{t("acctPurchases.common.expenseAccount")}</span>
          <span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="flex flex-col gap-1.5 rounded-md border border-transparent p-1 has-[:checked]:border-border/60">
            <div className="grid grid-cols-[minmax(0,2fr)_80px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2">
              <Input
                name="lineDescription"
                placeholder={t("acctPurchases.bill.descriptionPlaceholder")}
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
              {row.receivesInventory ? (
                <div className="flex items-center gap-2">
                  <Select
                    value={row.itemId}
                    onChange={(e) => updateRow(row.key, { itemId: e.target.value })}
                    className="text-xs"
                  >
                    <option value="" disabled>
                      {t("acctPurchases.common.itemPlaceholder")}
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
                    className="text-xs"
                  >
                    <option value="" disabled>
                      {t("acctPurchases.common.warehousePlaceholder")}
                    </option>
                    {activeWarehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : (
                <Select
                  name="lineExpenseAccountId"
                  required
                  value={row.expenseAccountId}
                  onChange={(e) => updateRow(row.key, { expenseAccountId: e.target.value })}
                >
                  <option value="" disabled>
                    {t("je.chooseAccount")}
                  </option>
                  {expenseAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {accountDisplayName(a, lang)}
                    </option>
                  ))}
                </Select>
              )}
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
              <label className="flex w-fit items-center gap-1.5 pl-1 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={row.receivesInventory}
                  onChange={(e) =>
                    updateRow(row.key, { receivesInventory: e.target.checked, itemId: "", warehouseId: "", expenseAccountId: "" })
                  }
                />
                {t("acctPurchases.common.receivesInventory")}
              </label>
            )}
            <input type="hidden" name="lineItemId" value={row.receivesInventory ? row.itemId : ""} />
            <input type="hidden" name="lineWarehouseId" value={row.receivesInventory ? row.warehouseId : ""} />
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
          {t("acctPurchases.common.includePpn")}
        </label>
        {includePpn && (
          <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
            <Label htmlFor="ppnRatePercent">{t("acctPurchases.common.ppnRate")}</Label>
            <Input id="ppnRatePercent" name="ppnRatePercent" placeholder="11" defaultValue="11" />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-border/60 bg-muted/20 p-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="pph23Applicable"
            checked={pph23Applicable}
            onChange={(e) => setPph23Applicable(e.target.checked)}
          />
          {t("acctPurchases.bill.pph23Applicable")}
        </label>
        {pph23Applicable && (
          <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
            <Label htmlFor="pph23RateBps">{t("acctPurchases.bill.pph23Rate")}</Label>
            <Input id="pph23RateBps" name="pph23RateBps" placeholder="2" defaultValue="2" />
            <p className="text-xs text-muted-foreground">{t("acctPurchases.bill.pph23Hint")}</p>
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
        {pending ? "…" : t("acctPurchases.bill.enter")}
      </Button>
    </form>
  );
}
