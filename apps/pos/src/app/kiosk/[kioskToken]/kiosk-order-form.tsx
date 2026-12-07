"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { submitKioskOrderAction, type KioskFormState } from "../../pos-actions";

type MenuItemOption = { id: number; name: string; priceCents: number; categoryId: number | null };
type CategoryOption = { id: number; name: string };
type CartLine = { menuItemId: number; quantity: number };

/**
 * The customer-facing cart itself (Phase 26). No login, no discount, no
 * payment method, PPN is always shown since a self-order customer needs
 * to see the price they'll actually be charged (see
 * submitKioskOrderAction's header comment) — this screen only builds
 * the cart and confirms the order, a staff member settles payment at
 * the till from the till's History tab afterwards.
 */
export function KioskOrderForm({
  kioskToken,
  outletName,
  categories,
  menuItems,
}: {
  kioskToken: string;
  outletName: string;
  categories: CategoryOption[];
  menuItems: MenuItemOption[];
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<KioskFormState, FormData>(submitKioskOrderAction, undefined);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [activeCategory, setActiveCategory] = useState<number | "all">("all");

  useEffect(() => {
    if (state?.success) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCart([]);
    }
  }, [state]);

  const menuItemById = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems]);
  const visibleItems = activeCategory === "all" ? menuItems : menuItems.filter((m) => m.categoryId === activeCategory);
  const subtotalCents = cart.reduce((sum, l) => sum + (menuItemById.get(l.menuItemId)?.priceCents ?? 0) * l.quantity, 0);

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

  if (state?.success) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
        <h1 className="font-heading text-2xl font-bold">{t("pos.kiosk.thanks")}</h1>
        <p className="text-lg">
          {t("pos.kiosk.orderNumber")} <span className="font-mono font-semibold">{state.success.orderNumber}</span>
        </p>
        <p className="text-muted-foreground">{formatCents(state.success.totalCents)}</p>
        <p className="max-w-sm text-sm text-muted-foreground">{t("pos.kiosk.payAtTill")}</p>
        <Button type="button" onClick={() => window.location.reload()} className="mt-2">
          {t("pos.kiosk.newOrder")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-heading text-xl font-bold">{outletName}</h1>
        <p className="text-sm text-muted-foreground">{t("pos.kiosk.subtitle")}</p>
      </div>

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
        {visibleItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => addToCart(item.id)}
            className="flex flex-col items-start gap-1 rounded-lg border border-border bg-card p-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-brand hover:bg-brand-light active:translate-y-0"
          >
            <span className="font-medium leading-tight">{item.name}</span>
            <span className="text-sm text-muted-foreground">{formatCents(item.priceCents)}</span>
          </button>
        ))}
      </div>

      <form action={formAction} className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <input type="hidden" name="kioskToken" value={kioskToken} />
        <input type="hidden" name="cartJson" value={JSON.stringify(cart)} />
        <h3 className="font-heading font-semibold">{t("pos.terminal.currentOrder")}</h3>
        {cart.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pos.terminal.emptyCart")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {cart.map((line) => {
              const item = menuItemById.get(line.menuItemId);
              if (!item) return null;
              return (
                <div key={line.menuItemId} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                  <div className="flex items-center gap-1">
                    <Button type="button" size="sm" variant="outline" className="size-7 p-0" onClick={() => setQuantity(line.menuItemId, line.quantity - 1)}>
                      −
                    </Button>
                    <span className="w-6 text-center">{line.quantity}</span>
                    <Button type="button" size="sm" variant="outline" className="size-7 p-0" onClick={() => setQuantity(line.menuItemId, line.quantity + 1)}>
                      +
                    </Button>
                  </div>
                  <span className="w-24 text-right font-medium">{formatCents(item.priceCents * line.quantity)}</span>
                </div>
              );
            })}
          </div>
        )}
        <div className="flex justify-between border-t border-border pt-2 font-heading text-base font-bold">
          <span>{t("pos.terminal.subtotal")}</span>
          <span>{formatCents(subtotalCents)}</span>
        </div>
        <p className="text-xs text-muted-foreground">{t("pos.kiosk.ppnNote")}</p>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        <Button type="submit" disabled={pending || cart.length === 0} className="mt-1">
          {pending ? t("pos.terminal.charging") : t("pos.kiosk.submit")}
        </Button>
      </form>
    </div>
  );
}
