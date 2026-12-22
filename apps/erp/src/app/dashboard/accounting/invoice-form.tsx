"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleAlert, Eye, FileText, Plus, ReceiptText, Save, Trash2, UserPlus } from "lucide-react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { SideDrawer } from "@/components/side-drawer";
import { createInvoiceAction, type InvoiceFormState } from "./invoices-actions";
import { createCustomerAction, type ContactFormState } from "./contacts-actions";
import type { ContactRow } from "./contacts-panel";
import type { ItemRow, WarehouseRow } from "./inventory-view";
import { FOREIGN_CURRENCIES } from "@/lib/exchange-rates";
import {
  clearInvoiceDraft,
  invoiceDraftSignature,
  readInvoiceDraft,
  writeInvoiceDraft,
  type InvoiceDraftData,
} from "@/lib/local-drafts";
import { useDraftLeaveGuard } from "@/lib/use-draft-leave-guard";

export type RevenueAccountOption = { id: number; code: string; nameEn: string; nameId: string };

export type InvoiceLineSuggestion = {
  key: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  revenueAccountId: number;
  currency: string;
  itemId: number | null;
  warehouseId: number | null;
  usageCount: number;
};

type InvoiceDefaults = {
  paymentTermDays: number;
  currency: string;
  includePpn: boolean;
  ppnRatePercent: string;
  revenueAccountId: string;
};

const INVOICE_DEFAULTS_KEY = "nalara.invoice-form.defaults.v1";
const DEFAULT_PAYMENT_TERM_DAYS = 14;
const PAYMENT_TERM_OPTIONS = [7, 14, 30] as const;
const CURRENCY_CODES = new Set(["IDR", ...FOREIGN_CURRENCIES]);
const DEFAULT_INVOICE_DEFAULTS: InvoiceDefaults = {
  paymentTermDays: DEFAULT_PAYMENT_TERM_DAYS,
  currency: "IDR",
  includePpn: false,
  ppnRatePercent: "11",
  revenueAccountId: "",
};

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

type InvoiceFieldError = {
  key: string;
  fieldId: string;
  message: string;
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

function addDaysIso(iso: string, days: number) {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return iso;
  const date = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]! + days));
  return date.toISOString().slice(0, 10);
}

function daysBetweenIso(startIso: string, endIso: string) {
  const start = startIso.split("-").map(Number);
  const end = endIso.split("-").map(Number);
  if (start.length !== 3 || end.length !== 3) return null;
  const startMs = Date.UTC(start[0]!, start[1]! - 1, start[2]!);
  const endMs = Date.UTC(end[0]!, end[1]! - 1, end[2]!);
  const diff = Math.round((endMs - startMs) / 86400000);
  return diff > 0 && diff <= 365 ? diff : null;
}

function amountInputFromCents(cents: number) {
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, "0")}`;
}

function focusInvoiceField(fieldId: string) {
  const field = document.getElementById(fieldId);
  if (!field) return;
  field.scrollIntoView({ behavior: "smooth", block: "center" });
  field.focus({ preventScroll: true });
}

function cleanInvoiceDraftData(defaults: InvoiceDefaults, issueDate = todayIso()): InvoiceDraftData {
  return {
    rows: [
      {
        description: "",
        quantity: "1",
        unitPrice: "",
        revenueAccountId: defaults.revenueAccountId,
        sellsInventory: false,
        itemId: "",
        warehouseId: "",
      },
    ],
    customerId: "",
    issueDate,
    dueDate: addDaysIso(issueDate, defaults.paymentTermDays),
    paymentTermDays: defaults.paymentTermDays,
    currency: defaults.currency,
    rateDate: issueDate,
    memo: "",
    includePpn: defaults.includePpn,
    ppnRatePercent: defaults.ppnRatePercent,
    customerName: "",
    totalCents: 0,
  };
}

function readInvoiceDefaults(validRevenueAccountIds: Set<number>): InvoiceDefaults {
  try {
    const raw = window.localStorage.getItem(INVOICE_DEFAULTS_KEY);
    if (!raw) return { ...DEFAULT_INVOICE_DEFAULTS };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_INVOICE_DEFAULTS };
    const value = parsed as Record<string, unknown>;
    const rawTerm = typeof value.paymentTermDays === "number" ? Math.round(value.paymentTermDays) : DEFAULT_PAYMENT_TERM_DAYS;
    const paymentTermDays = rawTerm > 0 && rawTerm <= 365 ? rawTerm : DEFAULT_PAYMENT_TERM_DAYS;
    const currency = typeof value.currency === "string" && CURRENCY_CODES.has(value.currency) ? value.currency : "IDR";
    const includePpn = value.includePpn === true;
    const rawRate = typeof value.ppnRatePercent === "string" ? value.ppnRatePercent.trim() : "";
    const ppnRatePercent =
      rawRate !== "" && Number.isFinite(Number(rawRate)) && Number(rawRate) >= 0 && Number(rawRate) <= 100
        ? rawRate
        : "11";
    const revenueAccountId =
      typeof value.revenueAccountId === "string" && validRevenueAccountIds.has(Number(value.revenueAccountId))
        ? value.revenueAccountId
        : "";
    return { paymentTermDays, currency, includePpn, ppnRatePercent, revenueAccountId };
  } catch {
    return { ...DEFAULT_INVOICE_DEFAULTS };
  }
}

function writeInvoiceDefaults(defaults: InvoiceDefaults) {
  try {
    window.localStorage.setItem(INVOICE_DEFAULTS_KEY, JSON.stringify(defaults));
  } catch {
    // Storage is optional; defaults still work for this session.
  }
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
  lineSuggestions = [],
  onViewInvoice,
}: {
  customers: ContactRow[];
  revenueAccounts: RevenueAccountOption[];
  items: ItemRow[];
  warehouses: WarehouseRow[];
  lineSuggestions?: InvoiceLineSuggestion[];
  onViewInvoice?: (invoiceId: number, pay: boolean) => void;
}) {
  const { lang, t } = useLanguage();
  const router = useRouter();
  const formId = useId();
  const customerFormId = useId();
  const [state, formAction, pending] = useActionState<InvoiceFormState, FormData>(createInvoiceAction, undefined);
  const [customerState, customerFormAction, customerPending] = useActionState<ContactFormState, FormData>(
    createCustomerAction,
    undefined,
  );
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [customerId, setCustomerId] = useState("");
  const [issueDate, setIssueDate] = useState(todayIso);
  const [dueDate, setDueDate] = useState(() => addDaysIso(todayIso(), DEFAULT_PAYMENT_TERM_DAYS));
  const [paymentTermDays, setPaymentTermDays] = useState<number | null>(DEFAULT_PAYMENT_TERM_DAYS);
  const [currency, setCurrency] = useState("IDR");
  const [rateDate, setRateDate] = useState(todayIso);
  const [memo, setMemo] = useState("");
  const [includePpn, setIncludePpn] = useState(false);
  const [ppnRatePercent, setPpnRatePercent] = useState("11");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [clientError, setClientError] = useState(false);
  const [invoiceDefaults, setInvoiceDefaults] = useState<InvoiceDefaults>(DEFAULT_INVOICE_DEFAULTS);
  const [quickCustomer, setQuickCustomer] = useState<{ id: number; name: string } | null>(null);
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [draftBootstrapped, setDraftBootstrapped] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [issuedInvoice, setIssuedInvoice] = useState<{ id: number; number: string } | null>(null);
  const invoiceDefaultsLoaded = useRef(false);
  const handledCustomerState = useRef<ContactFormState>(undefined);
  const [invoiceDraftBaseline, setInvoiceDraftBaseline] = useState<string | null>(null);
  const issuedInvoiceRef = useRef<HTMLDivElement>(null);
  const validationSummaryRef = useRef<HTMLDivElement>(null);

  const activeCustomers = useMemo(() => {
    const active = customers.filter((customer) => customer.isActive);
    if (quickCustomer && !active.some((customer) => customer.id === quickCustomer.id)) {
      active.push({
        id: quickCustomer.id,
        name: quickCustomer.name,
        email: null,
        phone: null,
        notes: null,
        isActive: true,
      });
    }
    return active;
  }, [customers, quickCustomer]);
  const activeItems = items.filter((item) => item.isActive);
  const activeWarehouses = warehouses.filter((warehouse) => warehouse.isActive);
  const canSellInventory = activeItems.length > 0 && activeWarehouses.length > 0;
  const availableLineSuggestions = useMemo(
    () =>
      lineSuggestions
        .filter(
          (suggestion) =>
            suggestion.currency === currency &&
            Boolean(suggestion.description.trim()) &&
            revenueAccounts.some((account) => account.id === suggestion.revenueAccountId) &&
            (!suggestion.itemId || activeItems.some((item) => item.id === suggestion.itemId)) &&
            (!suggestion.warehouseId || activeWarehouses.some((warehouse) => warehouse.id === suggestion.warehouseId)),
        )
        .slice(0, 8),
    [lineSuggestions, currency, revenueAccounts, activeItems, activeWarehouses],
  );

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

  const invoiceFieldErrors: InvoiceFieldError[] = [];
  if (!activeCustomers.some((customer) => String(customer.id) === customerId)) {
    invoiceFieldErrors.push({ key: "customer", fieldId: "customerId", message: t("invoiceValidation.customer") });
  }
  if (!issueDate) {
    invoiceFieldErrors.push({ key: "issueDate", fieldId: "issueDate", message: t("invoiceValidation.issueDate") });
  }
  if (!dueDate) {
    invoiceFieldErrors.push({ key: "dueDate", fieldId: "dueDate", message: t("invoiceValidation.dueDate") });
  } else if (issueDate && dueDate < issueDate) {
    invoiceFieldErrors.push({
      key: "dueDateAfterIssue",
      fieldId: "dueDate",
      message: t("invoiceValidation.dueDateAfterIssue"),
    });
  }
  if (includePpn) {
    const rate = Number(ppnRatePercent);
    if (!ppnRatePercent.trim() || !Number.isFinite(rate) || rate <= 0 || rate > 100) {
      invoiceFieldErrors.push({ key: "ppnRate", fieldId: "ppnRatePercent", message: t("invoiceValidation.ppnRate") });
    }
  }
  if (effectiveRows.length === 0) {
    invoiceFieldErrors.push({ key: "noLines", fieldId: "invoice-add-line", message: t("invoiceValidation.noLines") });
  } else {
    previewRows.forEach((row, index) => {
      if (!effectiveRows.includes(row)) return;
      const line = index + 1;
      const base = `invoice-line-${row.key}`;
      if (!row.description.trim()) {
        invoiceFieldErrors.push({
          key: `${base}-description`,
          fieldId: `${base}-description`,
          message: t("invoiceValidation.description", { line }),
        });
      }
      if (!Number.isInteger(row.quantityNumber) || row.quantityNumber <= 0) {
        invoiceFieldErrors.push({
          key: `${base}-quantity`,
          fieldId: `${base}-quantity`,
          message: t("invoiceValidation.quantity", { line }),
        });
      }
      if (row.unitPriceCents <= 0) {
        invoiceFieldErrors.push({
          key: `${base}-unitPrice`,
          fieldId: `${base}-unitPrice`,
          message: t("invoiceValidation.unitPrice", { line }),
        });
      }
      if (!row.revenueAccountId) {
        invoiceFieldErrors.push({
          key: `${base}-revenueAccountId`,
          fieldId: `${base}-revenueAccountId`,
          message: t("invoiceValidation.revenueAccount", { line }),
        });
      }
      if (row.sellsInventory && !row.itemId) {
        invoiceFieldErrors.push({
          key: `${base}-itemId`,
          fieldId: `${base}-itemId`,
          message: t("invoiceValidation.item", { line }),
        });
      }
      if (row.sellsInventory && !row.warehouseId) {
        invoiceFieldErrors.push({
          key: `${base}-warehouseId`,
          fieldId: `${base}-warehouseId`,
          message: t("invoiceValidation.warehouse", { line }),
        });
      }
    });
  }
  const canReview = invoiceFieldErrors.length === 0;
  const invoiceErrorFieldIds = new Set(invoiceFieldErrors.map((error) => error.fieldId));
  function invoiceFieldInvalid(fieldId: string) {
    return invoiceErrorFieldIds.has(fieldId);
  }
  function invoiceFieldErrorClass(fieldId: string) {
    return invoiceFieldInvalid(fieldId) ? "border-destructive/70 ring-1 ring-destructive/20" : "";
  }

  const lastHandledState = useRef<InvoiceFormState>(undefined);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (invoiceDefaultsLoaded.current) return;
    invoiceDefaultsLoaded.current = true;
    const saved = readInvoiceDefaults(new Set(revenueAccounts.map((account) => account.id)));
    setInvoiceDraftBaseline(invoiceDraftSignature(cleanInvoiceDraftData(saved, issueDate)));
    setInvoiceDefaults(saved);
    setCurrency(saved.currency);
    setIncludePpn(saved.includePpn);
    setPpnRatePercent(saved.ppnRatePercent);
    setPaymentTermDays(saved.paymentTermDays);
    setDueDate(addDaysIso(issueDate, saved.paymentTermDays));
    if (saved.revenueAccountId) {
      setRows((prev) =>
        prev.map((row) => (row.revenueAccountId ? row : { ...row, revenueAccountId: saved.revenueAccountId })),
      );
    }
  }, [issueDate, revenueAccounts]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      const nextDefaults: InvoiceDefaults = {
        paymentTermDays: paymentTermDays ?? daysBetweenIso(issueDate, dueDate) ?? invoiceDefaults.paymentTermDays,
        currency: CURRENCY_CODES.has(currency) ? currency : "IDR",
        includePpn,
        ppnRatePercent,
        revenueAccountId: rows.find((row) => row.revenueAccountId)?.revenueAccountId ?? invoiceDefaults.revenueAccountId,
      };
      writeInvoiceDefaults(nextDefaults);
      setInvoiceDefaults(nextDefaults);
      const today = todayIso();
      const freshRow = { ...newRow(), revenueAccountId: nextDefaults.revenueAccountId };
      setRows([freshRow]);
      setCustomerId("");
      setQuickCustomer(null);
      setIssueDate(today);
      setDueDate(addDaysIso(today, nextDefaults.paymentTermDays));
      setPaymentTermDays(nextDefaults.paymentTermDays);
      setCurrency(nextDefaults.currency);
      setRateDate(today);
      setMemo("");
      setIncludePpn(nextDefaults.includePpn);
      setPpnRatePercent(nextDefaults.ppnRatePercent);
      setReviewOpen(false);
      setClientError(false);
      setDraftRestored(false);
      clearInvoiceDraft();
      setInvoiceDraftBaseline(invoiceDraftSignature(cleanInvoiceDraftData(nextDefaults, today)));
      setIssuedInvoice(
        state.createdInvoiceId
          ? { id: state.createdInvoiceId, number: state.createdInvoiceNumber ?? "" }
          : null,
      );
    }
  }, [state, invoiceDefaults, includePpn, paymentTermDays, currency, ppnRatePercent, rows, issueDate, dueDate]);

  useEffect(() => {
    if (customerState?.success && customerState !== handledCustomerState.current) {
      handledCustomerState.current = customerState;
      if (customerState.createdCustomerId) {
        setQuickCustomer({ id: customerState.createdCustomerId, name: newCustomerName.trim() });
        setCustomerId(String(customerState.createdCustomerId));
        setCustomerDrawerOpen(false);
        setNewCustomerName("");
        router.refresh();
      }
    }
  }, [customerState, newCustomerName, router]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function clearFeedback() {
    setIssuedInvoice(null);
  }

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    clearFeedback();
  }

  function addRow() {
    setRows((prev) => [...prev, { ...newRow(), revenueAccountId: invoiceDefaults.revenueAccountId }]);
    clearFeedback();
  }

  function removeRow(key: number) {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((row) => row.key !== key)));
    clearFeedback();
  }

  function choosePaymentTerm(days: number) {
    setPaymentTermDays(days);
    setDueDate(addDaysIso(issueDate, days));
    clearFeedback();
  }

  function discardInvoiceDraft() {
    if (!window.confirm(t("draft.discardConfirm"))) return;
    const today = todayIso();
    clearInvoiceDraft();
    setInvoiceDraftBaseline(invoiceDraftSignature(cleanInvoiceDraftData(invoiceDefaults, today)));
    setRows([{ ...newRow(), revenueAccountId: invoiceDefaults.revenueAccountId }]);
    setCustomerId("");
    setQuickCustomer(null);
    setCustomerDrawerOpen(false);
    setNewCustomerName("");
    setIssueDate(today);
    setDueDate(addDaysIso(today, invoiceDefaults.paymentTermDays));
    setPaymentTermDays(invoiceDefaults.paymentTermDays);
    setCurrency(invoiceDefaults.currency);
    setRateDate(today);
    setMemo("");
    setIncludePpn(invoiceDefaults.includePpn);
    setPpnRatePercent(invoiceDefaults.ppnRatePercent);
    setReviewOpen(false);
    setClientError(false);
    setDraftRestored(false);
    setIssuedInvoice(null);
  }

  function startAnotherInvoice() {
    setIssuedInvoice(null);
    setReviewOpen(false);
    setClientError(false);
    window.setTimeout(() => {
      const customer = document.getElementById("customerId");
      customer?.scrollIntoView({ behavior: "smooth", block: "center" });
      customer?.focus({ preventScroll: true });
    }, 0);
  }

  function applyLineSuggestion(suggestion: InvoiceLineSuggestion) {
    const revenueAccount = revenueAccounts.find((account) => account.id === suggestion.revenueAccountId);
    if (!revenueAccount) return;
    const sellsInventory = Boolean(
      suggestion.itemId &&
        suggestion.warehouseId &&
        activeItems.some((item) => item.id === suggestion.itemId) &&
        activeWarehouses.some((warehouse) => warehouse.id === suggestion.warehouseId),
    );
    const patch: Partial<Row> = {
      description: suggestion.description,
      quantity: String(suggestion.quantity > 0 ? suggestion.quantity : 1),
      unitPrice: amountInputFromCents(suggestion.unitPriceCents),
      revenueAccountId: String(revenueAccount.id),
      sellsInventory,
      itemId: sellsInventory ? String(suggestion.itemId) : "",
      warehouseId: sellsInventory ? String(suggestion.warehouseId) : "",
    };
    setRows((prev) => {
      const blank = prev.find(
        (row) =>
          !row.description.trim() &&
          !row.unitPrice.trim() &&
          !row.revenueAccountId &&
          !row.sellsInventory &&
          !row.itemId &&
          !row.warehouseId,
      );
      if (blank) return prev.map((row) => (row.key === blank.key ? { ...row, ...patch } : row));
      return [...prev, { ...newRow(), ...patch }];
    });
    clearFeedback();
  }

  function openReview() {
    if (!canReview) {
      setClientError(true);
      window.setTimeout(() => {
        validationSummaryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 0);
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
  const invoiceDraftData = useMemo<InvoiceDraftData>(
    () => ({
      rows: rows.map((row) => ({
        description: row.description,
        quantity: row.quantity,
        unitPrice: row.unitPrice,
        revenueAccountId: row.revenueAccountId,
        sellsInventory: row.sellsInventory,
        itemId: row.itemId,
        warehouseId: row.warehouseId,
      })),
      customerId,
      issueDate,
      dueDate,
      paymentTermDays,
      currency,
      rateDate,
      memo,
      includePpn,
      ppnRatePercent,
      customerName: selectedCustomer?.name ?? "",
      totalCents,
    }),
    [
      rows,
      customerId,
      issueDate,
      dueDate,
      paymentTermDays,
      currency,
      rateDate,
      memo,
      includePpn,
      ppnRatePercent,
      selectedCustomer?.name,
      totalCents,
    ],
  );
  const invoiceDraftStateSignature = invoiceDraftSignature(invoiceDraftData);
  const invoiceDraftDirty =
    draftBootstrapped &&
    invoiceDraftBaseline !== null &&
    invoiceDraftStateSignature !== invoiceDraftBaseline;

  useDraftLeaveGuard(invoiceDraftDirty, t("draft.leaveConfirm"));

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (draftBootstrapped) return;
    const draft = readInvoiceDraft();
    if (draft) {
      const restoredRows = draft.rows.map((row) => {
        const hasRevenueAccount =
          !row.revenueAccountId || revenueAccounts.some((account) => String(account.id) === row.revenueAccountId);
        const hasItem = !row.itemId || items.some((item) => item.isActive && String(item.id) === row.itemId);
        const hasWarehouse =
          !row.warehouseId || warehouses.some((warehouse) => warehouse.isActive && String(warehouse.id) === row.warehouseId);
        const sellsInventory = row.sellsInventory && hasItem && hasWarehouse;
        return {
          ...row,
          key: ++rowKeySeq,
          revenueAccountId: hasRevenueAccount ? row.revenueAccountId : "",
          sellsInventory,
          itemId: sellsInventory ? row.itemId : "",
          warehouseId: sellsInventory ? row.warehouseId : "",
        };
      });
      const restoredIssueDate = draft.issueDate || todayIso();
      setRows(restoredRows);
      setCustomerId(
        customers.some((customer) => customer.isActive && String(customer.id) === draft.customerId)
          ? draft.customerId
          : "",
      );
      setIssueDate(restoredIssueDate);
      setDueDate(draft.dueDate || addDaysIso(restoredIssueDate, draft.paymentTermDays ?? invoiceDefaults.paymentTermDays));
      setPaymentTermDays(draft.paymentTermDays);
      setCurrency(CURRENCY_CODES.has(draft.currency) ? draft.currency : invoiceDefaults.currency);
      setRateDate(draft.rateDate || todayIso());
      setMemo(draft.memo);
      setIncludePpn(draft.includePpn);
      setPpnRatePercent(draft.ppnRatePercent || invoiceDefaults.ppnRatePercent);
      setDraftRestored(true);
      setIssuedInvoice(null);
    }
    setDraftBootstrapped(true);
  }, [draftBootstrapped, customers, items, warehouses, revenueAccounts, invoiceDefaults]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!draftBootstrapped) return;
    const timer = window.setTimeout(() => {
      if (invoiceDraftDirty) writeInvoiceDraft(invoiceDraftData);
      else clearInvoiceDraft();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [draftBootstrapped, invoiceDraftDirty, invoiceDraftData]);

  useEffect(() => {
    if (!issuedInvoice) return;
    const timer = window.setTimeout(() => {
      issuedInvoiceRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [issuedInvoice]);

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

        {(draftRestored || invoiceDraftDirty) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-background/35 px-4 py-2.5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Save className="size-3.5 text-primary" aria-hidden />
              {draftRestored ? t("draft.restored") : t("draft.autosaved")}
            </span>
            <button
              type="button"
              onClick={discardInvoiceDraft}
              className="font-medium text-primary underline-offset-4 transition-colors hover:underline"
            >
              {t("draft.discard")}
            </button>
          </div>
        )}

        {issuedInvoice && state?.success && (
          <div
            ref={issuedInvoiceRef}
            role="status"
            className="rounded-2xl border border-status-positive-fg/20 bg-status-positive-bg px-4 py-3 text-status-positive-fg"
          >
            <div className="flex items-start gap-2">
              <FileText className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div>
                <p className="text-sm font-medium">{state.success}</p>
                {issuedInvoice.number && (
                  <p className="mt-0.5 text-xs opacity-80">
                    {t("invoiceFlow.next.issued", { number: issuedInvoice.number })}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onViewInvoice?.(issuedInvoice.id, false)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-card px-3 text-xs font-medium text-foreground ring-1 ring-inset ring-border transition-colors hover:bg-muted"
              >
                <FileText className="size-3.5" aria-hidden />
                {t("invoiceFlow.next.view")}
              </button>
              <button
                type="button"
                onClick={() => onViewInvoice?.(issuedInvoice.id, true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-card px-3 text-xs font-medium text-foreground ring-1 ring-inset ring-border transition-colors hover:bg-muted"
              >
                <ReceiptText className="size-3.5" aria-hidden />
                {t("invoiceFlow.next.payment")}
              </button>
              <button
                type="button"
                onClick={startAnotherInvoice}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-card px-3 text-xs font-medium text-foreground ring-1 ring-inset ring-border transition-colors hover:bg-muted"
              >
                <Plus className="size-3.5" aria-hidden />
                {t("invoiceFlow.next.new")}
              </button>
            </div>
          </div>
        )}

        {clientError && invoiceFieldErrors.length > 0 && (
          <div
            ref={validationSummaryRef}
            role="alert"
            className="rounded-2xl border border-status-critical-fg/20 bg-status-critical-bg px-4 py-3 text-status-critical-fg"
          >
            <div className="flex items-start gap-2">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-medium">{t("invoiceValidation.title")}</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] leading-relaxed">
                  {invoiceFieldErrors.map((error) => (
                    <li key={error.key}>
                      <a
                        href={`#${error.fieldId}`}
                        onClick={(event) => {
                          event.preventDefault();
                          focusInvoiceField(error.fieldId);
                        }}
                        className="underline decoration-current/30 underline-offset-2 transition-colors hover:decoration-current"
                      >
                        {error.message}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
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
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="customerId">{t("acctSales.field.customer")}</Label>
                    <button
                      type="button"
                      onClick={() => setCustomerDrawerOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 transition-colors hover:underline"
                    >
                      <UserPlus className="size-3.5" aria-hidden />
                      {t("invoiceFlow.newCustomer")}
                    </button>
                  </div>
                  <Select
                    id="customerId"
                    name="customerId"
                    required
                    aria-invalid={invoiceFieldInvalid("customerId") || undefined}
                    value={customerId}
                    onChange={(event) => {
                      setCustomerId(event.target.value);
                      clearFeedback();
                    }}
                    className={`h-10 rounded-xl bg-background/55 ${invoiceFieldErrorClass("customerId")}`}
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
                      const nextIssueDate = event.target.value;
                      setIssueDate(nextIssueDate);
                      if (paymentTermDays !== null) setDueDate(addDaysIso(nextIssueDate, paymentTermDays));
                      clearFeedback();
                    }}
                    required
                    aria-invalid={invoiceFieldInvalid("issueDate") || undefined}
                    className={`h-10 rounded-xl bg-background/55 ${invoiceFieldErrorClass("issueDate")}`}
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
                      setPaymentTermDays(null);
                      clearFeedback();
                    }}
                    required
                    aria-invalid={invoiceFieldInvalid("dueDate") || undefined}
                    className={`h-10 rounded-xl bg-background/55 ${invoiceFieldErrorClass("dueDate")}`}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-muted-foreground">{t("invoiceFlow.termLabel")}</span>
                    {PAYMENT_TERM_OPTIONS.map((days) => (
                      <button
                        key={days}
                        type="button"
                        aria-pressed={paymentTermDays === days}
                        onClick={() => choosePaymentTerm(days)}
                        className={`h-6 rounded-full border px-2 text-[10px] font-medium transition-colors ${
                          paymentTermDays === days
                            ? "border-primary/30 bg-primary/10 text-primary"
                            : "border-border/70 bg-background/45 text-muted-foreground hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        {t("invoiceFlow.termDays", { days })}
                      </button>
                    ))}
                    {paymentTermDays === null && (
                      <span className="text-[10px] text-muted-foreground">{t("invoiceFlow.customDueDate")}</span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">{t("invoiceFlow.dueDateHint")}</p>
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
                    <p className="text-[11px] leading-relaxed text-muted-foreground">{t("invoiceFlow.rateHint")}</p>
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

              {availableLineSuggestions.length > 0 && (
                <div className="mt-4 rounded-2xl border border-border/60 bg-background/35 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">{t("invoiceFlow.suggestions")}</p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">
                    {t("invoiceFlow.suggestionsHint")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {availableLineSuggestions.map((suggestion) => (
                      <button
                        key={suggestion.key}
                        type="button"
                        onClick={() => applyLineSuggestion(suggestion)}
                        aria-label={t("invoiceFlow.suggestionAdd", {
                          description: suggestion.description,
                          price: formatInvoiceMoney(suggestion.unitPriceCents),
                        })}
                        className="inline-flex max-w-full items-center gap-2 rounded-full border border-border/70 bg-background/55 px-3 py-1.5 text-[11px] transition-colors hover:bg-muted"
                      >
                        <span className="max-w-[14rem] truncate font-medium">{suggestion.description}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {formatInvoiceMoney(suggestion.unitPriceCents)}
                        </span>
                        <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] tabular-nums text-muted-foreground">
                          {t("invoiceFlow.usedCount", { count: suggestion.usageCount })}
                        </span>
                        {suggestion.itemId && (
                          <span className="shrink-0 rounded-full bg-secondary/10 px-1.5 py-0.5 text-[9px] font-medium text-secondary">
                            {t("invoiceFlow.stockItem")}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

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
                        id={`invoice-line-${row.key}-description`}
                        name="lineDescription"
                        aria-label={t("acctSales.field.description")}
                        aria-invalid={invoiceFieldInvalid(`invoice-line-${row.key}-description`) || undefined}
                        placeholder={t("acctSales.placeholder.invoiceLine")}
                        value={row.description}
                        onChange={(event) => updateRow(row.key, { description: event.target.value })}
                        className={`h-10 rounded-xl bg-background/55 ${invoiceFieldErrorClass(`invoice-line-${row.key}-description`)}`}
                      />
                      <Input
                        id={`invoice-line-${row.key}-quantity`}
                        name="lineQuantity"
                        aria-label={t("acctSales.field.qty")}
                        aria-invalid={invoiceFieldInvalid(`invoice-line-${row.key}-quantity`) || undefined}
                        inputMode="numeric"
                        placeholder="1"
                        value={row.quantity}
                        onChange={(event) => updateRow(row.key, { quantity: event.target.value })}
                        className={`h-10 rounded-xl bg-background/55 text-right tabular-nums ${invoiceFieldErrorClass(`invoice-line-${row.key}-quantity`)}`}
                      />
                      <div className="relative">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-medium text-muted-foreground">
                          {selectedCurrency === "IDR" ? "Rp" : selectedCurrency}
                        </span>
                        <Input
                          id={`invoice-line-${row.key}-unitPrice`}
                          name="lineUnitPrice"
                          aria-label={t("acctSales.field.unitPrice")}
                          aria-invalid={invoiceFieldInvalid(`invoice-line-${row.key}-unitPrice`) || undefined}
                          inputMode="decimal"
                          placeholder="0"
                          value={row.unitPrice}
                          onChange={(event) => updateRow(row.key, { unitPrice: event.target.value })}
                          className={`h-10 rounded-xl bg-background/55 pl-10 text-right tabular-nums ${invoiceFieldErrorClass(`invoice-line-${row.key}-unitPrice`)}`}
                        />
                      </div>
                      <Select
                        id={`invoice-line-${row.key}-revenueAccountId`}
                        name="lineRevenueAccountId"
                        required
                        aria-label={t("acctSales.field.revenueAccount")}
                        aria-invalid={invoiceFieldInvalid(`invoice-line-${row.key}-revenueAccountId`) || undefined}
                        value={row.revenueAccountId}
                        onChange={(event) => updateRow(row.key, { revenueAccountId: event.target.value })}
                        className={`h-10 rounded-xl bg-background/55 ${invoiceFieldErrorClass(`invoice-line-${row.key}-revenueAccountId`)}`}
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
                              id={`invoice-line-${row.key}-itemId`}
                              aria-label={t("acctSales.placeholder.item")}
                              aria-invalid={invoiceFieldInvalid(`invoice-line-${row.key}-itemId`) || undefined}
                              value={row.itemId}
                              onChange={(event) => updateRow(row.key, { itemId: event.target.value })}
                              className={`h-8 w-auto max-w-full text-xs ${invoiceFieldErrorClass(`invoice-line-${row.key}-itemId`)}`}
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
                              id={`invoice-line-${row.key}-warehouseId`}
                              aria-label={t("acctSales.placeholder.warehouse")}
                              aria-invalid={invoiceFieldInvalid(`invoice-line-${row.key}-warehouseId`) || undefined}
                              value={row.warehouseId}
                              onChange={(event) => updateRow(row.key, { warehouseId: event.target.value })}
                              className={`h-8 w-auto max-w-full text-xs ${invoiceFieldErrorClass(`invoice-line-${row.key}-warehouseId`)}`}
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
                        id="invoice-add-line"
                        onClick={addRow}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full border border-border/80 bg-background/35 px-3 text-xs font-medium text-primary transition-colors hover:bg-muted"
              >
                <Plus className="size-3.5" aria-hidden />
                {t("je.addLine")}
              </button>
            </section>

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
                      aria-invalid={invoiceFieldInvalid("ppnRatePercent") || undefined}
                      value={ppnRatePercent}
                      onChange={(event) => setPpnRatePercent(event.target.value)}
                      inputMode="decimal"
                      className={`h-8 w-16 rounded-lg text-right tabular-nums ${invoiceFieldErrorClass("ppnRatePercent")}`}
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </div>
              )}
              <p className="-mt-1 text-[10.5px] leading-relaxed text-muted-foreground">{t("invoiceFlow.ppnHint")}</p>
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

      <SideDrawer
        open={customerDrawerOpen}
        onClose={() => setCustomerDrawerOpen(false)}
        eyebrow={t("invoiceFlow.newCustomerEyebrow")}
        title={t("invoiceFlow.newCustomerTitle")}
        description={t("invoiceFlow.newCustomerDescription")}
        closeLabel={t("journalList.close")}
        footer={
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              className="h-10 flex-1 rounded-xl"
              onClick={() => setCustomerDrawerOpen(false)}
            >
              {t("journalFlow.back")}
            </Button>
            <button
              type="submit"
              form={customerFormId}
              disabled={customerPending}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {customerPending ? t("invoiceFlow.newCustomerSaving") : t("invoiceFlow.newCustomerSave")}
              {!customerPending && <ArrowRight className="size-4" aria-hidden />}
            </button>
          </div>
        }
      >
        <form id={customerFormId} action={customerFormAction} className="flex flex-col gap-4">
          {customerState?.error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-status-critical-fg/20 bg-status-critical-bg px-4 py-3 text-sm text-status-critical-fg"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {customerState.error}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="invoice-new-customer-name">{t("acctSales.field.name")}</Label>
              <Input
                id="invoice-new-customer-name"
                name="name"
                required
                value={newCustomerName}
                onChange={(event) => setNewCustomerName(event.target.value)}
                placeholder={t("acctSales.field.name")}
                className="h-10 rounded-xl bg-background/55"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invoice-new-customer-email">{t("acctSales.field.email")}</Label>
              <Input
                id="invoice-new-customer-email"
                name="email"
                type="email"
                placeholder={t("acctSales.placeholder.optional")}
                className="h-10 rounded-xl bg-background/55"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invoice-new-customer-phone">{t("acctSales.field.phone")}</Label>
              <Input
                id="invoice-new-customer-phone"
                name="phone"
                placeholder={t("acctSales.placeholder.optional")}
                className="h-10 rounded-xl bg-background/55"
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="invoice-new-customer-notes">{t("acctSales.field.notes")}</Label>
              <Input
                id="invoice-new-customer-notes"
                name="notes"
                placeholder={t("acctSales.placeholder.optional")}
                className="h-10 rounded-xl bg-background/55"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invoice-new-customer-npwp" className="text-xs text-muted-foreground">
                {t("acctSales.contact.npwpLabel")}
              </Label>
              <Input
                id="invoice-new-customer-npwp"
                name="npwp"
                placeholder={t("acctSales.placeholder.npwp")}
                className="h-9 text-xs"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invoice-new-customer-nik" className="text-xs text-muted-foreground">
                {t("acctSales.contact.nikLabel")}
              </Label>
              <Input
                id="invoice-new-customer-nik"
                name="nik"
                placeholder={t("acctSales.placeholder.nik")}
                className="h-9 text-xs"
              />
            </div>
          </div>
        </form>
      </SideDrawer>
    </>
  );
}
