"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import type { ContactRow } from "./contacts-panel";
import type { RevenueAccountOption } from "./invoice-form";
import type { ExpenseAccountOption } from "./bill-form";
import {
  createRecurringInvoiceAction,
  endRecurringInvoiceAction,
  generateDueRecurringInvoicesAction,
  pauseRecurringInvoiceAction,
  resumeRecurringInvoiceAction,
  type RecurringInvoiceFormState,
} from "./recurring-invoices-actions";
import {
  createRecurringBillAction,
  endRecurringBillAction,
  generateDueRecurringBillsAction,
  pauseRecurringBillAction,
  resumeRecurringBillAction,
  type RecurringBillFormState,
} from "./recurring-bills-actions";
import { useCanApprove } from "./role-context";

/**
 * Recurring Invoices & Recurring Bills (Phase 17/18) — one tab, two
 * mirrored sections. Each section is a template form + a list with
 * Pause/Resume/End controls, and a single "Generate due now" bulk action
 * that posts real invoices/bills for every Active template whose
 * nextRunDate has arrived. See recurring-invoices-actions.ts /
 * recurring-bills-actions.ts for the posting logic.
 */

type LineRow = { key: number; description: string; quantity: string; unitPrice: string; accountId: string };
let rowKeySeq = 0;
function newLineRow(): LineRow {
  rowKeySeq += 1;
  return { key: rowKeySeq, description: "", quantity: "1", unitPrice: "", accountId: "" };
}

export type RecurringLineRow = { description: string; quantity: number; unitPriceCents: number; accountCode: string; accountName: string };
export type RecurringInvoiceRow = {
  id: number;
  templateName: string;
  customerName: string;
  frequency: string;
  nextRunDate: string;
  endDate: string | null;
  status: string;
  includePpn: boolean;
  lines: RecurringLineRow[];
  runsCount: number;
};
export type RecurringBillRow = {
  id: number;
  templateName: string;
  vendorName: string;
  frequency: string;
  nextRunDate: string;
  endDate: string | null;
  status: string;
  includePpn: boolean;
  lines: RecurringLineRow[];
  runsCount: number;
};

const STATUS_STYLE: Record<string, string> = {
  Active: "bg-status-positive-bg text-status-positive-fg",
  Paused: "bg-status-warning-bg text-status-warning-fg",
  Ended: "bg-muted text-muted-foreground",
};

export function RecurringView({
  customers,
  vendors,
  revenueAccounts,
  expenseAccounts,
  recurringInvoices,
  recurringBills,
}: {
  customers: ContactRow[];
  vendors: ContactRow[];
  revenueAccounts: RevenueAccountOption[];
  expenseAccounts: ExpenseAccountOption[];
  recurringInvoices: RecurringInvoiceRow[];
  recurringBills: RecurringBillRow[];
}) {
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h3 className="font-heading text-lg font-semibold">Recurring invoices</h3>
        <RecurringInvoiceForm customers={customers} revenueAccounts={revenueAccounts} />
        <GenerateDueButton action={generateDueRecurringInvoicesAction} label="Generate due invoices now" />
        <RecurringInvoicesTable rows={recurringInvoices} />
      </section>
      <section className="flex flex-col gap-4 border-t border-border pt-8">
        <h3 className="font-heading text-lg font-semibold">Recurring bills</h3>
        <RecurringBillForm vendors={vendors} expenseAccounts={expenseAccounts} />
        <GenerateDueButton action={generateDueRecurringBillsAction} label="Generate due bills now" />
        <RecurringBillsTable rows={recurringBills} />
      </section>
    </div>
  );
}

function GenerateDueButton({
  action,
  label,
}: {
  action: (state: RecurringInvoiceFormState | RecurringBillFormState, formData: FormData) => Promise<RecurringInvoiceFormState | RecurringBillFormState>;
  label: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  if (!useCanApprove()) return null;
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`gen-asof-${label}`} className="text-xs">
          As of date
        </Label>
        <Input id={`gen-asof-${label}`} name="asOfDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className="h-8 w-36" />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : label}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function RecurringInvoiceForm({ customers, revenueAccounts }: { customers: ContactRow[]; revenueAccounts: RevenueAccountOption[] }) {
  const { lang } = useLanguage();
  const [state, formAction, pending] = useActionState<RecurringInvoiceFormState, FormData>(createRecurringInvoiceAction, undefined);
  const [rows, setRows] = useState<LineRow[]>([newLineRow()]);
  const [includePpn, setIncludePpn] = useState(false);
  const activeCustomers = customers.filter((c) => c.isActive);

  const lastHandled = useRef<RecurringInvoiceFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandled.current) {
      lastHandled.current = state;
      setRows([newLineRow()]);
      setIncludePpn(false);
    }
  }, [state]);

  if (activeCustomers.length === 0) return <p className="text-sm text-muted-foreground">Add a customer on the Invoices tab first.</p>;
  if (revenueAccounts.length === 0) return <p className="text-sm text-destructive">No Revenue account found on your Chart of Accounts.</p>;

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h4 className="font-medium">New recurring invoice template</h4>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="riCustomerId">Customer</Label>
          <Select id="riCustomerId" name="customerId" required defaultValue="">
            <option value="" disabled>Choose customer…</option>
            {activeCustomers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="riTemplateName">Template name</Label>
          <Input id="riTemplateName" name="templateName" placeholder="e.g. Monthly retainer" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="riFrequency">Frequency</Label>
          <Select id="riFrequency" name="frequency" required defaultValue="Monthly">
            <option value="Weekly">Weekly</option>
            <option value="Monthly">Monthly</option>
            <option value="Quarterly">Quarterly</option>
            <option value="Yearly">Yearly</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="riStartDate">Start date</Label>
          <Input id="riStartDate" name="startDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
      </div>
      <div className="flex flex-col gap-1.5 sm:max-w-[240px]">
        <Label htmlFor="riEndDate">End date (optional)</Label>
        <Input id="riEndDate" name="endDate" type="date" />
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[minmax(0,2fr)_70px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>Description</span><span>Qty</span><span>Unit price</span><span>Revenue account</span><span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,2fr)_70px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2">
            <Input name="lineDescription" value={row.description} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, description: e.target.value } : r)))} />
            <Input name="lineQuantity" value={row.quantity} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, quantity: e.target.value } : r)))} />
            <Input name="lineUnitPrice" placeholder="0" value={row.unitPrice} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, unitPrice: e.target.value } : r)))} />
            <Select name="lineRevenueAccountId" required value={row.accountId} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, accountId: e.target.value } : r)))}>
              <option value="" disabled>Choose account…</option>
              {revenueAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
            </Select>
            <Button type="button" variant="ghost" size="icon" disabled={rows.length <= 1} onClick={() => setRows((p) => (p.length <= 1 ? p : p.filter((r) => r.key !== row.key)))} aria-label="Remove line">×</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows((p) => [...p, newLineRow()])}>+ Add line</Button>
      </div>

      <label className="flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" name="includePpn" checked={includePpn} onChange={(e) => setIncludePpn(e.target.checked)} />
        Include PPN (VAT Output)
      </label>
      {includePpn && (
        <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
          <Label htmlFor="riPpnRatePercent">PPN rate (%)</Label>
          <Input id="riPpnRatePercent" name="ppnRatePercent" defaultValue="11" />
        </div>
      )}

      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "…" : "Save template"}</Button>
    </form>
  );
}

function RecurringInvoicesTable({ rows }: { rows: RecurringInvoiceRow[] }) {
  if (rows.length === 0) return <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">No recurring invoice templates yet.</p>;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{r.templateName}</span>
                <span className="text-sm text-muted-foreground">{r.customerName}</span>
                <Badge className={STATUS_STYLE[r.status] ?? ""}>{r.status}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {r.frequency} · Next {r.nextRunDate}{r.endDate && ` · Ends ${r.endDate}`} · {r.lines.length} line(s) · {r.runsCount} generated so far
              </p>
            </div>
            <div className="flex gap-1">
              {r.status === "Active" && <StatusForm id={r.id} field="recurringInvoiceId" action={pauseRecurringInvoiceAction} label="Pause" />}
              {r.status === "Paused" && <StatusForm id={r.id} field="recurringInvoiceId" action={resumeRecurringInvoiceAction} label="Resume" />}
              {r.status !== "Ended" && <StatusForm id={r.id} field="recurringInvoiceId" action={endRecurringInvoiceAction} label="End" destructive />}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function RecurringBillForm({ vendors, expenseAccounts }: { vendors: ContactRow[]; expenseAccounts: ExpenseAccountOption[] }) {
  const { lang } = useLanguage();
  const [state, formAction, pending] = useActionState<RecurringBillFormState, FormData>(createRecurringBillAction, undefined);
  const [rows, setRows] = useState<LineRow[]>([newLineRow()]);
  const [includePpn, setIncludePpn] = useState(false);
  const activeVendors = vendors.filter((v) => v.isActive);

  const lastHandled = useRef<RecurringBillFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandled.current) {
      lastHandled.current = state;
      setRows([newLineRow()]);
      setIncludePpn(false);
    }
  }, [state]);

  if (activeVendors.length === 0) return <p className="text-sm text-muted-foreground">Add a vendor on the Bills tab first.</p>;
  if (expenseAccounts.length === 0) return <p className="text-sm text-destructive">No Expense account found on your Chart of Accounts.</p>;

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h4 className="font-medium">New recurring bill template</h4>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rbVendorId">Vendor</Label>
          <Select id="rbVendorId" name="vendorId" required defaultValue="">
            <option value="" disabled>Choose vendor…</option>
            {activeVendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rbTemplateName">Template name</Label>
          <Input id="rbTemplateName" name="templateName" placeholder="e.g. Office rent" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rbFrequency">Frequency</Label>
          <Select id="rbFrequency" name="frequency" required defaultValue="Monthly">
            <option value="Weekly">Weekly</option>
            <option value="Monthly">Monthly</option>
            <option value="Quarterly">Quarterly</option>
            <option value="Yearly">Yearly</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rbStartDate">Start date</Label>
          <Input id="rbStartDate" name="startDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
      </div>
      <div className="flex flex-col gap-1.5 sm:max-w-[240px]">
        <Label htmlFor="rbEndDate">End date (optional)</Label>
        <Input id="rbEndDate" name="endDate" type="date" />
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[minmax(0,2fr)_70px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>Description</span><span>Qty</span><span>Unit price</span><span>Expense account</span><span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,2fr)_70px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2">
            <Input name="lineDescription" value={row.description} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, description: e.target.value } : r)))} />
            <Input name="lineQuantity" value={row.quantity} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, quantity: e.target.value } : r)))} />
            <Input name="lineUnitPrice" placeholder="0" value={row.unitPrice} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, unitPrice: e.target.value } : r)))} />
            <Select name="lineExpenseAccountId" required value={row.accountId} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, accountId: e.target.value } : r)))}>
              <option value="" disabled>Choose account…</option>
              {expenseAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
            </Select>
            <Button type="button" variant="ghost" size="icon" disabled={rows.length <= 1} onClick={() => setRows((p) => (p.length <= 1 ? p : p.filter((r) => r.key !== row.key)))} aria-label="Remove line">×</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows((p) => [...p, newLineRow()])}>+ Add line</Button>
      </div>

      <label className="flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" name="includePpn" checked={includePpn} onChange={(e) => setIncludePpn(e.target.checked)} />
        Include PPN (VAT Input)
      </label>
      {includePpn && (
        <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
          <Label htmlFor="rbPpnRatePercent">PPN rate (%)</Label>
          <Input id="rbPpnRatePercent" name="ppnRatePercent" defaultValue="11" />
        </div>
      )}

      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "…" : "Save template"}</Button>
    </form>
  );
}

function RecurringBillsTable({ rows }: { rows: RecurringBillRow[] }) {
  if (rows.length === 0) return <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">No recurring bill templates yet.</p>;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{r.templateName}</span>
                <span className="text-sm text-muted-foreground">{r.vendorName}</span>
                <Badge className={STATUS_STYLE[r.status] ?? ""}>{r.status}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {r.frequency} · Next {r.nextRunDate}{r.endDate && ` · Ends ${r.endDate}`} · {r.lines.length} line(s) · {r.runsCount} generated so far
              </p>
            </div>
            <div className="flex gap-1">
              {r.status === "Active" && <StatusForm id={r.id} field="recurringBillId" action={pauseRecurringBillAction} label="Pause" />}
              {r.status === "Paused" && <StatusForm id={r.id} field="recurringBillId" action={resumeRecurringBillAction} label="Resume" />}
              {r.status !== "Ended" && <StatusForm id={r.id} field="recurringBillId" action={endRecurringBillAction} label="End" destructive />}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function StatusForm({
  id,
  field,
  action,
  label,
  destructive,
}: {
  id: number;
  field: string;
  action: (state: RecurringInvoiceFormState | RecurringBillFormState, formData: FormData) => Promise<RecurringInvoiceFormState | RecurringBillFormState>;
  label: string;
  destructive?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name={field} value={id} />
      <Button type="submit" variant={destructive ? "ghost" : "outline"} size="sm" disabled={pending} className={destructive ? "text-destructive hover:text-destructive" : ""}>
        {pending ? "…" : label}
      </Button>
      {state?.error && <p className="max-w-[200px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}
