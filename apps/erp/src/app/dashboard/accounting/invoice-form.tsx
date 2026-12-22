"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useActionState } from "react";
import { ArrowRight, CircleAlert, Eye, FileText, Plus, ReceiptText, Trash2 } from "lucide-react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { SideDrawer } from "@/components/side-drawer";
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
  return {
    key: rowKeySeq,
    description: "",
    quantity: "1",
    unitPrice: "",
    revenueAccountId: "",
    sellsInventory: false,
    itemId: "",
    warehouseId: "",
  };
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Signature invoice composer. The server contract is unchanged: the same
 * parallel lineDescription / lineQuantity / lineUnitPrice /
 * lineRevenueAccountId / lineItemId / lineWarehouseId arrays are posted to
 * createInvoiceAction, and createInvoiceAction still performs all ledger,
 * stock and PPN validation. The UI now collects provenance, lines and the
 * PPN decision in a calmer guided order, with a review sheet before issuing.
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
  const formId = useId();
  const [state, formAction, pending] = useActionState<InvoiceFormState, FormData>(createInvoiceAction, undefined);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [customerId, setCustomerId] = useState("");
  const [issueDate, setIssueDate] = useState(todayIso);
  const [dueDate, setDueDate] = useState("");
  const [currency, setCurrency] = useState("IDR");
  const [rateDate, setRateDate] = useState(todayIso);
  const [memo, setMemo] = useState("");
  const [includePpn, setIncludePpn] = useState(false);
  const [ppnRatePercent, setPpnRatePercent] = useState("11");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [clientError, setClientError] = useState(false);

  const activeCustomers = customers.filter((customer) => customer.isActive);
  const activeItems = items.filter((item) => item.isActive);
  const activeWarehouses = warehouses.filter((warehouse) => warehouse.isActive);
  const canSellInventory = activeItems.length > 0 && activeWarehouses.length > 0;

  const previewRows = useMemo(
    () =>
      rows.map((row) => {
        const quantity = Number(row.quantity);
        const unitPriceCents = parseAmountToCents(row.unitPrice || "0") ?? 0;
        const validQuantity = Number.isInteger(quantity) && quantity > 0;
        return {
          ...row,
          quantityNumber: quantity,
          unitPriceCents,
          amountCents: validQuantity && unitPriceCents > 0 ? quantity * unitPriceCents : 0,
        };
      }),
    [rows],
  );
  const effectiveRows = previewRows.filter(
    (row) =>
      row.description.trim().length > 0 ||
      row.unitPrice.trim().length > 0 ||
      row.revenueAccountId.length > 0 ||
      row.sellsInventory,
  );
  const subtotalCents = effectiveRows.reduce((sum, row) => sum + row.amountCents, 0);
  const ppnRate = Number(ppnRatePercent);
  const ppnFraction = Number.isFinite(ppnRate) && ppnRate > 0 ? ppnRate / 100 : 0.11;
  const ppnCents = includePpn ? Math.round(subtotalCents * ppnFraction) : 0;
  const totalCents = subtotalCents + ppnCents;

  const invalidRows = effectiveRows.some(
    (row) =>
      !row.description.trim() ||
      !Number.isInteger(row.quantityNumber) ||
      row.quantityNumber <= 0 ||
      row.unitPriceCents <= 0 ||
      !row.revenueAccountId ||
      (row.sellsInventory && (!row.itemId || !row.warehouseId)),
  );
  const canReview = Boolean(customerId && issueDate && dueDate) && effectiveRows.length > 0 && !invalidRows;

  const lastHandledState = useRef<InvoiceFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      setRows([newRow()]);
      setCustomerId("");
      setIssueDate(todayIso());
      setDueDate("");
      setCurrency("IDR");
      setRateDate(todayIso());
      setMemo("");
      setIncludePpn(false);
      setPpnRatePercent("11");
      setReviewOpen(false);
      setClientError(false);
    }
  }, [state]);

  function clearFeedback() {
    setClientError(false);
  }

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    clearFeedback();
  }

  function addRow() {
    setRows((prev) => [...prev, newRow()]);
    clearFeedback();
  }

  function removeRow(key: number) {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((row) => row.key !== key)));
    clearFeedback();
  }

  function openReview() {
    if (!canReview) {
      setClientError(true);
      return;
    }
    setClientError(false);
    setReviewOpen(true);
  }

  function onFormKeyDown(event: ReactKeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter" || event.defaultPrevented) return;
    const target = event.target as HTMLElement;
    if (target.tagName === "INPUT") {
      const type = (target as HTMLInputElement).type;
      if (!["checkbox", "radio", "button", "submit"].includes(type)) {
        event.preventDefault();
        openReview();
      }
    }
  }

  const selectedCustomer = activeCustomers.find((customer) => String(customer.id) === customerId);
  const selectedCurrency = currency || "IDR";
  const formatInvoiceMoney = (cents: number) => formatCents(cents, selectedCurrency);

  if (activeCustomers.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("acctSales.invoice.noCustomer")}</p>;
  }
  if (revenueAccounts.length === 0) {
    return <p className="text-sm text-destructive">{t("acctSales.invoice.noRevenueAccount")}</p>;
  }

  return (
    <>
      <form id={formId} action={formAction} onKeyDown={onFormKeyDown} className="desk-reveal flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ReceiptText className="size-4" aria-hidden />
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">{t("invoiceFlow.eyebrow")}</p>
              <h3 className="mt-0.5 font-heading text-xl font-semibold tracking-[-0.02em]">{t("acctSales.invoice.title")}</h3>
            </div>
          </div>
        </div>

        {state?.success && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-2xl border border-status-positive-fg/20 bg-status-positive-bg px-4 py-3 text-sm text-status-positive-fg"
          >
            <FileText className="mt-0.5 size-4 shrink-0" aria-hidden />
            {state.success}
          </p>
        )}

        <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_312px]">
          <div className="flex min-w-0 flex-col gap-4">
            <section className="rounded-[1.25rem] border border-border/70 bg-background/35 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold tabular-nums text-muted-foreground">
                  01
                </span>
                <div>
                  <h4 className="text-sm font-semibold">{t("invoiceFlow.stepCustomer")}</h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t("invoiceFlow.helperCustomer")}</p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <Label htmlFor="customerId">{t("acctSales.field.customer")}</Label>
                  <Select
                    id="customerId"
                    name="customerId"
                    required
                    value={customerId}
                    onChange={(event) => {
                      setCustomerId(event.target.value);
                      clearFeedback();
                    }}
                    className="h-10 rounded-xl bg-background/55"
                  >
                    <option value="" disabled>
                      {t("acctSales.placeholder.chooseCustomer")}
                    </option>
                    {activeCustomers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="issueDate">{t("acctSales.field.issueDate")}</Label>
                  <Input
                    id="issueDate"
                    name="issueDate"
                    type="date"
                    value={issueDate}
                    onChange={(event) => {
                      setIssueDate(event.target.value);
                      clearFeedback();
                    }}
                    required
                    className="h-10 rounded-xl bg-background/55"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="dueDate">{t("acctSales.field.dueDate")}</Label>
                  <Input
                    id="dueDate"
                    name="dueDate"
                    type="date"
                    value={dueDate}
                    onChange={(event) => {
                      setDueDate(event.target.value);
                      clearFeedback();
                    }}
                    required
                    className="h-10 rounded-xl bg-background/55"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="currency">{t("acctSales.field.currency")}</Label>
                  <Select
                    id="currency"
                    name="currency"
                    value={currency}
                    onChange={(event) => {
                      setCurrency(event.target.value);
                      clearFeedback();
                    }}
                    className="h-10 rounded-xl bg-background/55"
                  >
                    <option value="IDR">IDR</option>
                    {FOREIGN_CURRENCIES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </div>
                {currency !== "IDR" && (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="rateDate">{t("acctSales.field.rateDate")}</Label>
                    <Input
                      id="rateDate"
                      name="rateDate"
                      type="date"
                      value={rateDate}
                      onChange={(event) => setRateDate(event.target.value)}
                      className="h-10 rounded-xl bg-background/55"
                    />
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      {t("acctSales.placeholder.rateDateHint")}
                    </p>
                  </div>
                )}
                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <Label htmlFor="memo">{t("acctSales.field.memoOptional")}</Label>
                  <Input
                    id="memo"
                    name="memo"
                    value={memo}
                    onChange={(event) => setMemo(event.target.value)}
                    placeholder={t("acctSales.placeholder.invoiceMemo")}
                    className="h-10 rounded-xl bg-background/55"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-[1.25rem] border border-border/70 bg-background/35 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold tabular-nums text-muted-foreground">
                  02
                </span>
                <div>
                  <h4 className="text-sm font-semibold">{t("invoiceFlow.stepLines")}</h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t("invoiceFlow.helperLines")}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2.5">
                {rows.map((row, index) => (
                  <div
                    key={row.key}
                    className="rounded-2xl border border-border/70 bg-background/55 p-3 transition-[border-color,background-color] duration-200 focus-within:border-primary/30 focus-within:bg-background"
                  >
                    <div className="mb-2 flex items-center justify-between md:hidden">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {t("invoiceFlow.lineLabel", { number: index + 1 })}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRow(row.key)}
                        disabled={rows.length <= 1}
                        aria-label={t("je.removeLine")}
                        className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                    <div className="grid items-center gap-2 md:grid-cols-[minmax(0,2fr)_86px_minmax(0,1fr)_minmax(0,1.2fr)_32px]">
                      <Input
                        name="lineDescription"
                        aria-label={t("acctSales.field.description")}
                        placeholder={t("acctSales.placeholder.invoiceLine")}
                        value={row.description}
                        onChange={(event) => updateRow(row.key, { description: event.target.value })}
                        className="h-10 rounded-xl bg-background/55"
                      />
                      <Input
                        name="lineQuantity"
                        aria-label={t("acctSales.field.qty")}
                        inputMode="numeric"
                        placeholder="1"
                        value={row.quantity}
                        onChange={(event) => updateRow(row.key, { quantity: event.target.value })}
                        className="h-10 rounded-xl bg-background/55 text-right tabular-nums"
                      />
                      <div className="relative">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-medium text-muted-foreground">
                          {selectedCurrency === "IDR" ? "Rp" : selectedCurrency}
                        </span>
                        <Input
                          name="lineUnitPrice"
                          aria-label={t("acctSales.field.unitPrice")}
                          inputMode="decimal"
                          placeholder="0"
                          value={row.unitPrice}
                          onChange={(event) => updateRow(row.key, { unitPrice: event.target.value })}
                          className="h-10 rounded-xl bg-background/55 pl-10 text-right tabular-nums"
                        />
                      </div>
                      <Select
                        name="lineRevenueAccountId"
                        required
                        aria-label={t("acctSales.field.revenueAccount")}
                        value={row.revenueAccountId}
                        onChange={(event) => updateRow(row.key, { revenueAccountId: event.target.value })}
                        className="h-10 rounded-xl bg-background/55"
                      >
                        <option value="" disabled>
                          {t("je.chooseAccount")}
                        </option>
                        {revenueAccounts.map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.code} - {accountDisplayName(account, lang)}
                          </option>
                        ))}
                      </Select>
                      <button
                        type="button"
                        onClick={() => removeRow(row.key)}
                        disabled={rows.length <= 1}
                        aria-label={t("je.removeLine")}
                        className="hidden size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30 md:inline-flex"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>

                    {canSellInventory && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                        <label className="flex items-center gap-1.5 text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={row.sellsInventory}
                            onChange={(event) =>
                              updateRow(row.key, {
                                sellsInventory: event.target.checked,
                                itemId: "",
                                warehouseId: "",
                              })
                            }
                          />
                          {t("acctSales.invoice.sellsInventory")}
                        </label>
                        {row.sellsInventory && (
                          <>
                            <Select
                              aria-label={t("acctSales.placeholder.item")}
                              value={row.itemId}
                              onChange={(event) => updateRow(row.key, { itemId: event.target.value })}
                              className="h-8 w-auto max-w-full text-xs"
                            >
                              <option value="" disabled>
                                {t("acctSales.placeholder.item")}
                              </option>
                              {activeItems.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.sku} - {item.name}
                                </option>
                              ))}
                            </Select>
                            <Select
                              aria-label={t("acctSales.placeholder.warehouse")}
                              value={row.warehouseId}
                              onChange={(event) => updateRow(row.key, { warehouseId: event.target.value })}
                              className="h-8 w-auto max-w-full text-xs"
                            >
                              <option value="" disabled>
                                {t("acctSales.placeholder.warehouse")}
                              </option>
                              {activeWarehouses.map((warehouse) => (
                                <option key={warehouse.id} value={warehouse.id}>
                                  {warehouse.name}
                                </option>
                              ))}
                            </Select>
                          </>
                        )}
                        <input type="hidden" name="lineItemId" value={row.sellsInventory ? row.itemId : ""} />
                        <input type="hidden" name="lineWarehouseId" value={row.sellsInventory ? row.warehouseId : ""} />
                      </div>
                    )}
                    {!canSellInventory && (
                      <>
                        <input type="hidden" name="lineItemId" value="" />
                        <input type="hidden" name="lineWarehouseId" value="" />
                      </>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addRow}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full border border-border/80 bg-background/35 px-3 text-xs font-medium text-primary transition-colors hover:bg-muted"
              >
                <Plus className="size-3.5" aria-hidden />
                {t("je.addLine")}
              </button>
            </section>

            {clientError && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-status-critical-fg/20 bg-status-critical-bg px-4 py-3 text-sm text-status-critical-fg"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t("invoiceFlow.error.incomplete")}
              </p>
            )}
            {state?.error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-status-critical-fg/20 bg-status-critical-bg px-4 py-3 text-sm text-status-critical-fg"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {state.error}
              </p>
            )}
          </div>

          <aside className="desk-card self-start p-4 sm:p-5 2xl:sticky 2xl:top-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">03</p>
            <h4 className="mt-1 font-heading text-lg font-semibold tracking-[-0.02em]">{t("invoiceFlow.stepReview")}</h4>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("invoiceFlow.summaryHelp")}</p>

            <div className="mt-4 flex flex-col gap-2 border-t border-border/60 pt-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{t("invoiceFlow.subtotal")}</span>
                <strong className="font-medium tabular-nums">{formatInvoiceMoney(subtotalCents)}</strong>
              </div>
              <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  name="includePpn"
                  checked={includePpn}
                  onChange={(event) => {
                    setIncludePpn(event.target.checked);
                    clearFeedback();
                  }}
                />
                {t("acctSales.ppn.include")}
              </label>
              {includePpn && (
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="ppnRatePercent" className="text-xs text-muted-foreground">
                    {t("acctSales.field.ppnRate")}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="ppnRatePercent"
                      name="ppnRatePercent"
                      value={ppnRatePercent}
                      onChange={(event) => setPpnRatePercent(event.target.value)}
                      inputMode="decimal"
                      className="h-8 w-16 rounded-lg text-right tabular-nums"
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{t("invoiceFlow.ppn")}</span>
                <strong className="font-medium tabular-nums">{formatInvoiceMoney(ppnCents)}</strong>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2">
                <span className="font-medium">{t("invoiceFlow.total")}</span>
                <strong className="font-heading text-lg tabular-nums">{formatInvoiceMoney(totalCents)}</strong>
              </div>
            </div>

            {currency !== "IDR" && (
              <p className="mt-3 rounded-xl border border-border/60 bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
                {t("invoiceFlow.foreignNote")}
              </p>
            )}

            <Button type="button" onClick={openReview} disabled={pending} className="mt-4 h-10 w-full rounded-xl">
              <Eye className="size-4" aria-hidden />
              {t("invoiceFlow.reviewButton")}
            </Button>
          </aside>
        </div>
      </form>

      <SideDrawer
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        eyebrow={t("invoiceFlow.reviewEyebrow")}
        title={t("invoiceFlow.reviewTitle")}
        description={t("invoiceFlow.reviewDescription")}
        closeLabel={t("journalList.close")}
        footer={
          <div className="flex items-center gap-2.5">
            <Button type="button" variant="outline" className="h-10 flex-1 rounded-xl" onClick={() => setReviewOpen(false)}>
              {t("journalFlow.back")}
            </Button>
            <button
              type="submit"
              form={formId}
              disabled={pending}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? t("invoiceFlow.posting") : t("acctSales.invoice.submit")}
              {!pending && <ArrowRight className="size-4" aria-hidden />}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-border/70 bg-background/40 p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t("acctSales.field.customer")}
            </p>
            <p className="mt-1 text-sm font-medium">{selectedCustomer?.name ?? "-"}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {t("acctSales.field.issueDate")}
                </p>
                <p className="mt-1 text-sm font-medium">{issueDate}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {t("acctSales.field.dueDate")}
                </p>
                <p className="mt-1 text-sm font-medium">{dueDate}</p>
              </div>
            </div>
            {memo && <p className="mt-3 text-xs text-muted-foreground">{memo}</p>}
          </div>

          <div className="overflow-hidden rounded-2xl border border-border/70">
            <div className="grid grid-cols-[minmax(0,1fr)_54px_100px] gap-2 bg-muted/50 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              <span>{t("acctSales.field.description")}</span>
              <span className="text-right">{t("acctSales.field.qty")}</span>
              <span className="text-right">{t("acctSales.field.unitPrice")}</span>
            </div>
            {effectiveRows.map((row) => (
              <div
                key={row.key}
                className="grid grid-cols-[minmax(0,1fr)_54px_100px] gap-2 border-t border-border/50 px-3 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium leading-snug">{row.description}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {formatInvoiceMoney(row.unitPriceCents)} / unit
                  </p>
                </div>
                <span className="text-right tabular-nums">{row.quantityNumber}</span>
                <span className="text-right tabular-nums">{formatInvoiceMoney(row.amountCents)}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 rounded-2xl bg-muted/50 px-4 py-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">{t("invoiceFlow.subtotal")}</span>
              <span className="tabular-nums">{formatInvoiceMoney(subtotalCents)}</span>
            </div>
            {includePpn && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">
                  {t("invoiceFlow.ppn")} ({ppnRatePercent}%)
                </span>
                <span className="tabular-nums">{formatInvoiceMoney(ppnCents)}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2">
              <strong>{t("invoiceFlow.total")}</strong>
              <strong className="tabular-nums">{formatInvoiceMoney(totalCents)}</strong>
            </div>
          </div>

          {state?.error && (
            <p className="flex items-start gap-2 rounded-2xl border border-status-critical-fg/20 bg-status-critical-bg px-4 py-3 text-sm text-status-critical-fg">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {state.error}
            </p>
          )}
        </div>
      </SideDrawer>
    </>
  );
}
