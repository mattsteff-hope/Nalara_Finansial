"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, BookmarkCheck, ReceiptText, Search, X } from "lucide-react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage, type Lang } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import {
  recordInvoicePaymentAction,
  sendInvoiceReminderAction,
  voidInvoiceAction,
  type InvoiceFormState,
} from "./invoices-actions";
import type { RevenueAccountOption } from "./invoice-form";
import { useCanApprove } from "./role-context";
import { AttachmentsPanel } from "./attachments-panel";
import { DocumentPdfPanel } from "./document-pdf-panel";
import { StampDutyBadge, StampDutyPanel } from "./stamp-duty-panel";
import { EfakturPanel, type EfakturRow } from "./efaktur-panel";
import { QrisPanel, type PaymentRequestRow } from "./qris-panel";

export type InvoiceLineRow = {
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  accountCode: string;
  accountName: string;
  revenueAccountId: number;
  itemId: number | null;
  warehouseId: number | null;
};

export type InvoicePaymentRow = {
  id: number;
  paymentDate: string;
  amountCents: number;
  accountCode: string;
  accountName: string;
};

export type InvoiceRow = {
  id: number;
  invoiceNumber: string;
  customerName: string;
  customerEmail: string | null;
  issueDate: string;
  dueDate: string;
  memo: string | null;
  subtotalCents: number;
  ppnCents: number;
  totalCents: number;
  status: string;
  lines: InvoiceLineRow[];
  payments: InvoicePaymentRow[];
  currency: string;
  foreignTotalCents: number | null;
  // Phase 17: total already allocated from credit notes — counts toward
  // "paid" the same way a cash payment does, see src/lib/ar.ts.
  creditedCents: number;
  // Phase 20: this invoice's e-Faktur document chain (0, 1, or more —
  // Faktur Pengganti replacement history), newest last as returned by
  // the query; EfakturPanel resorts newest-first for display.
  efaktur: EfakturRow[];
  // Phase 20: QRIS payment requests created for this invoice — usually
  // 0 or 1 active (Pending) one at a time, plus any past Paid/Expired/
  // Cancelled history.
  paymentRequests: PaymentRequestRow[];
  // Task #132: Bea Meterai (stamp duty) manual acknowledgement — see
  // src/lib/bea-meterai.ts for whether it's actually required (derived
  // from totalCents, not stored).
  stampDutyStamped: boolean;
  stampDutyStampedAt: string | null;
};

const STATUS_STYLE: Record<string, string> = {
  Unpaid: "bg-muted text-muted-foreground",
  PartiallyPaid: "bg-status-warning-bg text-status-warning-fg",
  Paid: "bg-status-positive-bg text-status-positive-fg",
  Voided: "bg-destructive/10 text-destructive",
  Overdue: "bg-destructive/15 text-destructive",
};

const STATUS_KEYS: Record<string, string> = {
  Unpaid: "acctSales.invoice.status.Unpaid",
  PartiallyPaid: "acctSales.invoice.status.PartiallyPaid",
  Paid: "acctSales.invoice.status.Paid",
  Voided: "acctSales.invoice.status.Voided",
  Overdue: "acctSales.invoice.status.Overdue",
};

function displayStatus(invoice: InvoiceRow): string {
  if (invoice.status === "Unpaid" || invoice.status === "PartiallyPaid") {
    const today = new Date().toISOString().slice(0, 10);
    if (invoice.dueDate < today) return "Overdue";
  }
  return invoice.status;
}

function amountInputFromCents(cents: number) {
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, "0")}`;
}

type InvoiceStatusFilter = "all" | "open" | "overdue" | "paid" | "voided";
type InvoiceSavedView = { id: string; name: string; query: string; status: InvoiceStatusFilter };
const INVOICE_VIEWS_KEY = "nalara.invoice-list.views.v1";
export type InvoiceFocusRequest = { id: number; pay: boolean; token: number };

/** Newest-first invoice list — status badges, expandable line items and
 * payment history, a record-payment form for anything not Paid/Voided,
 * and a void action for anything with no payments recorded. */
export function InvoicesTable({
  invoices,
  depositAccounts,
  focusInvoice = null,
  initialQuery = "",
}: {
  invoices: InvoiceRow[];
  depositAccounts: RevenueAccountOption[];
  focusInvoice?: InvoiceFocusRequest | null;
  initialQuery?: string;
}) {
  const { t } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<InvoiceStatusFilter>("all");
  const [savedViews, setSavedViews] = useState<InvoiceSavedView[]>([]);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [viewName, setViewName] = useState("");
  const [viewsLoaded, setViewsLoaded] = useState(false);
  const [bulkReminderState, bulkReminderAction, bulkReminderPending] = useActionState(
    sendInvoiceReminderAction,
    undefined,
  );

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!focusInvoice) return;
    setQuery("");
    setStatusFilter("all");
  }, [focusInvoice]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(INVOICE_VIEWS_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((view): view is InvoiceSavedView => {
          if (!view || typeof view !== "object") return false;
          const candidate = view as Partial<InvoiceSavedView>;
          return (
            typeof candidate.id === "string" &&
            typeof candidate.name === "string" &&
            typeof candidate.query === "string" &&
            ["all", "open", "overdue", "paid", "voided"].includes(candidate.status ?? "")
          );
        });
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSavedViews(valid.slice(-8));
      }
    } catch {
      // Storage disabled or malformed: saved views are optional.
    }
    setViewsLoaded(true);
  }, []);

  function persistViews(next: InvoiceSavedView[]) {
    setSavedViews(next);
    try {
      window.localStorage.setItem(INVOICE_VIEWS_KEY, JSON.stringify(next));
    } catch {
      // Views still work for this session without storage.
    }
  }

  function saveCurrentView() {
    const name = viewName.trim();
    if (!name) return;
    const view: InvoiceSavedView = {
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`,
      name: name.slice(0, 40),
      query: query.trim(),
      status: statusFilter,
    };
    persistViews([...savedViews, view].slice(-8));
    setViewName("");
    setShowSaveForm(false);
  }

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
  }

  const filteredInvoices = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return invoices.filter((invoice) => {
      const status = displayStatus(invoice);
      if (statusFilter === "open" && !["Unpaid", "PartiallyPaid", "Overdue"].includes(status)) return false;
      if (statusFilter === "overdue" && status !== "Overdue") return false;
      if (statusFilter === "paid" && status !== "Paid") return false;
      if (statusFilter === "voided" && status !== "Voided") return false;
      if (!needle) return true;
      const haystack = [
        invoice.invoiceNumber,
        invoice.customerName,
        invoice.memo ?? "",
        invoice.status,
        invoice.status in STATUS_KEYS ? t(STATUS_KEYS[invoice.status]!) : invoice.status,
        ...invoice.lines.flatMap((line) => [line.description, line.accountCode, line.accountName]),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [invoices, query, statusFilter, t]);

  if (invoices.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-[1.25rem] border border-dashed border-border/80 bg-muted/15 px-6 py-10 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
          <ReceiptText className="size-5" aria-hidden />
        </span>
        <p className="mt-3 max-w-sm text-sm text-muted-foreground">{t("acctSales.invoice.empty")}</p>
      </div>
    );
  }

  const hasFilters = query.trim().length > 0 || statusFilter !== "all";
  const activeSavedView = savedViews.find((view) => view.query === query.trim() && view.status === statusFilter);
  const overdueInvoices = invoices.filter((invoice) => displayStatus(invoice) === "Overdue");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[210px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("invoiceList.searchPlaceholder")}
            aria-label={t("invoiceList.searchPlaceholder")}
            className="h-10 w-full rounded-xl border border-border/80 bg-background/50 pl-9 pr-3 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div className="inline-flex h-10 items-center rounded-xl border border-border/70 bg-muted/40 p-0.5" role="group" aria-label={t("invoiceList.filterLabel")}>
          {(
            [
              ["all", "invoiceList.filter.all"],
              ["open", "invoiceList.filter.open"],
              ["overdue", "invoiceList.filter.overdue"],
              ["paid", "invoiceList.filter.paid"],
              ["voided", "invoiceList.filter.voided"],
            ] as const
          ).map(([value, labelKey]) => (
            <button
              key={value}
              type="button"
              aria-pressed={statusFilter === value}
              onClick={() => setStatusFilter(value)}
              className={`h-8 rounded-[0.65rem] px-2.5 text-xs font-medium transition-colors ${
                statusFilter === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>
      </div>

      {overdueInvoices.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-status-warning-fg/20 bg-status-warning-bg/70 px-3 py-3 text-status-warning-fg">
          <div className="min-w-0">
            <p className="text-xs font-semibold">
              {t("invoiceList.overdueReminder.title", { count: overdueInvoices.length })}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed opacity-80">
              {t("invoiceList.overdueReminder.hint")}
            </p>
          </div>
          <form
            action={bulkReminderAction}
            onSubmit={(event) => {
              if (!window.confirm(t("invoiceList.overdueReminder.confirm", { count: overdueInvoices.length }))) {
                event.preventDefault();
              }
            }}
            className="flex flex-col items-end gap-1"
          >
            {overdueInvoices.map((invoice) => (
              <input key={invoice.id} type="hidden" name="invoiceId" value={invoice.id} />
            ))}
            <button
              type="submit"
              disabled={bulkReminderPending}
              className="inline-flex h-8 items-center rounded-lg border border-border/80 bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
            >
              {bulkReminderPending ? t("acctSales.reminder.sending") : t("invoiceList.overdueReminder.sendAll")}
            </button>
            {bulkReminderState?.error && (
              <p role="alert" className="max-w-[300px] text-right text-[11px]">
                {bulkReminderState.error}
              </p>
            )}
            {bulkReminderState?.success && (
              <p role="status" className="max-w-[300px] text-right text-[11px]">
                {bulkReminderState.success}
                {bulkReminderState.skippedCount
                  ? ` ${t("acctSales.reminder.skipped", { count: bulkReminderState.skippedCount })}`
                  : ""}
              </p>
            )}
          </form>
        </div>
      )}

      {(savedViews.length > 0 || showSaveForm) && (
        <div className="flex flex-wrap items-center gap-2">
          {savedViews.map((view) => {
            const active = activeSavedView?.id === view.id;
            return (
              <span
                key={view.id}
                className={`inline-flex h-8 items-center gap-1 rounded-full border px-1 text-xs transition-colors ${
                  active ? "border-primary/40 bg-primary/10 text-primary" : "border-border/70 bg-background/35 text-muted-foreground"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setQuery(view.query);
                    setStatusFilter(view.status);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full py-1 pl-2 pr-1 hover:text-foreground"
                >
                  {active ? <BookmarkCheck className="size-3.5" aria-hidden /> : <Bookmark className="size-3.5" aria-hidden />}
                  {view.name}
                </button>
                <button
                  type="button"
                  onClick={() => persistViews(savedViews.filter((saved) => saved.id !== view.id))}
                  aria-label={t("invoiceList.removeView", { name: view.name })}
                  className="inline-flex size-6 items-center justify-center rounded-full transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            );
          })}
          {showSaveForm && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                saveCurrentView();
              }}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-border/70 bg-background/35 pl-2 pr-1"
            >
              <input
                value={viewName}
                onChange={(event) => setViewName(event.target.value)}
                maxLength={40}
                placeholder={t("invoiceList.viewNamePlaceholder")}
                aria-label={t("invoiceList.viewNamePlaceholder")}
                className="h-6 w-36 bg-transparent px-1 text-xs text-foreground outline-none placeholder:text-muted-foreground"
              />
              <button type="submit" className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground">
                {t("invoiceList.save")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSaveForm(false);
                  setViewName("");
                }}
                className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label={t("invoiceList.cancel")}
              >
                <X className="size-3" aria-hidden />
              </button>
            </form>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{t("invoiceList.count", { shown: filteredInvoices.length, total: invoices.length })}</span>
        <div className="flex items-center gap-3">
          {!showSaveForm && (
            <button
              type="button"
              onClick={() => setShowSaveForm(true)}
              disabled={!viewsLoaded}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 transition-colors hover:underline disabled:opacity-50"
            >
              <Bookmark className="size-3.5" aria-hidden />
              {t("invoiceList.saveView")}
            </button>
          )}
          {hasFilters && (
            <button type="button" onClick={resetFilters} className="text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">
              {t("invoiceList.reset")}
            </button>
          )}
        </div>
      </div>

      {filteredInvoices.length === 0 ? (
        <div className="flex flex-col items-center rounded-[1.25rem] border border-dashed border-border/80 bg-muted/15 px-6 py-9 text-center">
          <p className="text-sm text-muted-foreground">{t("invoiceList.emptyFilter")}</p>
          <button type="button" onClick={resetFilters} className="mt-2 text-xs font-medium text-primary hover:underline">
            {t("invoiceList.reset")}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredInvoices.map((invoice) => (
            <InvoiceCard
              key={invoice.id}
              invoice={invoice}
              depositAccounts={depositAccounts}
              focus={focusInvoice?.id === invoice.id ? focusInvoice : null}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function InvoiceCard({
  invoice,
  depositAccounts,
  focus,
}: {
  invoice: InvoiceRow;
  depositAccounts: RevenueAccountOption[];
  focus?: InvoiceFocusRequest | null;
}) {
  const { lang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [quickAction, setQuickAction] = useState<"payment" | "full" | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const paidCents = invoice.payments.reduce((sum, p) => sum + p.amountCents, 0) + invoice.creditedCents;
  const remainingCents = invoice.totalCents - paidCents;
  const status = displayStatus(invoice);
  const statusLabel = STATUS_KEYS[status] ? t(STATUS_KEYS[status]) : status;
  const canApprove = useCanApprove();
  const canPay = invoice.status !== "Voided" && invoice.status !== "Paid";
  const canVoid = canApprove && invoice.status !== "Voided" && invoice.payments.length === 0;

  useEffect(() => {
    if (!focus) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(true);
    const timer = window.setTimeout(() => {
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focus, invoice.id]);

  useEffect(() => {
    if (!open || !focus?.pay) return;
    const timer = window.setTimeout(() => {
      cardRef.current
        ?.querySelector<HTMLInputElement>(`#pay-amount-${invoice.id}`)
        ?.focus({ preventScroll: true });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [open, focus, invoice.id]);

  return (
    <div
      ref={cardRef}
      className={`rounded-lg border p-3 ${
        invoice.status === "Voided" ? "border-border/60 bg-muted/20 opacity-70" : "border-border"
      } ${focus ? "ring-2 ring-primary/25" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen((o) => !o);
            }
          }}
          className="cursor-pointer rounded text-left transition-opacity hover:opacity-70 active:opacity-50"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{invoice.invoiceNumber}</span>
            <span className="text-sm text-muted-foreground">{invoice.customerName}</span>
            <Badge className={STATUS_STYLE[status] ?? ""}>{statusLabel}</Badge>
            <StampDutyBadge totalCents={invoice.totalCents} stamped={invoice.stampDutyStamped} />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("acctSales.invoice.issuedOn", { date: invoice.issueDate })} · {t("acctSales.invoice.dueOn", { date: invoice.dueDate })} ·{" "}
            {formatCents(invoice.totalCents)}
            {invoice.currency !== "IDR" && invoice.foreignTotalCents !== null && ` (${formatCents(invoice.foreignTotalCents, invoice.currency)})`}
            {paidCents > 0 &&
              invoice.status !== "Voided" &&
              remainingCents > 0 &&
              ` · ${t("acctSales.invoice.remaining", { amount: formatCents(remainingCents) })}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {canPay && depositAccounts.length > 0 && (
            <>
              <button
                type="button"
                aria-expanded={quickAction === "payment"}
                onClick={() => setQuickAction((value) => (value === "payment" ? null : "payment"))}
                className="inline-flex h-8 items-center rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                {t("acctSales.invoice.pay")}
              </button>
              <button
                type="button"
                aria-expanded={quickAction === "full"}
                onClick={() => setQuickAction((value) => (value === "full" ? null : "full"))}
                className="inline-flex h-8 items-center rounded-md border border-border/80 bg-background/60 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                {t("invoiceList.markPaid")}
              </button>
            </>
          )}
          {canPay && <ReminderButton invoiceId={invoice.id} disabled={!invoice.customerEmail} />}
          {canVoid && <VoidButton invoiceId={invoice.id} />}
        </div>
      </div>

      {quickAction && canPay && depositAccounts.length > 0 && (
        <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold">
              {quickAction === "full"
                ? t("invoiceList.quickMarkPaidTitle", { number: invoice.invoiceNumber })
                : t("invoiceList.quickPayTitle")}
            </p>
            <button
              type="button"
              onClick={() => setQuickAction(null)}
              className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:underline hover:text-foreground"
            >
              {t("invoiceList.cancel")}
            </button>
          </div>
          <PaymentForm
            key={quickAction}
            invoiceId={invoice.id}
            remainingCents={remainingCents}
            depositAccounts={depositAccounts}
            lang={lang}
            initialAmount={quickAction === "full" ? amountInputFromCents(remainingCents) : undefined}
            idPrefix="pay-quick"
          />
        </div>
      )}

      {open && (
        <div className="mt-2 flex flex-col gap-3">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody>
                {invoice.lines.map((line, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground">
                      {line.description} <span className="italic">({line.accountCode} {line.accountName})</span>
                    </td>
                    <td className="w-16 py-1 text-right text-muted-foreground">×{line.quantity}</td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(line.amountCents)}</td>
                  </tr>
                ))}
                {invoice.ppnCents > 0 && (
                  <tr className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground" colSpan={2}>
                      PPN
                    </td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(invoice.ppnCents)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {invoice.payments.length > 0 && (
            <div className="rounded-md border border-border/60 p-2">
              <p className="mb-1 text-xs font-medium text-muted-foreground">{t("acctSales.invoice.paymentsReceived")}</p>
              {invoice.payments.map((p) => (
                <p key={p.id} className="text-xs text-muted-foreground">
                  {t("acctSales.invoice.paymentLine", {
                    date: p.paymentDate,
                    amount: formatCents(p.amountCents),
                    account: `${p.accountCode} ${p.accountName}`,
                  })}
                </p>
              ))}
            </div>
          )}

          {canPay && depositAccounts.length > 0 && (
            <div className="flex flex-wrap items-start gap-2">
              <PaymentForm invoiceId={invoice.id} remainingCents={remainingCents} depositAccounts={depositAccounts} lang={lang} />
              <QrisPanel invoiceId={invoice.id} requests={invoice.paymentRequests} />
            </div>
          )}

          <EfakturPanel invoiceId={invoice.id} documents={invoice.efaktur} />

          <DocumentPdfPanel kind="invoice" id={invoice.id} defaultRecipientEmail={invoice.customerEmail} recipientLabel={invoice.customerName} />

          <StampDutyPanel
            kind="invoice"
            id={invoice.id}
            totalCents={invoice.totalCents}
            stamped={invoice.stampDutyStamped}
            stampedAt={invoice.stampDutyStampedAt}
          />

          <AttachmentsPanel entityType="invoice" entityId={invoice.id} />
        </div>
      )}
    </div>
  );
}

function ReminderButton({ invoiceId, disabled }: { invoiceId: number; disabled: boolean }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(sendInvoiceReminderAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <button
        type="submit"
        disabled={disabled || pending}
        title={disabled ? t("acctSales.reminder.noEmail") : undefined}
        aria-label={disabled ? `${t("acctSales.reminder.send")} - ${t("acctSales.reminder.noEmail")}` : undefined}
        className="inline-flex h-8 items-center rounded-md border border-border/80 bg-background/60 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? t("acctSales.reminder.sending") : t("acctSales.reminder.send")}
      </button>
      {state?.error && (
        <p role="alert" className="max-w-[240px] text-right text-[11px] text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p role="status" className="max-w-[240px] text-right text-[11px] text-status-positive-fg">
          {state.success}
        </p>
      )}
    </form>
  );
}

function PaymentForm({
  invoiceId,
  remainingCents,
  depositAccounts,
  lang,
  initialAmount,
  idPrefix = "pay",
}: {
  invoiceId: number;
  remainingCents: number;
  depositAccounts: RevenueAccountOption[];
  lang: Lang;
  initialAmount?: string;
  idPrefix?: string;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<InvoiceFormState, FormData>(recordInvoicePaymentAction, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${idPrefix}-date-${invoiceId}`} className="text-xs">
          {t("je.date")}
        </Label>
        <Input
          id={`${idPrefix}-date-${invoiceId}`}
          name="paymentDate"
          type="date"
          defaultValue={new Date().toISOString().slice(0, 10)}
          required
          className="h-8 w-36"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${idPrefix}-amount-${invoiceId}`} className="text-xs">
          {t("acctSales.field.amountUpTo", { amount: formatCents(remainingCents) })}
        </Label>
        <Input
          id={`${idPrefix}-amount-${invoiceId}`}
          name="amount"
          defaultValue={initialAmount ?? ""}
          placeholder="0"
          required
          className="h-8 w-36"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${idPrefix}-account-${invoiceId}`} className="text-xs">
          {t("acctSales.field.depositTo")}
        </Label>
        <Select id={`${idPrefix}-account-${invoiceId}`} name="depositToAccountId" required className="h-8 w-48">
          {depositAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.code} — {accountDisplayName(a, lang)}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : t("acctSales.invoice.pay")}
      </Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function VoidButton({ invoiceId }: { invoiceId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<InvoiceFormState, FormData>(voidInvoiceAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : t("acctSales.invoice.void")}
      </Button>
      {state?.error && <p className="max-w-[220px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}
