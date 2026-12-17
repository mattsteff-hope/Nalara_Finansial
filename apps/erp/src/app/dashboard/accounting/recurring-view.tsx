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
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h3 className="font-heading text-lg font-semibold">{t("acctOps.recurring.invoicesTitle")}</h3>
        <RecurringInvoiceForm customers={customers} revenueAccounts={revenueAccounts} />
        <GenerateDueButton action={generateDueRecurringInvoicesAction} label={t("acctOps.recurring.generateInvoices")} />
        <RecurringInvoicesTable rows={recurringInvoices} />
      </section>
      <section className="flex flex-col gap-4 border-t border-border pt-8">
        <h3 className="font-heading text-lg font-semibold">{t("acctOps.recurring.billsTitle")}</h3>
        <RecurringBillForm vendors={vendors} expenseAccounts={expenseAccounts} />
        <GenerateDueButton action={generateDueRecurringBillsAction} label={t("acctOps.recurring.generateBills")} />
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
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(action, undefined);
  if (!useCanApprove()) return null;
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`gen-asof-${label}`} className="text-xs">
          {t("acctOps.recurring.asOfDate")}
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
  const { lang, t } = useLanguage();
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

  if (activeCustomers.length === 0) return <p className="text-sm text-muted-foreground">{t("acctOps.recurring.addCustomerFirst")}</p>;
  if (revenueAccounts.length === 0) return <p className="text-sm text-destructive">{t("acctOps.recurring.noRevenueAccount")}</p>;

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h4 className="font-medium">{t("acctOps.recurring.newInvoiceTemplate")}</h4>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="riCustomerId">{t("acctOps.common.customer")}</Label>
          <Select id="riCustomerId" name="customerId" required defaultValue="">
            <option value="" disabled>{t("acctOps.common.chooseCustomer")}</option>
            {activeCustomers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="riTemplateName">{t("acctOps.recurring.templateName")}</Label>
          <Input id="riTemplateName" name="templateName" placeholder={t("acctOps.recurring.templateNamePlaceholderInvoice")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="riFrequency">{t("acctOps.recurring.frequency")}</Label>
          <Select id="riFrequency" name="frequency" required defaultValue="Monthly">
            <option value="Weekly">{t("acctOps.recurring.frequency.Weekly")}</option>
            <option value="Monthly">{t("acctOps.recurring.frequency.Monthly")}</option>
            <option value="Quarterly">{t("acctOps.recurring.frequency.Quarterly")}</option>
            <option value="Yearly">{t("acctOps.recurring.frequency.Yearly")}</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="riStartDate">{t("acctOps.recurring.startDate")}</Label>
          <Input id="riStartDate" name="startDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
      </div>
      <div className="flex flex-col gap-1.5 sm:max-w-[240px]">
        <Label htmlFor="riEndDate">{t("acctOps.recurring.endDate")}</Label>
        <Input id="riEndDate" name="endDate" type="date" />
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[minmax(0,2fr)_70px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>{t("acctOps.common.description")}</span><span>{t("acctOps.common.qty")}</span><span>{t("acctOps.common.unitPrice")}</span><span>{t("acctOps.common.revenueAccount")}</span><span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,2fr)_70px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2">
            <Input name="lineDescription" value={row.description} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, description: e.target.value } : r)))} />
            <Input name="lineQuantity" value={row.quantity} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, quantity: e.target.value } : r)))} />
            <Input name="lineUnitPrice" placeholder="0" value={row.unitPrice} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, unitPrice: e.target.value } : r)))} />
            <Select name="lineRevenueAccountId" required value={row.accountId} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, accountId: e.target.value } : r)))}>
              <option value="" disabled>{t("je.chooseAccount")}</option>
              {revenueAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
            </Select>
            <Button type="button" variant="ghost" size="icon" disabled={rows.length <= 1} onClick={() => setRows((p) => (p.length <= 1 ? p : p.filter((r) => r.key !== row.key)))} aria-label={t("je.removeLine")}>×</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows((p) => [...p, newLineRow()])}>{t("je.addLine")}</Button>
      </div>

      <label className="flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" name="includePpn" checked={includePpn} onChange={(e) => setIncludePpn(e.target.checked)} />
        {t("acctOps.recurring.includePpnOutput")}
      </label>
      {includePpn && (
        <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
          <Label htmlFor="riPpnRatePercent">{t("acctOps.recurring.ppnRate")}</Label>
          <Input id="riPpnRatePercent" name="ppnRatePercent" defaultValue="11" />
        </div>
      )}

      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "…" : t("acctOps.recurring.saveTemplate")}</Button>
    </form>
  );
}

function RecurringInvoicesTable({ rows }: { rows: RecurringInvoiceRow[] }) {
  const { t, tCount } = useLanguage();
  if (rows.length === 0) return <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">{t("acctOps.recurring.emptyInvoices")}</p>;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{r.templateName}</span>
                <span className="text-sm text-muted-foreground">{r.customerName}</span>
                <Badge className={STATUS_STYLE[r.status] ?? ""}>{t(`acctOps.status.${r.status}`)}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {t(`acctOps.recurring.frequency.${r.frequency}`)} · {t("acctOps.recurring.nextRun", { date: r.nextRunDate })}
                {r.endDate && ` · ${t("acctOps.recurring.endsOn", { date: r.endDate })}`} · {tCount("acctOps.recurring.lineCount", r.lines.length)} · {tCount("acctOps.recurring.generatedCount", r.runsCount)}
              </p>
            </div>
            <div className="flex gap-1">
              {r.status === "Active" && <StatusForm id={r.id} field="recurringInvoiceId" action={pauseRecurringInvoiceAction} label={t("acctOps.recurring.pause")} />}
              {r.status === "Paused" && <StatusForm id={r.id} field="recurringInvoiceId" action={resumeRecurringInvoiceAction} label={t("acctOps.recurring.resume")} />}
              {r.status !== "Ended" && <StatusForm id={r.id} field="recurringInvoiceId" action={endRecurringInvoiceAction} label={t("acctOps.recurring.end")} destructive />}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function RecurringBillForm({ vendors, expenseAccounts }: { vendors: ContactRow[]; expenseAccounts: ExpenseAccountOption[] }) {
  const { lang, t } = useLanguage();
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

  if (activeVendors.length === 0) return <p className="text-sm text-muted-foreground">{t("acctOps.recurring.addVendorFirst")}</p>;
  if (expenseAccounts.length === 0) return <p className="text-sm text-destructive">{t("acctOps.recurring.noExpenseAccount")}</p>;

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h4 className="font-medium">{t("acctOps.recurring.newBillTemplate")}</h4>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rbVendorId">{t("acctOps.common.vendor")}</Label>
          <Select id="rbVendorId" name="vendorId" required defaultValue="">
            <option value="" disabled>{t("acctOps.common.chooseVendor")}</option>
            {activeVendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rbTemplateName">{t("acctOps.recurring.templateName")}</Label>
          <Input id="rbTemplateName" name="templateName" placeholder={t("acctOps.recurring.templateNamePlaceholderBill")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rbFrequency">{t("acctOps.recurring.frequency")}</Label>
          <Select id="rbFrequency" name="frequency" required defaultValue="Monthly">
            <option value="Weekly">{t("acctOps.recurring.frequency.Weekly")}</option>
            <option value="Monthly">{t("acctOps.recurring.frequency.Monthly")}</option>
            <option value="Quarterly">{t("acctOps.recurring.frequency.Quarterly")}</option>
            <option value="Yearly">{t("acctOps.recurring.frequency.Yearly")}</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rbStartDate">{t("acctOps.recurring.startDate")}</Label>
          <Input id="rbStartDate" name="startDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
      </div>
      <div className="flex flex-col gap-1.5 sm:max-w-[240px]">
        <Label htmlFor="rbEndDate">{t("acctOps.recurring.endDate")}</Label>
        <Input id="rbEndDate" name="endDate" type="date" />
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[minmax(0,2fr)_70px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>{t("acctOps.common.description")}</span><span>{t("acctOps.common.qty")}</span><span>{t("acctOps.common.unitPrice")}</span><span>{t("acctOps.common.expenseAccount")}</span><span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,2fr)_70px_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2">
            <Input name="lineDescription" value={row.description} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, description: e.target.value } : r)))} />
            <Input name="lineQuantity" value={row.quantity} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, quantity: e.target.value } : r)))} />
            <Input name="lineUnitPrice" placeholder="0" value={row.unitPrice} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, unitPrice: e.target.value } : r)))} />
            <Select name="lineExpenseAccountId" required value={row.accountId} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, accountId: e.target.value } : r)))}>
              <option value="" disabled>{t("je.chooseAccount")}</option>
              {expenseAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
            </Select>
            <Button type="button" variant="ghost" size="icon" disabled={rows.length <= 1} onClick={() => setRows((p) => (p.length <= 1 ? p : p.filter((r) => r.key !== row.key)))} aria-label={t("je.removeLine")}>×</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows((p) => [...p, newLineRow()])}>{t("je.addLine")}</Button>
      </div>

      <label className="flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" name="includePpn" checked={includePpn} onChange={(e) => setIncludePpn(e.target.checked)} />
        {t("acctOps.recurring.includePpnInput")}
      </label>
      {includePpn && (
        <div className="flex flex-col gap-1.5 sm:max-w-[200px]">
          <Label htmlFor="rbPpnRatePercent">{t("acctOps.recurring.ppnRate")}</Label>
          <Input id="rbPpnRatePercent" name="ppnRatePercent" defaultValue="11" />
        </div>
      )}

      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "…" : t("acctOps.recurring.saveTemplate")}</Button>
    </form>
  );
}

function RecurringBillsTable({ rows }: { rows: RecurringBillRow[] }) {
  const { t, tCount } = useLanguage();
  if (rows.length === 0) return <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">{t("acctOps.recurring.emptyBills")}</p>;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{r.templateName}</span>
                <span className="text-sm text-muted-foreground">{r.vendorName}</span>
                <Badge className={STATUS_STYLE[r.status] ?? ""}>{t(`acctOps.status.${r.status}`)}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {t(`acctOps.recurring.frequency.${r.frequency}`)} · {t("acctOps.recurring.nextRun", { date: r.nextRunDate })}
                {r.endDate && ` · ${t("acctOps.recurring.endsOn", { date: r.endDate })}`} · {tCount("acctOps.recurring.lineCount", r.lines.length)} · {tCount("acctOps.recurring.generatedCount", r.runsCount)}
              </p>
            </div>
            <div className="flex gap-1">
              {r.status === "Active" && <StatusForm id={r.id} field="recurringBillId" action={pauseRecurringBillAction} label={t("acctOps.recurring.pause")} />}
              {r.status === "Paused" && <StatusForm id={r.id} field="recurringBillId" action={resumeRecurringBillAction} label={t("acctOps.recurring.resume")} />}
              {r.status !== "Ended" && <StatusForm id={r.id} field="recurringBillId" action={endRecurringBillAction} label={t("acctOps.recurring.end")} destructive />}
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
