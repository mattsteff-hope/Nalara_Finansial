"use client";

import { useActionState, useMemo, useOptimistic, useState } from "react";
import Link from "next/link";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import {
  addLineToOrderAction,
  removeLineFromOrderAction,
  sendOrderToKitchenAction,
  markLineServedAction,
  moveTableAction,
  mergeTableAction,
  splitOrderAction,
  cancelOpenOrderAction,
  settlePosOrderAction,
  type PosFormState,  setOrderCoversAction,
} from "../../pos-actions";
import { LoyaltyCustomerField, type LoyaltySettings } from "../../loyalty-customer-field";
import { pushOfflineOp } from "@/lib/offline-outbox";

type TicketLine = {
  id: number;
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  kitchenStatus: "New" | "Sent" | "Preparing" | "Ready" | "Served";
};
type TicketOrder = { id: number; orderNumber: string; orderLabel: string | null; tableId: number | null; status: "Open" | "Completed" | "Voided" | "Cancelled" };
type MenuItemOption = { id: number; name: string; priceCents: number; categoryId: number | null };
type CategoryOption = { id: number; name: string };
type DepositAccountOption = { id: number; code: string; nameEn: string };
type TableOption = { id: number; name: string };

const KITCHEN_BADGE: Record<TicketLine["kitchenStatus"], string> = {
  New: "bg-muted text-muted-foreground",
  Sent: "bg-sky-100 text-sky-800",
  Preparing: "bg-amber-100 text-amber-800",
  Ready: "bg-emerald-100 text-emerald-800",
  Served: "bg-muted text-muted-foreground",
};

const PAYMENT_METHODS = ["Cash", "Card", "QRIS", "Other"] as const;

function AddItemButton({ orderId, item, onAdd }: { orderId: number; item: MenuItemOption; onAdd: (item: MenuItemOption) => void }) {
  // Optimistic: the line renders immediately; the server action refreshes the
  // real lines and the optimistic entry is dropped once the action settles.
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(async (prev, formData) => {
    onAdd(item);
    return addLineToOrderAction(prev, formData);
  }, undefined);
  const [queued, setQueued] = useState(false);
  return (
    <form
      action={formAction}
      className="contents"
      onSubmit={(event) => {
        if (navigator.onLine) return;
        event.preventDefault();
        onAdd(item);
        pushOfflineOp({ type: "addLine", orderId, menuItemId: item.id, quantity: 1 });
        setQueued(true);
        window.setTimeout(() => setQueued(false), 2500);
      }}
    >
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="menuItemId" value={item.id} />
      <input type="hidden" name="quantity" value={1} />
      <button
        type="submit"
        disabled={pending}
        className="flex flex-col items-start gap-1 rounded-lg border border-border bg-card p-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-brand hover:bg-brand-light active:translate-y-0 disabled:opacity-60"
      >
        <span className="font-medium leading-tight">{queued ? "✓ Tersimpan offline" : item.name}</span>
        <span className="text-sm text-muted-foreground">{formatCents(item.priceCents)}</span>
      </button>
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}

function RemoveLineButton({ lineId, orderId }: { lineId: number; orderId: number }) {
  const { t } = useLanguage();
  const [, formAction, pending] = useActionState<PosFormState, FormData>(removeLineFromOrderAction, undefined);
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (navigator.onLine) return;
        event.preventDefault();
        pushOfflineOp({ type: "removeLine", lineId });
      }}
    >
      <input type="hidden" name="lineId" value={lineId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending} className="size-7 p-0">
        {pending ? "…" : "✕"}
      </Button>
      <span className="sr-only">{t("pos.ticket.removeLine")}</span>
    </form>
  );
}

function MarkServedButton({ lineId }: { lineId: number }) {
  const { t } = useLanguage();
  const [, formAction, pending] = useActionState<PosFormState, FormData>(markLineServedAction, undefined);
  return (
    <form action={formAction}>
      <input type="hidden" name="lineId" value={lineId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "…" : t("pos.ticket.markServed")}
      </Button>
    </form>
  );
}

export function FloorTicket({
  order,
  outletName,
  companyName,
  lines,
  menuItems,
  categories,
  depositAccounts,
  availableTables,
  subtotalCents,
  covers,
  paxRequired,
  taxMode,
  taxRateBps,
  loyaltySettings,
  mergeTargets,
}: {
  order: TicketOrder;
  outletName: string;
  companyName: string;
  lines: TicketLine[];
  menuItems: MenuItemOption[];
  categories: CategoryOption[];
  depositAccounts: DepositAccountOption[];
  availableTables: TableOption[];
  subtotalCents: number;
  covers: number | null;
  paxRequired: boolean;
  taxMode: "PB1" | "PPN" | "NONE";
  taxRateBps: number;
  loyaltySettings: LoyaltySettings | null;
  mergeTargets: { id: number; label: string }[];
}) {
  const { t } = useLanguage();
  const [activeCategory, setActiveCategory] = useState<number | "all">("all");
  const [selectedLineIds, setSelectedLineIds] = useState<number[]>([]);
  const [discountInput, setDiscountInput] = useState("");
  const [redemptionCents, setRedemptionCents] = useState(0);

  const [sendState, sendAction, sendPending] = useActionState<PosFormState, FormData>(sendOrderToKitchenAction, undefined);
  const [moveState, moveAction, movePending] = useActionState<PosFormState, FormData>(moveTableAction, undefined);
  const [mergeState, mergeAction, mergePending] = useActionState<PosFormState, FormData>(mergeTableAction, undefined);
  const [splitState, splitAction, splitPending] = useActionState<PosFormState, FormData>(splitOrderAction, undefined);
  const [cancelState, cancelAction, cancelPending] = useActionState<PosFormState, FormData>(cancelOpenOrderAction, undefined);
  const [settleState, settleAction, settlePending] = useActionState<PosFormState, FormData>(settlePosOrderAction, undefined);
  const [coversState, coversAction, coversPending] = useActionState<PosFormState, FormData>(setOrderCoversAction, undefined);
  const [settledOffline, setSettledOffline] = useState(false);
  const [optimisticLines, addOptimisticLine] = useOptimistic<TicketLine[], TicketLine>(lines, (state, line) => [...state, line]);
  const pendingOptimisticCents = optimisticLines.filter((line) => line.id < 0).reduce((sum, line) => sum + line.amountCents, 0);
  const baseSubtotalCents = subtotalCents + pendingOptimisticCents;
  const hasPendingOptimistic = optimisticLines.some((line) => line.id < 0);

  function printOfflineReceipt(paymentMethod: string) {
    const receiptLines = lines
      .map((line) => `<tr><td>${line.quantity}× ${line.description}</td><td style="text-align:right">${formatCents(line.amountCents)}</td></tr>`)
      .join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Struk ${order.orderNumber}</title>
      <style>body{font-family:ui-monospace,monospace;font-size:11px;width:280px;margin:0 auto;padding:8px}
      h1{font-size:12px;text-align:center;margin:0}.c{text-align:center}.b{border-top:1px dashed #000;margin:6px 0;padding-top:4px}
      table{width:100%;border-collapse:collapse}.t{font-weight:bold;font-size:13px}</style></head><body>
      <h1>${companyName}</h1><p class="c">${outletName}</p>
      <p class="c">${order.orderNumber}</p>
      <p class="c">${new Date().toLocaleString("id-ID")}</p>
      <div class="b"><table>${receiptLines}</table></div>
      <div class="b">
        <table>
          <tr><td>Subtotal</td><td style="text-align:right">${formatCents(subtotalCents)}</td></tr>
          ${discountCents > 0 ? `<tr><td>Diskon</td><td style="text-align:right">-${formatCents(discountCents)}</td></tr>` : ""}
          ${estimatedPpn > 0 ? `<tr><td>${taxMode}</td><td style="text-align:right">${formatCents(estimatedPpn)}</td></tr>` : ""}
          <tr class="t"><td>TOTAL</td><td style="text-align:right">${formatCents(estimatedTotal)}</td></tr>
        </table>
      </div>
      <p class="c">${paymentMethod} · ${settledOffline ? "settled offline" : ""}</p>
      <p class="c">Terima kasih!</p></body></html>`;
    const win = window.open("", "_blank", "width=420,height=720");
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  }

  const visibleMenuItems = activeCategory === "all" ? menuItems : menuItems.filter((m) => m.categoryId === activeCategory);
  const hasNewLines = optimisticLines.some((l) => l.kitchenStatus === "New");
  // An empty tab has nothing sent to the kitchen, so it must be cancellable too
  // (lines.every on an empty array is true); otherwise a newly opened tab can
  // never be closed. The server action still rejects orders with sent lines.
  const allLinesNew = optimisticLines.every((l) => l.kitchenStatus === "New");

  const discountCents = Math.min(parseAmountToCents(discountInput || "0") ?? 0, baseSubtotalCents);
  // Manual discount only — the ceiling passed to LoyaltyCustomerField, which
  // computes its own redemption on top of this, never past it.
  const preRedemptionSubtotal = Math.max(0, baseSubtotalCents - discountCents);
  const discountedSubtotal = Math.max(0, preRedemptionSubtotal - redemptionCents);
  const estimatedPpn = taxMode === "NONE" ? 0 : Math.round(discountedSubtotal * (taxRateBps / 10000));
  const estimatedTotal = discountedSubtotal + estimatedPpn;

  const lineIdsJson = useMemo(() => JSON.stringify(selectedLineIds), [selectedLineIds]);

  function toggleLineSelected(lineId: number) {
    setSelectedLineIds((prev) => (prev.includes(lineId) ? prev.filter((id) => id !== lineId) : [...prev, lineId]));
  }

  if (order.status !== "Open") {
    return (
      <div className="flex flex-col gap-3">
        <Link href="/" className="text-sm text-brand underline-offset-4 hover:underline">
          {t("pos.ticket.backToFloor")}
        </Link>
        <p className="text-sm text-muted-foreground">{t(`pos.history.status.${order.status}`)}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/" className="text-sm text-brand underline-offset-4 hover:underline">
            {t("pos.ticket.backToFloor")}
          </Link>
          <h1 className="font-heading text-lg font-bold">
            {order.orderNumber}
            {order.orderLabel ? ` · ${order.orderLabel}` : ""}
          </h1>
          <p className="text-xs text-muted-foreground">{outletName}</p>
          <form
            action={coversAction}
            className="mt-2 flex flex-wrap items-center gap-2 text-xs"
            onSubmit={(event) => {
              if (navigator.onLine) return;
              event.preventDefault();
              const covers = Number(new FormData(event.currentTarget).get("covers"));
              if (!Number.isInteger(covers) || covers < 1) return;
              pushOfflineOp({ type: "setCovers", orderId: order.id, covers });
            }}
          >
            <input type="hidden" name="orderId" value={order.id} />
            <Label htmlFor="covers" className="text-xs">Guests (pax)</Label>
            <Input id="covers" name="covers" type="number" min={1} max={100} defaultValue={covers ?? ""} required className="h-8 w-20" />
            <Button type="submit" size="sm" variant="outline" disabled={coversPending}>
              {coversPending ? "…" : "Save"}
            </Button>
            {paxRequired && (covers === null || covers < 1) && <span className="text-destructive">required before sending</span>}
            {coversState?.error && <span className="text-destructive">{coversState.error}</span>}
            {coversState?.success && <span className="text-emerald-600">{coversState.success}</span>}
          </form>
        </div>
        <div className="flex items-center gap-2">
        <a
          href={`/print/${order.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-brand underline-offset-4 hover:underline"
        >
          Print bill
        </a>
        <form action={cancelAction}>
          <input type="hidden" name="orderId" value={order.id} />
          <Button type="submit" size="sm" variant="outline" disabled={cancelPending || hasPendingOptimistic || !allLinesNew}>
            {cancelPending ? "…" : t("pos.ticket.cancelTab")}
          </Button>
        </form>
        </div>
      </div>
      {cancelState?.error && <p className="text-sm text-destructive">{cancelState.error}</p>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={activeCategory === "all" ? "default" : "outline"} onClick={() => setActiveCategory("all")}>
              {t("pos.terminal.all")}
            </Button>
            {categories.map((c) => (
              <Button key={c.id} type="button" size="sm" variant={activeCategory === c.id ? "default" : "outline"} onClick={() => setActiveCategory(c.id)}>
                {c.name}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {visibleMenuItems.map((item) => (
              <AddItemButton key={item.id} orderId={order.id} item={item} onAdd={(picked) => addOptimisticLine({ id: -Date.now() - Math.floor(Math.random() * 1000), description: picked.name, quantity: 1, unitPriceCents: picked.priceCents, amountCents: picked.priceCents, kitchenStatus: "New" })} />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <h3 className="font-heading font-semibold">{t("pos.terminal.currentOrder")}</h3>
          {optimisticLines.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("pos.terminal.emptyCart")}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {optimisticLines.map((line) => (
                <div key={line.id} className="flex items-center justify-between gap-2 text-sm">
                  <label className="flex min-w-0 flex-1 items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1 size-4"
                      checked={line.id > 0 && selectedLineIds.includes(line.id)}
                      disabled={line.id < 0}
                      onChange={() => toggleLineSelected(line.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {line.quantity} × {line.description}
                      </p>
                      {line.id < 0 ? (
                        <Badge className="mt-0.5 bg-muted text-muted-foreground">Menyimpan…</Badge>
                      ) : (
                        <Badge className={`mt-0.5 ${KITCHEN_BADGE[line.kitchenStatus]}`}>{t(`pos.kitchen.status.${line.kitchenStatus}`)}</Badge>
                      )}
                    </span>
                  </label>
                  <span className="w-20 shrink-0 text-right font-medium">{formatCents(line.amountCents)}</span>
                  {line.id > 0 && line.kitchenStatus === "New" && <RemoveLineButton lineId={line.id} orderId={order.id} />}
                  {line.id > 0 && line.kitchenStatus === "Ready" && <MarkServedButton lineId={line.id} />}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <form
              action={sendAction}
              onSubmit={(event) => {
                if (navigator.onLine) return;
                event.preventDefault();
                pushOfflineOp({ type: "sendKitchen", orderId: order.id });
              }}
            >
              <input type="hidden" name="orderId" value={order.id} />
              <Button type="submit" size="sm" disabled={sendPending || hasPendingOptimistic || !hasNewLines || (paxRequired && order.tableId !== null && (!covers || covers < 1))}>
                {sendPending ? "…" : t("pos.ticket.sendToKitchen")}
              </Button>
            </form>
            <form
              action={splitAction}
              className="flex items-center gap-2"
              onSubmit={(event) => {
                if (navigator.onLine) return;
                event.preventDefault();
                if (selectedLineIds.length === 0) return;
                pushOfflineOp({ type: "splitOrder", orderId: order.id, lineIds: selectedLineIds });
              }}
            >
              <input type="hidden" name="orderId" value={order.id} />
              <input type="hidden" name="lineIdsJson" value={lineIdsJson} />
              <Button type="submit" size="sm" variant="outline" disabled={splitPending || selectedLineIds.length === 0}>
                {splitPending ? "…" : t("pos.ticket.splitSelected")}
              </Button>
            </form>
          </div>
          {sendState?.error && <p className="text-sm text-destructive">{sendState.error}</p>}
          {splitState?.error && <p className="text-sm text-destructive">{splitState.error}</p>}

          {order.tableId !== null && availableTables.length > 0 && (
            <form
              action={moveAction}
              className="flex items-center gap-2 border-t border-border pt-2"
              onSubmit={(event) => {
                if (navigator.onLine) return;
                const newTableId = Number(new FormData(event.currentTarget).get("newTableId"));
                if (!Number.isInteger(newTableId)) return;
                event.preventDefault();
                pushOfflineOp({ type: "moveTable", orderId: order.id, newTableId });
              }}
            >
              <input type="hidden" name="orderId" value={order.id} />
              <Select name="newTableId" defaultValue="" required className="flex-1">
                <option value="" disabled>
                  {t("pos.ticket.moveTo")}
                </option>
                {availableTables.map((tbl) => (
                  <option key={tbl.id} value={tbl.id}>
                    {tbl.name}
                  </option>
                ))}
              </Select>
              <Button type="submit" size="sm" variant="outline" disabled={movePending}>
                {movePending ? "…" : t("pos.ticket.move")}
              </Button>
            </form>
          )}
          {moveState?.error && <p className="text-sm text-destructive">{moveState.error}</p>}

          {mergeTargets.length > 0 && (
            <form
              action={mergeAction}
              className="flex flex-col gap-2 border-t border-border pt-2"
              onSubmit={(event) => {
                if (navigator.onLine) return;
                const targetOrderId = Number(new FormData(event.currentTarget).get("targetOrderId"));
                if (!Number.isInteger(targetOrderId)) return;
                event.preventDefault();
                pushOfflineOp({ type: "mergeTable", orderId: order.id, targetOrderId });
              }}
            >
              <input type="hidden" name="orderId" value={order.id} />
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("pos.floor.merge.title")}</p>
              <Select name="targetOrderId" defaultValue="" required>
                <option value="" disabled>
                  {t("pos.floor.merge.target")}
                </option>
                {mergeTargets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.label} · {target.id}
                  </option>
                ))}
              </Select>
              <Button type="submit" size="sm" variant="outline" disabled={mergePending}>
                {mergePending ? "…" : t("pos.floor.merge.button")}
              </Button>
              <p className="text-xs text-muted-foreground">{t("pos.floor.merge.hint")}</p>
              {mergeState?.error && <p className="text-sm text-destructive">{mergeState.error}</p>}
            </form>
          )}

          <form
            action={settleAction}
            className="flex flex-col gap-2 border-t border-border pt-3"
            onSubmit={(event) => {
              if (navigator.onLine) return;
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const depositAccountId = Number(form.get("depositAccountId"));
              if (!Number.isInteger(depositAccountId)) return;
              const paymentMethod = String(form.get("paymentMethod") ?? "Cash");
              pushOfflineOp({
                type: "settleOrder",
                orderId: order.id,
                discount: String(form.get("discount") ?? "0"),
                paymentMethod,
                depositAccountId,
              });
              setSettledOffline(true);
              printOfflineReceipt(paymentMethod);
            }}
          >
            <input type="hidden" name="orderId" value={order.id} />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="discount">{t("pos.terminal.discount")}</Label>
              <Input id="discount" name="discount" inputMode="decimal" placeholder="0" value={discountInput} onChange={(e) => setDiscountInput(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              
              {taxMode === "NONE" ? "Tanpa pajak" : `${taxMode} ${(taxRateBps / 100).toFixed(0)}% diterapkan otomatis`}
            </label>
            <LoyaltyCustomerField loyaltySettings={loyaltySettings} availableForRedemptionCents={preRedemptionSubtotal} onRedemptionChange={setRedemptionCents} />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="paymentMethod">{t("pos.terminal.paymentMethod")}</Label>
              <Select id="paymentMethod" name="paymentMethod" defaultValue="Cash" required>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`pos.payment.${m}`)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="depositAccountId">{t("pos.terminal.depositedInto")}</Label>
              <Select id="depositAccountId" name="depositAccountId" required defaultValue="">
                <option value="" disabled>
                  {t("pos.terminal.chooseAccount")}
                </option>
                {depositAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} {a.nameEn}
                  </option>
                ))}
              </Select>
            </div>
            <div className="mt-1 flex flex-col gap-1 border-t border-border pt-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("pos.terminal.subtotal")}</span>
                <span>{formatCents(baseSubtotalCents)}</span>
              </div>
              {discountCents > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("pos.terminal.discountLine")}</span>
                  <span>−{formatCents(discountCents)}</span>
                </div>
              )}
              {redemptionCents > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("pos.loyalty.redeemLine")}</span>
                  <span>−{formatCents(redemptionCents)}</span>
                </div>
              )}
              {taxMode !== "NONE" && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{taxMode}</span>
                  <span>{formatCents(estimatedPpn)}</span>
                </div>
              )}
              <div className="flex justify-between font-heading text-base font-bold">
                <span>{t("pos.terminal.total")}</span>
                <span>{formatCents(estimatedTotal)}</span>
              </div>
            </div>
            {settledOffline && (
              <p className="rounded-md bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                Pembayaran tersimpan offline — akan disinkronkan saat online.
                <button type="button" onClick={() => printOfflineReceipt("")} className="ml-2 font-bold underline underline-offset-2">Cetak ulang struk</button>
              </p>
            )}
            {settleState?.error && <p className="text-sm text-destructive">{settleState.error}</p>}
            {settleState?.success && <p className="text-sm text-emerald-600">{settleState.success}</p>}
            <Button type="submit" disabled={settlePending || lines.length === 0} className="mt-1">
              {settlePending ? t("pos.terminal.charging") : t("pos.terminal.completeSale", { amount: formatCents(estimatedTotal) })}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
