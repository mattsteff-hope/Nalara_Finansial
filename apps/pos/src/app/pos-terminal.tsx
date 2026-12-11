"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { quickSaleAction, type PosFormState } from "./pos-actions";
import { LoyaltyCustomerField, type LoyaltySettings } from "./loyalty-customer-field";

export type MenuItemForSale = {
  id: number;
  name: string;
  priceCents: number;
  categoryId: number | null;
  isTaxable: boolean;
  isTracked: boolean;
};

export type PosCategoryOption = { id: number; name: string };
export type DepositAccountOption = { id: number; code: string; nameEn: string };

type CartLine = { menuItemId: number; quantity: number };

const PAYMENT_METHODS = ["Cash", "Card", "QRIS", "Other"] as const;
const TERMINAL_DRAFT_KEY = "nalara-pos-terminal-draft";
const OFFLINE_QUEUE_KEY = "nalara-pos-offline-queue";

type QueuedSale = {
  cartJson: string;
  warehouseId: string;
  orderLabel: string;
  discount: string;
  paymentMethod: string;
  depositAccountId: string;
};

/**
 * POS terminal: menu tiles on the left, the running order + checkout on the
 * right. Cart state stays client-side and is submitted as one JSON payload to
 * quickSaleAction (see pos-actions.ts's header comment).
 */
export function PosTerminal({
  menuItems,
  categories,
  depositAccounts,
  warehouseId,
  loyaltySettings,
  taxMode,
  taxRateBps,
}: {
  menuItems: MenuItemForSale[];
  categories: PosCategoryOption[];
  depositAccounts: DepositAccountOption[];
  warehouseId: number;
  loyaltySettings: LoyaltySettings | null;
  taxMode: "PB1" | "PPN" | "NONE";
  taxRateBps: number;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(quickSaleAction, undefined);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [activeCategory, setActiveCategory] = useState<number | "all">("all");
  const [discountInput, setDiscountInput] = useState("");
  const [redemptionCents, setRedemptionCents] = useState(0);
  const [queuedCount, setQueuedCount] = useState(0);
  const [offlineNote, setOfflineNote] = useState<string | null>(null);
  const [replaying, setReplaying] = useState(false);

  // React 19 does not resync controlled state after a successful action.
  useEffect(() => {
    if (state?.success) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCart([]);
      setDiscountInput("");
    }
  }, [state]);

  // Restore an unsent cart after a reload / dropped connection, and count any
  // sales queued while offline.
  useEffect(() => {
    try {
      const draft = localStorage.getItem(TERMINAL_DRAFT_KEY);
      if (draft) {
        const parsed = JSON.parse(draft) as { cart?: CartLine[]; discountInput?: string };
        if (Array.isArray(parsed.cart)) setCart(parsed.cart);
        if (typeof parsed.discountInput === "string") setDiscountInput(parsed.discountInput);
      }
      const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) ?? "[]") as QueuedSale[];
      if (Array.isArray(queue)) setQueuedCount(queue.length);
    } catch {
      // storage is optional
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(TERMINAL_DRAFT_KEY, JSON.stringify({ cart, discountInput }));
    } catch {
      // ignore
    }
  }, [cart, discountInput]);

  function readQueue(): QueuedSale[] {
    try {
      const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) ?? "[]");
      return Array.isArray(queue) ? (queue as QueuedSale[]) : [];
    } catch {
      return [];
    }
  }

  function handleOfflineSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (navigator.onLine) return;
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const queue = readQueue();
    queue.push({
      cartJson: String(formData.get("cartJson") ?? "[]"),
      warehouseId: String(formData.get("warehouseId") ?? ""),
      orderLabel: String(formData.get("orderLabel") ?? ""),
      discount: String(formData.get("discount") ?? "0"),
      paymentMethod: String(formData.get("paymentMethod") ?? "Cash"),
      depositAccountId: String(formData.get("depositAccountId") ?? ""),
    });
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    } catch {
      // ignore
    }
    setQueuedCount(queue.length);
    setCart([]);
    setDiscountInput("");
    setOfflineNote(`Transaksi disimpan offline (${queue.length} di antrean). Klik "Kirim antrean" saat online.`);
  }

  function replayQueue() {
    const queue = readQueue();
    if (queue.length === 0) return;
    setReplaying(true);
    for (const sale of queue) {
      const formData = new FormData();
      formData.set("cartJson", sale.cartJson);
      formData.set("warehouseId", sale.warehouseId);
      formData.set("orderLabel", sale.orderLabel);
      formData.set("discount", sale.discount);
      formData.set("paymentMethod", sale.paymentMethod);
      formData.set("depositAccountId", sale.depositAccountId);
      formAction(formData);
    }
    try {
      localStorage.removeItem(OFFLINE_QUEUE_KEY);
    } catch {
      // ignore
    }
    setQueuedCount(0);
    setReplaying(false);
    setOfflineNote(`${queue.length} transaksi offline dikirim.`);
  }

  const menuItemById = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems]);
  const visibleItems = activeCategory === "all" ? menuItems : menuItems.filter((m) => m.categoryId === activeCategory);

  function addToCart(menuItemId: number) {
    setCart((prev) => {
      const existing = prev.find((l) => l.menuItemId === menuItemId);
      if (existing) return prev.map((l) => (l.menuItemId === menuItemId ? { ...l, quantity: l.quantity + 1 } : l));
      return [...prev, { menuItemId, quantity: 1 }];
    });
  }

  function setQuantity(menuItemId: number, quantity: number) {
    setCart((prev) => {
      if (quantity <= 0) return prev.filter((l) => l.menuItemId !== menuItemId);
      return prev.map((l) => (l.menuItemId === menuItemId ? { ...l, quantity } : l));
    });
  }

  const subtotalCents = cart.reduce((sum, l) => sum + (menuItemById.get(l.menuItemId)?.priceCents ?? 0) * l.quantity, 0);
  const discountCents = Math.min(parseAmountToCents(discountInput || "0") ?? 0, subtotalCents);
  const preRedemptionSubtotal = Math.max(0, subtotalCents - discountCents);
  const discountedSubtotal = Math.max(0, preRedemptionSubtotal - redemptionCents);
  const taxableSubtotal = cart.reduce((sum, l) => {
    const item = menuItemById.get(l.menuItemId);
    return item?.isTaxable ? sum + item.priceCents * l.quantity : sum;
  }, 0);
  const taxableShare = subtotalCents > 0 ? taxableSubtotal / subtotalCents : 0;
  const estimatedPpn = taxMode === "NONE" ? 0 : Math.round(Math.round(discountedSubtotal * taxableShare) * (taxRateBps / 10000));
  const estimatedTotal = discountedSubtotal + estimatedPpn;
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  const categoryPill = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
      active
        ? "border-brand bg-brand text-brand-foreground shadow-sm"
        : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
    }`;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_380px]">
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setActiveCategory("all")} className={categoryPill(activeCategory === "all")}>
            {t("pos.terminal.all")}
          </button>
          {categories.map((category) => (
            <button key={category.id} type="button" onClick={() => setActiveCategory(category.id)} className={categoryPill(activeCategory === category.id)}>
              {category.name}
            </button>
          ))}
        </div>

        {visibleItems.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">{t("pos.terminal.noItems")}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
            {visibleItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => addToCart(item.id)}
                className="group flex min-h-[88px] flex-col justify-between rounded-xl border border-border bg-card p-3 text-left shadow-[0_1px_2px_rgba(28,25,21,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md active:translate-y-0 active:scale-[0.99]"
              >
                <span className="flex items-start justify-between gap-1.5">
                  <span className="text-[12.5px] font-semibold leading-tight text-foreground">{item.name}</span>
                  {item.isTracked && (
                    <Badge className="shrink-0 bg-muted px-1.5 py-0 text-[8.5px] font-semibold text-muted-foreground">{t("pos.terminal.tracked")}</Badge>
                  )}
                </span>
                <span className="flex items-end justify-between gap-1">
                  <span className="text-[12.5px] font-extrabold text-brand">{formatCents(item.priceCents)}</span>
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border border-border text-sm font-bold text-muted-foreground transition-colors group-hover:border-brand group-hover:bg-brand group-hover:text-brand-foreground">
                    +
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <form action={formAction} onSubmit={handleOfflineSubmit} className="sticky top-20 flex h-fit flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
          <h3 className="font-heading text-[15px] font-extrabold">{t("pos.terminal.currentOrder")}</h3>
          <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10.5px] font-bold text-brand">{itemCount} item</span>
        </div>
        <input type="hidden" name="cartJson" value={JSON.stringify(cart)} />
        <input type="hidden" name="warehouseId" value={warehouseId} />

        <div className="flex flex-col gap-1">
          <Label htmlFor="orderLabel" className="text-[10.5px] uppercase tracking-wide text-muted-foreground">
            {t("pos.terminal.orderLabel")}
          </Label>
          <Input id="orderLabel" name="orderLabel" placeholder={t("pos.terminal.orderLabelPlaceholder")} className="h-9" />
        </div>

        {cart.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-[11.5px] text-muted-foreground">{t("pos.terminal.emptyCart")}</p>
        ) : (
          <div className="flex max-h-[34vh] flex-col gap-1.5 overflow-y-auto pr-1">
            {cart.map((line) => {
              const item = menuItemById.get(line.menuItemId);
              if (!item) return null;
              return (
                <div key={line.menuItemId} className="flex items-center gap-2 rounded-lg bg-muted/60 px-2 py-1.5 dark:bg-black/20">
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setQuantity(line.menuItemId, line.quantity - 1)}
                      className="grid size-6 place-items-center rounded-md border border-border bg-card text-xs font-bold hover:bg-accent active:scale-95"
                    >
                      −
                    </button>
                    <span className="w-5 text-center text-[11.5px] font-bold tabular-nums">{line.quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity(line.menuItemId, line.quantity + 1)}
                      className="grid size-6 place-items-center rounded-md border border-border bg-card text-xs font-bold hover:bg-accent active:scale-95"
                    >
                      +
                    </button>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold leading-tight">{item.name}</p>
                    <p className="text-[9.5px] text-muted-foreground">{formatCents(item.priceCents)} {t("pos.terminal.each")}</p>
                  </div>
                  <span className="shrink-0 text-[11.5px] font-bold tabular-nums">{formatCents(item.priceCents * line.quantity)}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="discount" className="text-[10.5px] uppercase tracking-wide text-muted-foreground">
              {t("pos.terminal.discount")}
            </Label>
            <Input id="discount" name="discount" inputMode="decimal" placeholder="0" value={discountInput} onChange={(e) => setDiscountInput(e.target.value)} className="h-9" />
          </div>
          <div className="flex flex-col justify-end gap-1">
            <p className="text-[9.5px] leading-tight text-muted-foreground">
              {taxMode === "NONE" ? "Tanpa pajak" : `${taxMode} ${(taxRateBps / 100).toFixed(0)}% otomatis`}
            </p>
          </div>
        </div>

        <LoyaltyCustomerField loyaltySettings={loyaltySettings} availableForRedemptionCents={preRedemptionSubtotal} onRedemptionChange={setRedemptionCents} />

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="paymentMethod" className="text-[10.5px] uppercase tracking-wide text-muted-foreground">
              {t("pos.terminal.paymentMethod")}
            </Label>
            <Select id="paymentMethod" name="paymentMethod" defaultValue="Cash" required className="h-9">
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {t(`pos.payment.${method}`)}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="depositAccountId" className="text-[10.5px] uppercase tracking-wide text-muted-foreground">
              {t("pos.terminal.depositedInto")}
            </Label>
            <Select id="depositAccountId" name="depositAccountId" required defaultValue="" className="h-9">
              <option value="" disabled>
                {t("pos.terminal.chooseAccount")}
              </option>
              {depositAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.code} {account.nameEn}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="mt-1 flex flex-col gap-1 border-t border-border pt-2.5 text-[12px]">
          <div className="flex justify-between text-muted-foreground">
            <span>{t("pos.terminal.subtotal")}</span>
            <span className="tabular-nums text-foreground">{formatCents(subtotalCents)}</span>
          </div>
          {discountCents > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>{t("pos.terminal.discountLine")}</span>
              <span className="tabular-nums text-foreground">−{formatCents(discountCents)}</span>
            </div>
          )}
          {redemptionCents > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>{t("pos.loyalty.redeemLine")}</span>
              <span className="tabular-nums text-foreground">−{formatCents(redemptionCents)}</span>
            </div>
          )}
          {taxMode !== "NONE" && (
            <div className="flex justify-between text-muted-foreground">
              <span>{taxMode}</span>
              <span className="tabular-nums text-foreground">{formatCents(estimatedPpn)}</span>
            </div>
          )}
          <div className="mt-1 flex items-end justify-between border-t border-dashed border-border pt-2">
            <span className="font-heading text-[13px] font-extrabold">{t("pos.terminal.total")}</span>
            <span className="font-heading text-xl font-extrabold tabular-nums text-brand">{formatCents(estimatedTotal)}</span>
          </div>
        </div>

        {state?.error && <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-[11px] text-destructive">{state.error}</p>}
        {state?.success && <p className="rounded-md bg-emerald-500/10 px-2 py-1.5 text-[11px] text-emerald-600 dark:text-emerald-300">{state.success}</p>}

        {offlineNote && <p className="rounded-md bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">{offlineNote}</p>}
        <Button type="submit" disabled={pending || cart.length === 0} className="mt-1 h-11 w-full text-[12.5px] font-extrabold transition-transform active:scale-[0.99]">
          {pending ? t("pos.terminal.charging") : t("pos.terminal.completeSale", { amount: formatCents(estimatedTotal) })}
        </Button>
        {queuedCount > 0 && (
          <button
            type="button"
            onClick={replayQueue}
            disabled={replaying || !navigator.onLine}
            className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[11px] font-semibold text-amber-700 disabled:opacity-60 dark:text-amber-300"
          >
            {replaying ? "Mengirim…" : `Kirim antrean offline (${queuedCount})`}
          </button>
        )}
      </form>
    </div>
  );
}
