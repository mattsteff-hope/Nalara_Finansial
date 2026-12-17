"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { payBillsBatchAction, type BillFormState } from "./bills-actions";
import type { BillRow } from "./bills-table";
import type { ExpenseAccountOption } from "./bill-form";
import { useCanApprove } from "./role-context";

/**
 * Batch Bill Payments (Phase 18) — pick several unpaid/partially-paid
 * bills, one account, one date; pays each bill's full remaining balance
 * in one bank run (one journal entry). See payBillsBatchAction in
 * bills-actions.ts.
 */
export function BatchPaymentPanel({ bills, paidFromAccounts }: { bills: BillRow[]; paidFromAccounts: ExpenseAccountOption[] }) {
  const { lang, t, tCount } = useLanguage();
  const [state, formAction, pending] = useActionState<BillFormState, FormData>(payBillsBatchAction, undefined);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const payable = useMemo(
    () =>
      bills
        .filter((b) => b.status === "Unpaid" || b.status === "PartiallyPaid")
        .map((b) => ({ ...b, remainingCents: b.netPayableCents - b.payments.reduce((sum, p) => sum + p.amountCents, 0) })),
    [bills],
  );

  const lastHandled = useRef<BillFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandled.current) {
      lastHandled.current = state;
      setSelected(new Set());
    }
  }, [state]);

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (!useCanApprove()) return null;
  if (payable.length === 0) return null;
  if (paidFromAccounts.length === 0) return null;

  const selectedTotal = payable.filter((b) => selected.has(b.id)).reduce((sum, b) => sum + b.remainingCents, 0);

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("acctPurchases.batch.heading")}</h3>
      <div className="flex flex-col gap-1 rounded-md border border-border/60">
        {payable.map((b) => (
          <label key={b.id} className="flex items-center justify-between gap-2 border-b border-border/40 px-3 py-1.5 text-sm last:border-b-0">
            <span className="flex items-center gap-2">
              <input type="checkbox" name="billIds" value={b.id} checked={selected.has(b.id)} onChange={() => toggle(b.id)} />
              {b.billNumber} — {b.vendorName}
            </span>
            <span className="text-muted-foreground">{formatCents(b.remainingCents)}</span>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="batchPaymentDate" className="text-xs">{t("je.date")}</Label>
          <Input id="batchPaymentDate" name="paymentDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required className="h-8 w-36" />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="batchPaidFromAccountId" className="text-xs">{t("acctPurchases.common.paidFrom")}</Label>
          <Select id="batchPaidFromAccountId" name="paidFromAccountId" required className="h-8 w-48">
            {paidFromAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {accountDisplayName(a, lang)}</option>)}
          </Select>
        </div>
        <Button type="submit" size="sm" disabled={pending || selected.size === 0}>
          {pending
            ? "…"
            : selected.size > 0
              ? tCount("acctPurchases.batch.payWithTotal", selected.size, { amount: formatCents(selectedTotal) })
              : tCount("acctPurchases.batch.pay", selected.size)}
        </Button>
      </div>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}
