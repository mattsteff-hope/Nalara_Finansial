"use client";

import { useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import {
  acceptQuoteAction,
  convertQuoteToInvoiceAction,
  declineQuoteAction,
  sendQuoteAction,
  voidQuoteAction,
  type QuoteFormState,
} from "./quotes-actions";
import { useCanApprove } from "./role-context";

export type QuoteLineRow = {
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  accountCode: string;
  accountName: string;
};

export type QuoteRow = {
  id: number;
  quoteNumber: string;
  customerName: string;
  issueDate: string;
  expiryDate: string | null;
  memo: string | null;
  subtotalCents: number;
  ppnCents: number;
  totalCents: number;
  status: string;
  lines: QuoteLineRow[];
  currency: string;
  foreignTotalCents: number | null;
  convertedInvoiceNumber: string | null;
};

const STATUS_STYLE: Record<string, string> = {
  Draft: "bg-muted text-muted-foreground",
  Sent: "bg-muted text-muted-foreground",
  Accepted: "bg-status-positive-bg text-status-positive-fg",
  Declined: "bg-destructive/10 text-destructive",
  ConvertedToInvoice: "bg-status-positive-bg text-status-positive-fg",
  Voided: "bg-destructive/10 text-destructive",
};

const STATUS_KEYS: Record<string, string> = {
  Draft: "acctSales.quote.status.Draft",
  Sent: "acctSales.quote.status.Sent",
  Accepted: "acctSales.quote.status.Accepted",
  Declined: "acctSales.quote.status.Declined",
  ConvertedToInvoice: "acctSales.quote.status.ConvertedToInvoice",
  Voided: "acctSales.quote.status.Voided",
};

/** Newest-first quote list — status badges, expandable line items, and
 * the Draft -> Sent -> Accepted/Declined -> (Convert to invoice) workflow. */
export function QuotesTable({ quotes }: { quotes: QuoteRow[] }) {
  const { t } = useLanguage();
  if (quotes.length === 0) {
    return (
      <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
        {t("acctSales.quote.empty")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {quotes.map((quote) => (
        <QuoteCard key={quote.id} quote={quote} />
      ))}
    </div>
  );
}

function QuoteCard({ quote }: { quote: QuoteRow }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const canApprove = useCanApprove();
  const statusLabel = STATUS_KEYS[quote.status] ? t(STATUS_KEYS[quote.status]) : quote.status;

  return (
    <div className={`rounded-lg border p-3 ${quote.status === "Voided" || quote.status === "Declined" ? "border-border/60 bg-muted/20 opacity-70" : "border-border"}`}>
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
            <span className="text-sm font-medium">{quote.quoteNumber}</span>
            <span className="text-sm text-muted-foreground">{quote.customerName}</span>
            <Badge className={STATUS_STYLE[quote.status] ?? ""}>{statusLabel}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("acctSales.quote.issuedOn", { date: quote.issueDate })}
            {quote.expiryDate && ` · ${t("acctSales.quote.expiresOn", { date: quote.expiryDate })}`} ·{" "}
            {formatCents(quote.totalCents)}
            {quote.currency !== "IDR" && quote.foreignTotalCents !== null && ` (${formatCents(quote.foreignTotalCents, quote.currency)})`}
            {quote.convertedInvoiceNumber &&
              ` · ${t("acctSales.quote.convertedTo", { number: quote.convertedInvoiceNumber })}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {quote.status === "Draft" && (
            <StatusButton quoteId={quote.id} action={sendQuoteAction} label={t("acctSales.quote.send")} />
          )}
          {(quote.status === "Draft" || quote.status === "Sent") && (
            <>
              <StatusButton quoteId={quote.id} action={acceptQuoteAction} label={t("acctSales.quote.accept")} />
              <StatusButton quoteId={quote.id} action={declineQuoteAction} label={t("acctSales.quote.decline")} />
            </>
          )}
          {canApprove && (quote.status === "Draft" || quote.status === "Sent" || quote.status === "Accepted" || quote.status === "Declined") && (
            <StatusButton quoteId={quote.id} action={voidQuoteAction} label={t("acctSales.quote.void")} destructive />
          )}
        </div>
      </div>

      {open && (
        <div className="mt-2 flex flex-col gap-3">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody>
                {quote.lines.map((line, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground">
                      {line.description} <span className="italic">({line.accountCode} {line.accountName})</span>
                    </td>
                    <td className="w-16 py-1 text-right text-muted-foreground">×{line.quantity}</td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(line.amountCents)}</td>
                  </tr>
                ))}
                {quote.ppnCents > 0 && (
                  <tr className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground" colSpan={2}>
                      PPN
                    </td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(quote.ppnCents)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {canApprove && quote.status === "Accepted" && <ConvertForm quoteId={quote.id} />}
        </div>
      )}
    </div>
  );
}

function StatusButton({
  quoteId,
  action,
  label,
  destructive,
}: {
  quoteId: number;
  action: (state: QuoteFormState, formData: FormData) => Promise<QuoteFormState>;
  label: string;
  destructive?: boolean;
}) {
  const [state, formAction, pending] = useActionState<QuoteFormState, FormData>(action, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="quoteId" value={quoteId} />
      <Button type="submit" variant={destructive ? "ghost" : "outline"} size="sm" disabled={pending} className={destructive ? "text-destructive hover:text-destructive" : ""}>
        {pending ? "…" : label}
      </Button>
      {state?.error && <p className="max-w-[220px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function ConvertForm({ quoteId }: { quoteId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<QuoteFormState, FormData>(convertQuoteToInvoiceAction, undefined);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-status-positive-fg/25 bg-status-positive-bg p-2">
      <input type="hidden" name="quoteId" value={quoteId} />
      <div className="flex flex-col gap-1">
        <Label htmlFor={`conv-issue-${quoteId}`} className="text-xs">
          {t("acctSales.field.invoiceIssueDate")}
        </Label>
        <Input id={`conv-issue-${quoteId}`} name="issueDate" type="date" defaultValue={today} required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`conv-due-${quoteId}`} className="text-xs">
          {t("acctSales.field.dueDate")}
        </Label>
        <Input id={`conv-due-${quoteId}`} name="dueDate" type="date" required className="h-8 w-36" />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : t("acctSales.quote.convert")}
      </Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}
