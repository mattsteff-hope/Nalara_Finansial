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

/**
 * The POS terminal itself — a menu grid on the left, cart + checkout on
 * the right. The cart lives entirely in client state (like the dynamic
 * line rows on the Journal Entry / Invoice forms) and is submitted as
 * one JSON payload to createPosOrderAction, rather than as an
 * incrementally-persisted "open order" — see pos-actions.ts's header
 * comment for why.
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

  // React 19 doesn't resync a form's own controlled state after a
  // successful action (only uncontrolled fields reset automatically) —
  // documented gotcha from Phase 10, see tech_stack memory. Clear the
  // cart only on a genuine new success, keyed on the state's identity.
  useEffect(() => {
    if (state?.success) {
      // Synchronizing with the Server Action's result (an external
      // system, per the comment above), not a value derivable during
      // render — genuinely needs the effect.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCart([]);
      setDiscountInput("");
      }
  }, [state]);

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
  // Manual discount only — the ceiling passed to LoyaltyCustomerField, which
  // computes its own redemption on top of this, never past it.
  const preRedemptionSubtotal = Math.max(0, subtotalCents - discountCents);
  const discountedSubtotal = Math.max(0, preRedemptionSubtotal - redemptionCents);
  const taxableSubtotal = cart.reduce((sum, l) => {
    const item = menuItemById.get(l.menuItemId);
    return item?.isTaxable ? sum + item.priceCents * l.quantity : sum;
  }, 0);
  const taxableShare = subtotalCents > 0 ? taxableSubtotal / subtotalCents : 0;
  const estimatedPpn = taxMode === "NONE" ? 0 : Math.round(Math.round(discountedSubtotal * taxableShare) * (taxRateBps / 10000));
  const estimatedTotal = discountedSubtotal + estimatedPpn;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={activeCategory === "all" ? "default" : "outline"} onClick={() => setActiveCategory("all")} className="transition-colors">
            {t("pos.terminal.all")}
          </Button>
          {categories.map((c) => (
            <Button
              key={c.id}
              type="button"
              size="sm"
              variant={activeCategory === c.id ? "default" : "outline"}
              onClick={() => setActiveCategory(c.id)}
              className="transition-colors"
            >
              {c.name}
            </Button>
          ))}
        </div>
        {visibleItems.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {t("pos.terminal.noItems")}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {visibleItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => addToCart(item.id)}
                className="flex flex-col items-start gap-1 rounded-lg border border-border bg-card p-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-brand hover:bg-brand-light hover:shadow-sm active:translate-y-0"
              >
                <span className="font-medium leading-tight">{item.name}</span>
                <span className="text-sm text-muted-foreground">{formatCents(item.priceCents)}</span>
                {item.isTracked && <Badge className="mt-1 bg-muted text-[10px] text-muted-foreground">{t("pos.terminal.tracked")}</Badge>}
              </button>
            ))}
          </div>
        )}
      </div>

      <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <h3 className="font-heading font-semibold">{t("pos.terminal.currentOrder")}</h3>
        <input type="hidden" name="cartJson" value={JSON.stringify(cart)} />
        <input type="hidden" name="warehouseId" value={warehouseId} />

        {cart.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pos.terminal.emptyCart")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {cart.map((line) => {
              const item = menuItemById.get(line.menuItemId);
              if (!item) return null;
              return (
                <div key={line.menuItemId} className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatCents(item.priceCents)} {t("pos.terminal.each")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="size-7 p-0 transition-transform active:scale-90"
                      onClick={() => setQuantity(line.menuItemId, line.quantity - 1)}
                    >
                      −
                    </Button>
                    <span className="w-6 text-center">{line.quantity}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="size-7 p-0 transition-transform active:scale-90"
                      onClick={() => setQuantity(line.menuItemId, line.quantity + 1)}
                    >
                      +
                    </Button>
                  </div>
                  <span className="w-24 text-right font-medium">{formatCents(item.priceCents * line.quantity)}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="orderLabel">{t("pos.terminal.orderLabel")}</Label>
          <Input id="orderLabel" name="orderLabel" placeholder={t("pos.terminal.orderLabelPlaceholder")} />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="discount">{t("pos.terminal.discount")}</Label>
          <Input id="discount" name="discount" inputMode="decimal" placeholder="0" value={discountInput} onChange={(e) => setDiscountInput(e.target.value)} />
        </div>

        <p className="text-xs text-muted-foreground">
          {taxMode === "NONE" ? "Tanpa pajak" : `${taxMode} ${(taxRateBps / 100).toFixed(0)}% diterapkan otomatis`}
        </p>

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

        <div className="mt-2 flex flex-col gap-1 border-t border-border pt-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("pos.terminal.subtotal")}</span>
            <span>{formatCents(subtotalCents)}</span>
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

        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}

        <Button type="submit" disabled={pending || cart.length === 0} className="mt-1 transition-transform active:scale-[0.98]">
          {pending ? t("pos.terminal.charging") : t("pos.terminal.completeSale", { amount: formatCents(estimatedTotal) })}
        </Button>
      </form>
    </div>
  );
}
