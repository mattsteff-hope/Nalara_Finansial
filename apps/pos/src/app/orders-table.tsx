"use client";

import { useActionState, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { voidPosOrderAction, type PosFormState } from "./pos-actions";

export type OrderLineSnapshot = { description: string; quantity: number; unitPriceCents: number; amountCents: number };

export type PosOrderRow = {
  id: number;
  orderNumber: string;
  orderLabel: string | null;
  subtotalCents: number;
  discountCents: number;
  ppnCents: number;
  totalCents: number;
  paymentMethod: string | null;
  status: "Open" | "Completed" | "Voided" | "Cancelled";
  source: "Terminal" | "Kiosk";
  createdAt: string;
  lines: OrderLineSnapshot[];
};

const STATUS_STYLE: Record<string, string> = {
  Open: "bg-amber-100 text-amber-800",
  Completed: "bg-emerald-100 text-emerald-800",
  Voided: "bg-destructive/10 text-destructive",
  Cancelled: "bg-muted text-muted-foreground",
};

function VoidButton({ orderId }: { orderId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(voidPosOrderAction, undefined);
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <Input name="managerPin" placeholder="PIN manager" inputMode="numeric" maxLength={4} className="h-8 w-28" required />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "…" : t("pos.history.void")}
      </Button>
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}

export function OrdersTable({ orders, canApprove }: { orders: PosOrderRow[]; canApprove: boolean }) {
  const { t } = useLanguage();
  const [expandedId, setExpandedId] = useState<number | null>(null);

  if (orders.length === 0) {
    return <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("pos.history.empty")}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {orders.map((order) => (
        <div key={order.id} className="rounded-lg border border-border transition-colors hover:border-border/80">
          <button
            type="button"
            onClick={() => setExpandedId(expandedId === order.id ? null : order.id)}
            className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left text-sm"
          >
            <div className="flex min-w-0 flex-col">
              <span className="font-medium">
                {order.orderNumber}
                {order.orderLabel ? ` · ${order.orderLabel}` : ""}
                {order.source === "Kiosk" ? ` · ${t("pos.history.kiosk")}` : ""}
              </span>
              <span className="text-xs text-muted-foreground">
                {new Date(order.createdAt).toLocaleString("id-ID")}
                {order.paymentMethod ? ` · ${order.paymentMethod}` : ""}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Badge className={STATUS_STYLE[order.status] ?? ""}>{t(`pos.history.status.${order.status}`)}</Badge>
              <span className="font-medium">{formatCents(order.totalCents)}</span>
            </div>
          </button>
          <AnimatePresence initial={false}>
            {expandedId === order.id && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="overflow-hidden"
              >
                <div className="border-t border-border p-3 text-sm">
                  <div className="flex flex-col gap-1">
                    {order.lines.map((line, i) => (
                      <div key={i} className="flex justify-between text-muted-foreground">
                        <span>
                          {line.quantity} × {line.description}
                        </span>
                        <span>{formatCents(line.amountCents)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-col gap-0.5 border-t border-border pt-2">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("pos.terminal.subtotal")}</span>
                      <span>{formatCents(order.subtotalCents)}</span>
                    </div>
                    {order.discountCents > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">{t("pos.terminal.discountLine")}</span>
                        <span>−{formatCents(order.discountCents)}</span>
                      </div>
                    )}
                    {order.ppnCents > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">PPN</span>
                        <span>{formatCents(order.ppnCents)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-medium">
                      <span>{t("pos.terminal.total")}</span>
                      <span>{formatCents(order.totalCents)}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <a href={`/print/${order.id}`} target="_blank" rel="noopener noreferrer">
                        Print receipt
                      </a>
                    </Button>
                  </div>
                  {order.status === "Open" && (
                    <div className="mt-3">
                      <Button asChild size="sm">
                        <Link href={`/floor/${order.id}`}>{t("pos.history.settle")}</Link>
                      </Button>
                    </div>
                  )}
                  {canApprove && order.status === "Completed" && (
                    <div className="mt-3">
                      <VoidButton orderId={order.id} />
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
}
