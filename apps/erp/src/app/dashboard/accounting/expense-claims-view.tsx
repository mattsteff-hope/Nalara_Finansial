"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage, type Lang } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import type { EmployeeRow } from "./payroll-view";
import type { ExpenseAccountOption } from "./bill-form";
import type { RevenueAccountOption } from "./invoice-form";
import {
  approveExpenseClaimAction,
  createExpenseClaimAction,
  reimburseExpenseClaimAction,
  rejectExpenseClaimAction,
  voidExpenseClaimAction,
  type ExpenseClaimFormState,
} from "./expense-claims-actions";
import { useCanApprove } from "./role-context";
import { AttachmentsPanel } from "./attachments-panel";
import { DocumentPdfPanel } from "./document-pdf-panel";
import { ReceiptScanner, type ReceiptScanResult } from "./receipt-scanner";

/**
 * Expense Claims (Phase 18) — employee-submitted reimbursable spend,
 * reusing the Employees list Payroll already built. See
 * expense-claims-actions.ts for the Submitted -> Approved -> Reimbursed
 * posting logic.
 */

type Row = { key: number; description: string; amount: string; expenseAccountId: string };
let rowKeySeq = 0;
function newRow(): Row {
  rowKeySeq += 1;
  return { key: rowKeySeq, description: "", amount: "", expenseAccountId: "" };
}

export type ExpenseClaimLineRow = { description: string; amountCents: number; accountCode: string; accountName: string };
export type ExpenseClaimReimbursementRow = { id: number; paymentDate: string; amountCents: number; accountCode: string; accountName: string };
export type ExpenseClaimRow = {
  id: number;
  claimNumber: string;
  employeeName: string;
  employeeEmail: string | null;
  claimDate: string;
  memo: string | null;
  totalCents: number;
  status: string;
  lines: ExpenseClaimLineRow[];
  reimbursements: ExpenseClaimReimbursementRow[];
};

const STATUS_STYLE: Record<string, string> = {
  Submitted: "bg-muted text-muted-foreground",
  Approved: "bg-status-warning-bg text-status-warning-fg",
  Rejected: "bg-destructive/10 text-destructive",
  PartiallyReimbursed: "bg-status-warning-bg text-status-warning-fg",
  Reimbursed: "bg-status-positive-bg text-status-positive-fg",
  Voided: "bg-destructive/10 text-destructive",
};

const STATUS_KEYS: Record<string, string> = {
  Submitted: "acctPurchases.claim.status.Submitted",
  Approved: "acctPurchases.claim.status.Approved",
  Rejected: "acctPurchases.claim.status.Rejected",
  PartiallyReimbursed: "acctPurchases.claim.status.PartiallyReimbursed",
  Reimbursed: "acctPurchases.claim.status.Reimbursed",
  Voided: "acctPurchases.claim.status.Voided",
};

export function ExpenseClaimsView({
  employees,
  expenseAccounts,
  paidFromAccounts,
  claims,
}: {
  employees: EmployeeRow[];
  expenseAccounts: ExpenseAccountOption[];
  paidFromAccounts: RevenueAccountOption[];
  claims: ExpenseClaimRow[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <ExpenseClaimForm employees={employees} expenseAccounts={expenseAccounts} />
      <ExpenseClaimsTable claims={claims} paidFromAccounts={paidFromAccounts} />
    </div>
  );
}

function ExpenseClaimForm({ employees, expenseAccounts }: { employees: EmployeeRow[]; expenseAccounts: ExpenseAccountOption[] }) {
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState<ExpenseClaimFormState, FormData>(createExpenseClaimAction, undefined);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [claimDate, setClaimDate] = useState(new Date().toISOString().slice(0, 10));
  const [memo, setMemo] = useState("");
  const activeEmployees = employees.filter((e) => e.isActive);

  const lastHandled = useRef<ExpenseClaimFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandled.current) {
      lastHandled.current = state;
      setRows([newRow()]);
      setClaimDate(new Date().toISOString().slice(0, 10));
      setMemo("");
    }
  }, [state]);

  function handleReceiptExtracted(result: ReceiptScanResult) {
    if (result.date) setClaimDate(result.date);
    setRows((prev) => {
      const [first, ...rest] = prev;
      const description = result.vendorName
        ? t("acctPurchases.scan.descriptionFromVendor", { vendor: result.vendorName })
        : first.description || t("acctPurchases.scan.scannedDescription");
      return [{ ...first, description, amount: result.totalCents != null ? String(result.totalCents / 100) : first.amount }, ...rest];
    });
    if (!memo) setMemo(t("acctPurchases.scan.scannedMemo"));
  }

  if (activeEmployees.length === 0) return <p className="text-sm text-muted-foreground">{t("acctPurchases.claim.noEmployee")}</p>;
  if (expenseAccounts.length === 0) {
    return <p className="text-sm text-destructive">{t("acctPurchases.common.noExpenseAccount")}</p>;
  }

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("acctPurchases.claim.new")}</h3>
      <ReceiptScanner contacts={[]} onExtracted={handleReceiptExtracted} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ecEmployeeId">{t("acctPurchases.common.employee")}</Label>
          <Select id="ecEmployeeId" name="employeeId" required defaultValue="">
            <option value="" disabled>{t("acctPurchases.common.chooseEmployee")}</option>
            {activeEmployees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ecClaimDate">{t("acctPurchases.common.claimDate")}</Label>
          <Input id="ecClaimDate" name="claimDate" type="date" value={claimDate} onChange={(e) => setClaimDate(e.target.value)} required />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ecMemo">{t("acctPurchases.common.memoOptional")}</Label>
        <Input
          id="ecMemo"
          name="memo"
          placeholder={t("acctPurchases.claim.memoPlaceholder")}
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>{t("acctPurchases.claim.descriptionHeader")}</span>
          <span>{t("je.amount")}</span>
          <span>{t("acctPurchases.common.expenseAccount")}</span>
          <span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)_32px] gap-2">
            <Input name="lineDescription" placeholder={t("acctPurchases.claim.descriptionPlaceholder")} value={row.description} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, description: e.target.value } : r)))} />
            <Input name="lineAmount" placeholder="0" value={row.amount} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, amount: e.target.value } : r)))} />
            <Select name="lineExpenseAccountId" required value={row.expenseAccountId} onChange={(e) => setRows((p) => p.map((r) => (r.key === row.key ? { ...r, expenseAccountId: e.target.value } : r)))}>
              <option value="" disabled>{t("je.chooseAccount")}</option>
              {expenseAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
            </Select>
            <Button type="button" variant="ghost" size="icon" disabled={rows.length <= 1} onClick={() => setRows((p) => (p.length <= 1 ? p : p.filter((r) => r.key !== row.key)))} aria-label={t("je.removeLine")}>×</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows((p) => [...p, newRow()])}>{t("je.addLine")}</Button>
      </div>

      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "…" : t("acctPurchases.claim.submit")}</Button>
    </form>
  );
}

function ExpenseClaimsTable({ claims, paidFromAccounts }: { claims: ExpenseClaimRow[]; paidFromAccounts: RevenueAccountOption[] }) {
  const { t } = useLanguage();
  if (claims.length === 0) return <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">{t("acctPurchases.claim.empty")}</p>;
  return (
    <div className="flex flex-col gap-3">
      {claims.map((c) => <ClaimCard key={c.id} claim={c} paidFromAccounts={paidFromAccounts} />)}
    </div>
  );
}

function ClaimCard({ claim, paidFromAccounts }: { claim: ExpenseClaimRow; paidFromAccounts: RevenueAccountOption[] }) {
  const { lang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const reimbursedCents = claim.reimbursements.reduce((sum, r) => sum + r.amountCents, 0);
  const remainingCents = claim.totalCents - reimbursedCents;
  const statusLabel = STATUS_KEYS[claim.status] ? t(STATUS_KEYS[claim.status]) : claim.status;
  const canApprove = useCanApprove();
  const canReimburse = canApprove && (claim.status === "Approved" || claim.status === "PartiallyReimbursed");
  const canVoid = canApprove && (claim.status === "Submitted" || claim.status === "Approved");

  return (
    <div className={`rounded-lg border p-3 ${claim.status === "Voided" || claim.status === "Rejected" ? "border-border/60 bg-muted/20 opacity-70" : "border-border"}`}>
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
            <span className="text-sm font-medium">{claim.claimNumber}</span>
            <span className="text-sm text-muted-foreground">{claim.employeeName}</span>
            <Badge className={STATUS_STYLE[claim.status] ?? ""}>{statusLabel}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {claim.claimDate} · {formatCents(claim.totalCents)}
            {reimbursedCents > 0 && claim.status !== "Voided" && ` · ${t("acctPurchases.common.remaining", { amount: formatCents(remainingCents) })}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {canApprove && claim.status === "Submitted" && <StatusButton claimId={claim.id} action={approveExpenseClaimAction} label={t("acctPurchases.claim.approve")} />}
          {canApprove && claim.status === "Submitted" && <StatusButton claimId={claim.id} action={rejectExpenseClaimAction} label={t("acctPurchases.claim.reject")} destructive />}
          {canVoid && <StatusButton claimId={claim.id} action={voidExpenseClaimAction} label={t("acctPurchases.common.void")} destructive />}
        </div>
      </div>

      {open && (
        <div className="mt-2 flex flex-col gap-3">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody>
                {claim.lines.map((line, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground">{line.description} <span className="italic">({line.accountCode} {line.accountName})</span></td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(line.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {claim.reimbursements.length > 0 && (
            <div className="rounded-md border border-border/60 p-2">
              {claim.reimbursements.map((r) => (
                <p key={r.id} className="text-xs text-muted-foreground">
                  {t("acctPurchases.common.paymentMeta", {
                    date: r.paymentDate,
                    amount: formatCents(r.amountCents),
                    account: `${r.accountCode} ${r.accountName}`,
                  })}
                </p>
              ))}
            </div>
          )}

          {canReimburse && paidFromAccounts.length > 0 && <ReimburseForm claimId={claim.id} remainingCents={remainingCents} paidFromAccounts={paidFromAccounts} lang={lang} />}

          <DocumentPdfPanel kind="expense-claim" id={claim.id} defaultRecipientEmail={claim.employeeEmail} recipientLabel={claim.employeeName} />

          <AttachmentsPanel entityType="expense_claim" entityId={claim.id} />
        </div>
      )}
    </div>
  );
}

function ReimburseForm({ claimId, remainingCents, paidFromAccounts, lang }: { claimId: number; remainingCents: number; paidFromAccounts: RevenueAccountOption[]; lang: Lang }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<ExpenseClaimFormState, FormData>(reimburseExpenseClaimAction, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <input type="hidden" name="claimId" value={claimId} />
      <div className="flex flex-col gap-1">
        <Label className="text-xs">{t("je.date")}</Label>
        <Input name="paymentDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs">{t("acctPurchases.common.amountUpTo", { amount: formatCents(remainingCents) })}</Label>
        <Input name="amount" placeholder="0" required className="h-8 w-32" />
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs">{t("acctPurchases.common.paidFrom")}</Label>
        <Select name="paidFromAccountId" required className="h-8 w-48">
          {paidFromAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
        </Select>
      </div>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "…" : t("acctPurchases.claim.reimburse")}</Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function StatusButton({ claimId, action, label, destructive }: { claimId: number; action: (state: ExpenseClaimFormState, formData: FormData) => Promise<ExpenseClaimFormState>; label: string; destructive?: boolean }) {
  const [state, formAction, pending] = useActionState<ExpenseClaimFormState, FormData>(action, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="claimId" value={claimId} />
      <Button type="submit" variant={destructive ? "ghost" : "outline"} size="sm" disabled={pending} className={destructive ? "text-destructive hover:text-destructive" : ""}>{pending ? "…" : label}</Button>
      {state?.error && <p className="max-w-[200px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}
