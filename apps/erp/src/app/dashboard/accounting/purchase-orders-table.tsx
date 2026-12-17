"use client";

import { useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { convertPurchaseOrderToBillAction, sendPurchaseOrderAction, voidPurchaseOrderAction, type PurchaseOrderFormState } from "./purchase-orders-actions";
import { useCanApprove } from "./role-context";

export type PurchaseOrderLineRow = { description: string; quantity: number; unitPriceCents: number; amountCents: number; accountLabel: string };
export type PurchaseOrderRow = {
  id: number;
  poNumber: string;
  vendorName: string;
  issueDate: string;
  expectedDate: string | null;
  memo: string | null;
  subtotalCents: number;
  ppnCents: number;
  totalCents: number;
  status: string;
  lines: PurchaseOrderLineRow[];
  currency: string;
  foreignTotalCents: number | null;
  convertedBillNumber: string | null;
};

const STATUS_STYLE: Record<string, string> = {
  Draft: "bg-muted text-muted-foreground",
  Sent: "bg-muted text-muted-foreground",
  ConvertedToBill: "bg-status-positive-bg text-status-positive-fg",
  Voided: "bg-destructive/10 text-destructive",
};

const STATUS_KEYS: Record<string, string> = {
  Draft: "acctPurchases.po.status.Draft",
  Sent: "acctPurchases.po.status.Sent",
  ConvertedToBill: "acctPurchases.po.status.ConvertedToBill",
  Voided: "acctPurchases.po.status.Voided",
};

export function PurchaseOrdersTable({ purchaseOrders }: { purchaseOrders: PurchaseOrderRow[] }) {
  const { t } = useLanguage();
  if (purchaseOrders.length === 0) {
    return <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">{t("acctPurchases.po.empty")}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {purchaseOrders.map((po) => <PoCard key={po.id} po={po} />)}
    </div>
  );
}

function PoCard({ po }: { po: PurchaseOrderRow }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const canApprove = useCanApprove();
  const statusLabel = STATUS_KEYS[po.status] ? t(STATUS_KEYS[po.status]) : po.status;
  return (
    <div className={`rounded-lg border p-3 ${po.status === "Voided" ? "border-border/60 bg-muted/20 opacity-70" : "border-border"}`}>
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
            <span className="text-sm font-medium">{po.poNumber}</span>
            <span className="text-sm text-muted-foreground">{po.vendorName}</span>
            <Badge className={STATUS_STYLE[po.status] ?? ""}>{statusLabel}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("acctPurchases.po.meta.issued", { date: po.issueDate })}{" "}
            {po.expectedDate && `· ${t("acctPurchases.po.meta.expected", { date: po.expectedDate })}`} · {formatCents(po.totalCents)}
            {po.currency !== "IDR" && po.foreignTotalCents !== null && ` (${formatCents(po.foreignTotalCents, po.currency)})`}
            {po.convertedBillNumber && ` · ${t("acctPurchases.po.meta.converted", { number: po.convertedBillNumber })}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {po.status === "Draft" && <StatusButton poId={po.id} action={sendPurchaseOrderAction} label={t("acctPurchases.common.send")} />}
          {canApprove && (po.status === "Draft" || po.status === "Sent") && (
            <StatusButton poId={po.id} action={voidPurchaseOrderAction} label={t("acctPurchases.common.void")} destructive />
          )}
        </div>
      </div>

      {open && (
        <div className="mt-2 flex flex-col gap-3">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody>
                {po.lines.map((line, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground">{line.description} <span className="italic">({line.accountLabel})</span></td>
                    <td className="w-16 py-1 text-right text-muted-foreground">×{line.quantity}</td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(line.amountCents)}</td>
                  </tr>
                ))}
                {po.ppnCents > 0 && (
                  <tr className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground" colSpan={2}>PPN</td>
                    <td className="w-24 py-1 pl-4 text-right">{formatCents(po.ppnCents)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {canApprove && (po.status === "Draft" || po.status === "Sent") && <ConvertForm poId={po.id} />}
        </div>
      )}
    </div>
  );
}

function StatusButton({ poId, action, label, destructive }: { poId: number; action: (state: PurchaseOrderFormState, formData: FormData) => Promise<PurchaseOrderFormState>; label: string; destructive?: boolean }) {
  const [state, formAction, pending] = useActionState<PurchaseOrderFormState, FormData>(action, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="poId" value={poId} />
      <Button type="submit" variant={destructive ? "ghost" : "outline"} size="sm" disabled={pending} className={destructive ? "text-destructive hover:text-destructive" : ""}>{pending ? "…" : label}</Button>
      {state?.error && <p className="max-w-[220px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function ConvertForm({ poId }: { poId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PurchaseOrderFormState, FormData>(convertPurchaseOrderToBillAction, undefined);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-status-positive-fg/25 bg-status-positive-bg p-2">
      <input type="hidden" name="poId" value={poId} />
      <div className="flex flex-col gap-1">
        <Label className="text-xs">{t("acctPurchases.common.billDate")}</Label>
        <Input name="billDate" type="date" defaultValue={today} required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-xs">{t("acctPurchases.common.dueDate")}</Label>
        <Input name="dueDate" type="date" required className="h-8 w-36" />
      </div>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "…" : t("acctPurchases.po.convert")}</Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}
