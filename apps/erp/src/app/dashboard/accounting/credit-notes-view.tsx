"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import type { ContactRow } from "./contacts-panel";
import type { RevenueAccountOption } from "./invoice-form";
import {
  allocateCreditNoteAction,
  createCreditNoteAction,
  refundCreditNoteAction,
  voidCreditNoteAction,
  type CreditNoteFormState,
} from "./credit-notes-actions";
import { useCanApprove } from "./role-context";

/**
 * Credit Notes (Phase 17) — issue, allocate against an open invoice, or
 * refund in cash. See credit-notes-actions.ts for the posting logic.
 */

type Row = { key: number; description: string; quantity: string; unitPrice: string; revenueAccountId: string };
let rowKeySeq = 0;
function newRow(): Row {
  rowKeySeq += 1;
  return { key: rowKeySeq, description: "", quantity: "1", unitPrice: "", revenueAccountId: "" };
}

export type OpenInvoiceOption = { id: number; invoiceNumber: string; remainingCents: number };
export type CreditNoteApplicationRow = { id: number; invoiceNumber: string; amountCents: number; appliedDate: string };
export type CreditNoteRefundRow = { id: number; amountCents: number; refundDate: string; accountCode: string; accountName: string };
export type CreditNoteLineRow = { description: string; quantity: number; unitPriceCents: number; amountCents: number; accountCode: string; accountName: string };
export type CreditNoteRow = {
  id: number;
  creditNoteNumber: string;
  customerId: number;
  customerName: string;
  issueDate: string;
  memo: string | null;
  relatedInvoiceNumber: string | null;
  subtotalCents: number;
  ppnCents: number;
  totalCents: number;
  status: string;
  lines: CreditNoteLineRow[];
  applications: CreditNoteApplicationRow[];
  refunds: CreditNoteRefundRow[];
};

const STATUS_STYLE: Record<string, string> = {
  Open: "bg-muted text-muted-foreground",
  Closed: "bg-status-positive-bg text-status-positive-fg",
  Voided: "bg-destructive/10 text-destructive",
};

export function CreditNotesView({
  customers,
  revenueAccounts,
  bankAccounts,
  creditNotes,
  customerInvoices,
  openInvoicesByCustomer,
}: {
  customers: ContactRow[];
  revenueAccounts: RevenueAccountOption[];
  bankAccounts: RevenueAccountOption[];
  creditNotes: CreditNoteRow[];
  customerInvoices: Record<number, { id: number; invoiceNumber: string }[]>;
  openInvoicesByCustomer: Record<number, OpenInvoiceOption[]>;
}) {
  return (
    <div className="flex flex-col gap-6">
      <CreditNoteForm customers={customers} revenueAccounts={revenueAccounts} customerInvoices={customerInvoices} />
      <CreditNotesTable creditNotes={creditNotes} bankAccounts={bankAccounts} openInvoicesByCustomer={openInvoicesByCustomer} />
    </div>
  );
}

function CreditNoteForm({
  customers,
  revenueAccounts,
  customerInvoices,
}: {
  customers: ContactRow[];
  revenueAccounts: RevenueAccountOption[];
  customerInvoices: Record<number, { id: number; invoiceNumber: string }[]>;
}) {
  const { lang } = useLanguage();
  const [state, formAction, pending] = useActionState<CreditNoteFormState, FormData>(createCreditNoteAction, undefined);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [includePpn, setIncludePpn] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const activeCustomers = customers.filter((c) => c.isActive);

  const lastHandled = useRef<CreditNoteFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandled.current) {
      lastHandled.current = state;
      setRows([newRow()]);
      setIncludePpn(false);
      setCustomerId("");
    }
  }, [state]);

  if (activeCustomers.length === 0) return <p className="text-sm text-muted-foreground">Add a customer on the Invoices tab first.</p>;
  if (revenueAccounts.length === 0) return <p className="text-sm text-destructive">No Revenue account found on your Chart of Accounts.</p>;

  const relatedOptions = customerId ? customerInvoices[Number(customerId)] ?? [] : [];

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">New credit note</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cnCustomerId">Customer</Label>
          <Select id="cnCustomerId" name="customerId" required value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="" disabled>Choose customer…</option>
            {activeCustomers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cnIssueDate">Issue date</Label>
          <Input id="cnIssueDate" name="issueDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cnRelatedInvoiceId">Related invoice (optional)</Label>
          <Select id="cnRelatedInvoiceId" name="relatedInvoiceId" defaultValue="">
            <option value="">None</option>
            {relatedOptions.map((inv) => <option key={inv.id} value={inv.id}>{inv.invoiceNumber}</option>)}
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cnMemo">Memo (optional)</Label>
        <Input id="cnMemo" name="memo" placeholder="e.g. Returned goods" />
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-[minmax(0,2fr)_80px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>Description</span><span>Qty</span><span>Unit price</span><span>Revenue account</span><span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,2fr)_80px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2">
            <Input name="lineDescription" value={row.description} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, description: e.target.value } : r)))} />
            <Input name="lineQuantity" value={row.quantity} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, quantity: e.target.value } : r)))} />
            <Input name="lineUnitPrice" placeholder="0" value={row.unitPrice} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, unitPrice: e.target.value } : r)))} />
            <Select name="lineRevenueAccountId" required value={row.revenueAccountId} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, revenueAccountId: e.target.value } : r)))}>
              <option value="" disabled>Choose account…</option>
              {revenueAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
            </Select>
            <Button type="button" variant="ghost" size="icon" disabled={rows.length <= 1} onClick={() => setRows((p) => (p.length <= 1 ? p : p.filter((r) => r.key !== row.key)))} aria-label="Remove line">×</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows((p) => [...p, newRow()])}>+ Add line</Button>
      </div>

      <label className="flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" name="includePpn" checked={includePpn} onChange={(e) => setIncludePpn(e.target.checked)} />
        Include PPN (VAT Output)
      </label>
      {includePpn && (
        <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
          <Label htmlFor="cnPpnRatePercent">PPN rate (%)</Label>
          <Input id="cnPpnRatePercent" name="ppnRatePercent" defaultValue="11" />
        </div>
      )}

      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "…" : "Issue credit note"}</Button>
    </form>
  );
}

function CreditNotesTable({
  creditNotes,
  bankAccounts,
  openInvoicesByCustomer,
}: {
  creditNotes: CreditNoteRow[];
  bankAccounts: RevenueAccountOption[];
  openInvoicesByCustomer: Record<number, OpenInvoiceOption[]>;
}) {
  if (creditNotes.length === 0) {
    return <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">No credit notes yet.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {creditNotes.map((cn) => (
        <CreditNoteCard key={cn.id} creditNote={cn} bankAccounts={bankAccounts} openInvoices={openInvoicesByCustomer[cn.customerId] ?? []} />
      ))}
    </div>
  );
}

function CreditNoteCard({
  creditNote,
  bankAccounts,
  openInvoices,
}: {
  creditNote: CreditNoteRow;
  bankAccounts: RevenueAccountOption[];
  openInvoices: OpenInvoiceOption[];
}) {
  const [open, setOpen] = useState(false);
  const appliedCents = creditNote.applications.reduce((sum, a) => sum + a.amountCents, 0);
  const refundedCents = creditNote.refunds.reduce((sum, r) => sum + r.amountCents, 0);
  const remainingCents = creditNote.totalCents - appliedCents - refundedCents;
  const canApprove = useCanApprove();
  const canAct = creditNote.status === "Open";
  const canVoid = canApprove && creditNote.status === "Open" && appliedCents === 0 && refundedCents === 0;

  return (
    <div className={`rounded-lg border p-3 ${creditNote.status === "Voided" ? "border-border/60 bg-muted/20 opacity-70" : "border-border"}`}>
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
            <span className="text-sm font-medium">{creditNote.creditNoteNumber}</span>
            <span className="text-sm text-muted-foreground">{creditNote.customerName}</span>
            <Badge className={STATUS_STYLE[creditNote.status] ?? ""}>{creditNote.status}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Issued {creditNote.issueDate} · {formatCents(creditNote.totalCents)}
            {creditNote.relatedInvoiceNumber && ` · Re: ${creditNote.relatedInvoiceNumber}`}
            {creditNote.status === "Open" && ` · ${formatCents(remainingCents)} remaining`}
          </p>
        </div>
        {canVoid && <VoidButton creditNoteId={creditNote.id} />}
      </div>

      {open && (
        <div className="mt-2 flex flex-col gap-3">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody>
                {creditNote.lines.map((line, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground">{line.description} <span className="italic">({line.accountCode} {line.accountName})</span></td>
                    <td className="w-16 py-1 text-right text-muted-foreground">×{line.quantity}</td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(line.amountCents)}</td>
                  </tr>
                ))}
                {creditNote.ppnCents > 0 && (
                  <tr className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground" colSpan={2}>PPN</td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(creditNote.ppnCents)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {(creditNote.applications.length > 0 || creditNote.refunds.length > 0) && (
            <div className="rounded-md border border-border/60 p-2">
              {creditNote.applications.map((a) => (
                <p key={`app-${a.id}`} className="text-xs text-muted-foreground">{a.appliedDate} · {formatCents(a.amountCents)} allocated to {a.invoiceNumber}</p>
              ))}
              {creditNote.refunds.map((r) => (
                <p key={`ref-${r.id}`} className="text-xs text-muted-foreground">{r.refundDate} · {formatCents(r.amountCents)} refunded from {r.accountCode} {r.accountName}</p>
              ))}
            </div>
          )}

          {canAct && openInvoices.length > 0 && <AllocateForm creditNoteId={creditNote.id} remainingCents={remainingCents} openInvoices={openInvoices} />}
          {canApprove && canAct && bankAccounts.length > 0 && <RefundForm creditNoteId={creditNote.id} remainingCents={remainingCents} bankAccounts={bankAccounts} />}
        </div>
      )}
    </div>
  );
}

function AllocateForm({ creditNoteId, remainingCents, openInvoices }: { creditNoteId: number; remainingCents: number; openInvoices: OpenInvoiceOption[] }) {
  const [state, formAction, pending] = useActionState<CreditNoteFormState, FormData>(allocateCreditNoteAction, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <input type="hidden" name="creditNoteId" value={creditNoteId} />
      <div className="flex flex-col gap-1">
        <Label className="text-xs">Apply to invoice</Label>
        <Select name="invoiceId" required className="h-8 w-40">
          <option value="" disabled>Choose…</option>
          {openInvoices.map((inv) => <option key={inv.id} value={inv.id}>{inv.invoiceNumber} ({formatCents(inv.remainingCents)})</option>)}
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs">Date</Label>
        <Input name="appliedDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs">Amount (up to {formatCents(remainingCents)})</Label>
        <Input name="amount" placeholder="0" required className="h-8 w-32" />
      </div>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "…" : "Allocate"}</Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function RefundForm({ creditNoteId, remainingCents, bankAccounts }: { creditNoteId: number; remainingCents: number; bankAccounts: RevenueAccountOption[] }) {
  const { lang } = useLanguage();
  const [state, formAction, pending] = useActionState<CreditNoteFormState, FormData>(refundCreditNoteAction, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <input type="hidden" name="creditNoteId" value={creditNoteId} />
      <div className="flex flex-col gap-1">
        <Label className="text-xs">Refund from</Label>
        <Select name="paidFromAccountId" required className="h-8 w-48">
          {bankAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs">Date</Label>
        <Input name="refundDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs">Amount (up to {formatCents(remainingCents)})</Label>
        <Input name="amount" placeholder="0" required className="h-8 w-32" />
      </div>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>{pending ? "…" : "Refund cash"}</Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function VoidButton({ creditNoteId }: { creditNoteId: number }) {
  const [state, formAction, pending] = useActionState<CreditNoteFormState, FormData>(voidCreditNoteAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="creditNoteId" value={creditNoteId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-destructive hover:text-destructive">{pending ? "…" : "Void"}</Button>
      {state?.error && <p className="max-w-[220px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}
