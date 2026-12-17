"use client";

import { useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage, type Lang } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { recordBillPaymentAction, voidBillAction, type BillFormState } from "./bills-actions";
import type { ExpenseAccountOption } from "./bill-form";
import { useCanApprove } from "./role-context";
import { AttachmentsPanel } from "./attachments-panel";
import { DocumentPdfPanel } from "./document-pdf-panel";
import { StampDutyBadge, StampDutyPanel } from "./stamp-duty-panel";

export type BillLineRow = {
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  accountCode: string;
  accountName: string;
};

export type BillPaymentRow = {
  id: number;
  paymentDate: string;
  amountCents: number;
  accountCode: string;
  accountName: string;
};

export type BillRow = {
  id: number;
  billNumber: string;
  vendorName: string;
  vendorEmail: string | null;
  billDate: string;
  dueDate: string;
  memo: string | null;
  subtotalCents: number;
  ppnCents: number;
  totalCents: number;
  status: string;
  lines: BillLineRow[];
  payments: BillPaymentRow[];
  currency: string;
  foreignTotalCents: number | null;
  pph23Applicable: boolean;
  pph23Cents: number;
  netPayableCents: number;
  // Task #132 — see the identical fields on InvoiceRow (invoices-table.tsx).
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
  Unpaid: "acctPurchases.bill.status.Unpaid",
  PartiallyPaid: "acctPurchases.bill.status.PartiallyPaid",
  Paid: "acctPurchases.bill.status.Paid",
  Voided: "acctPurchases.bill.status.Voided",
  Overdue: "acctPurchases.bill.status.Overdue",
};

function displayStatus(bill: BillRow): string {
  if (bill.status === "Unpaid" || bill.status === "PartiallyPaid") {
    const today = new Date().toISOString().slice(0, 10);
    if (bill.dueDate < today) return "Overdue";
  }
  return bill.status;
}

/** Newest-first bill list — the AP mirror of InvoicesTable. */
export function BillsTable({ bills, paidFromAccounts }: { bills: BillRow[]; paidFromAccounts: ExpenseAccountOption[] }) {
  const { t } = useLanguage();
  if (bills.length === 0) {
    return (
      <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
        {t("acctPurchases.bill.empty")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {bills.map((bill) => (
        <BillCard key={bill.id} bill={bill} paidFromAccounts={paidFromAccounts} />
      ))}
    </div>
  );
}

function BillCard({ bill, paidFromAccounts }: { bill: BillRow; paidFromAccounts: ExpenseAccountOption[] }) {
  const { lang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const paidCents = bill.payments.reduce((sum, p) => sum + p.amountCents, 0);
  const remainingCents = bill.netPayableCents - paidCents;
  const status = displayStatus(bill);
  const statusLabel = STATUS_KEYS[status] ? t(STATUS_KEYS[status]) : status;
  const canPay = bill.status !== "Voided" && bill.status !== "Paid";
  const canVoid = useCanApprove() && bill.status !== "Voided" && bill.payments.length === 0;

  return (
    <div className={`rounded-lg border p-3 ${bill.status === "Voided" ? "border-border/60 bg-muted/20 opacity-70" : "border-border"}`}>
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
            <span className="text-sm font-medium">{bill.billNumber}</span>
            <span className="text-sm text-muted-foreground">{bill.vendorName}</span>
            <Badge className={STATUS_STYLE[status] ?? ""}>{statusLabel}</Badge>
            <StampDutyBadge totalCents={bill.totalCents} stamped={bill.stampDutyStamped} />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("acctPurchases.bill.meta.billed", { date: bill.billDate })} ·{" "}
            {t("acctPurchases.bill.meta.due", { date: bill.dueDate })} · {formatCents(bill.totalCents)}
            {bill.currency !== "IDR" && bill.foreignTotalCents !== null && ` (${formatCents(bill.foreignTotalCents, bill.currency)})`}
            {bill.pph23Cents > 0 &&
              ` · ${t("acctPurchases.bill.meta.pph23", {
                withheld: formatCents(bill.pph23Cents),
                payable: formatCents(bill.netPayableCents),
              })}`}
            {paidCents > 0 && bill.status !== "Voided" && ` · ${t("acctPurchases.common.remaining", { amount: formatCents(remainingCents) })}`}
          </p>
        </div>
        {canVoid && <VoidButton billId={bill.id} />}
      </div>

      {open && (
        <div className="mt-2 flex flex-col gap-3">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody>
                {bill.lines.map((line, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground">
                      {line.description} <span className="italic">({line.accountCode} {line.accountName})</span>
                    </td>
                    <td className="w-16 py-1 text-right text-muted-foreground">×{line.quantity}</td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(line.amountCents)}</td>
                  </tr>
                ))}
                {bill.ppnCents > 0 && (
                  <tr className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground" colSpan={2}>
                      PPN
                    </td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(bill.ppnCents)}</td>
                  </tr>
                )}
                {bill.pph23Cents > 0 && (
                  <tr className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground" colSpan={2}>
                      {t("acctPurchases.bill.pph23Line")}
                    </td>
                    <td className="w-24 py-1 pl-4 text-right text-destructive">−{formatCents(bill.pph23Cents)}</td>
                  </tr>
                )}
                {bill.pph23Cents > 0 && (
                  <tr className="border-t border-border/50 font-medium">
                    <td className="py-1 pr-2" colSpan={2}>
                      {t("acctPurchases.bill.netPayable")}
                    </td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(bill.netPayableCents)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {bill.payments.length > 0 && (
            <div className="rounded-md border border-border/60 p-2">
              <p className="mb-1 text-xs font-medium text-muted-foreground">{t("acctPurchases.bill.paymentsMade")}</p>
              {bill.payments.map((p) => (
                <p key={p.id} className="text-xs text-muted-foreground">
                  {t("acctPurchases.common.paymentMeta", {
                    date: p.paymentDate,
                    amount: formatCents(p.amountCents),
                    account: `${p.accountCode} ${p.accountName}`,
                  })}
                </p>
              ))}
            </div>
          )}

          {canPay && paidFromAccounts.length > 0 && (
            <PaymentForm billId={bill.id} remainingCents={remainingCents} paidFromAccounts={paidFromAccounts} lang={lang} />
          )}

          <DocumentPdfPanel kind="bill" id={bill.id} defaultRecipientEmail={bill.vendorEmail} recipientLabel={bill.vendorName} />

          <StampDutyPanel kind="bill" id={bill.id} totalCents={bill.totalCents} stamped={bill.stampDutyStamped} stampedAt={bill.stampDutyStampedAt} />

          <AttachmentsPanel entityType="bill" entityId={bill.id} />
        </div>
      )}
    </div>
  );
}

function PaymentForm({
  billId,
  remainingCents,
  paidFromAccounts,
  lang,
}: {
  billId: number;
  remainingCents: number;
  paidFromAccounts: ExpenseAccountOption[];
  lang: Lang;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<BillFormState, FormData>(recordBillPaymentAction, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <input type="hidden" name="billId" value={billId} />
      <div className="flex flex-col gap-1">
        <Label htmlFor={`bpay-date-${billId}`} className="text-xs">
          {t("je.date")}
        </Label>
        <Input
          id={`bpay-date-${billId}`}
          name="paymentDate"
          type="date"
          defaultValue={new Date().toISOString().slice(0, 10)}
          required
          className="h-8 w-36"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`bpay-amount-${billId}`} className="text-xs">
          {t("acctPurchases.common.amountUpTo", { amount: formatCents(remainingCents) })}
        </Label>
        <Input id={`bpay-amount-${billId}`} name="amount" placeholder="0" required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`bpay-account-${billId}`} className="text-xs">
          {t("acctPurchases.common.paidFrom")}
        </Label>
        <Select id={`bpay-account-${billId}`} name="paidFromAccountId" required className="h-8 w-48">
          {paidFromAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.code} — {accountDisplayName(a, lang)}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : t("acctPurchases.bill.recordPayment")}
      </Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function VoidButton({ billId }: { billId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<BillFormState, FormData>(voidBillAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="billId" value={billId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : t("acctPurchases.common.void")}
      </Button>
      {state?.error && <p className="max-w-[220px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}
