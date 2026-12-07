"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { maxRedeemablePoints, redemptionValueCents } from "@/lib/pos";
import { searchLoyaltyCustomersAction, type LoyaltyCustomerLookup } from "./pos-actions";

export type LoyaltySettings = { enabled: boolean; earnRateCents: number; redeemValueCents: number };

/**
 * Customer lookup + points redemption (Phase 27), embedded directly
 * inside the quick-sale and settle-tab forms rather than a separate
 * step, so picking a customer and applying their points happens in the
 * same checkout flow as everything else. Reuses the ERP customers
 * table via searchLoyaltyCustomersAction, there is no separate
 * POS-only customer directory. Renders nothing when the company hasn't
 * turned the loyalty program on, so a company that never opts in sees
 * no trace of this at checkout. The two hidden inputs, customerId and
 * redeemPoints, are what the surrounding <form> actually submits, the
 * visible controls above them are just for picking the values.
 */
export function LoyaltyCustomerField({
  loyaltySettings,
  availableForRedemptionCents,
  onRedemptionChange,
}: {
  loyaltySettings: LoyaltySettings | null;
  /** Subtotal minus any manual discount already entered — the ceiling a redemption can't exceed. */
  availableForRedemptionCents: number;
  /** Reports the live redemption value (Rupiah cents) up so the checkout total shown before submit already reflects it. */
  onRedemptionChange?: (cents: number) => void;
}) {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LoyaltyCustomerLookup[]>([]);
  const [selected, setSelected] = useState<LoyaltyCustomerLookup | null>(null);
  const [redeemInput, setRedeemInput] = useState("");
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (selected || query.trim().length < 2) {
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSearching(true);
      searchLoyaltyCustomersAction(query)
        .then((rows) => setResults(rows))
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, selected]);

  // Derived rather than cleared inside the effect above: the dropdown must
  // never show a stale search result once the query is too short or a
  // customer is already selected, even in the brief window before a new
  // debounced search resolves. Computing it here (instead of calling
  // setResults([]) synchronously inside the effect) keeps that guarantee
  // without a setState-in-effect render loop.
  const visibleResults = !selected && query.trim().length >= 2 ? results : [];

  const maxPoints =
    selected && loyaltySettings?.enabled
      ? maxRedeemablePoints({
          pointsBalance: selected.loyaltyPointsBalance,
          redeemValueCents: loyaltySettings.redeemValueCents,
          subtotalCents: availableForRedemptionCents,
        })
      : 0;
  const requestedPoints = Math.max(0, Math.floor(Number(redeemInput) || 0));
  const redeemPoints = Math.min(requestedPoints, maxPoints);
  const redeemValue = loyaltySettings?.enabled ? redemptionValueCents(redeemPoints, loyaltySettings.redeemValueCents) : 0;

  useEffect(() => {
    onRedemptionChange?.(redeemValue);
    // Only the numeric value matters to the parent, not the callback's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redeemValue]);

  if (!loyaltySettings?.enabled) return null;

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border p-2.5">
      <Label>{t("pos.loyalty.customer")}</Label>
      {selected ? (
        <div className="flex items-center justify-between gap-2 text-sm">
          <div>
            <p className="font-medium">{selected.name}</p>
            <p className="text-xs text-muted-foreground">{t("pos.loyalty.balance", { points: selected.loyaltyPointsBalance })}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setSelected(null);
              setQuery("");
              setRedeemInput("");
            }}
          >
            {t("pos.loyalty.change")}
          </Button>
        </div>
      ) : (
        <div className="relative">
          <Input placeholder={t("pos.loyalty.searchPlaceholder")} value={query} onChange={(e) => setQuery(e.target.value)} />
          {query.trim().length >= 2 && (
            <div className="absolute z-10 mt-1 w-full rounded-md border border-border bg-popover shadow-md">
              {searching ? (
                <p className="p-2 text-xs text-muted-foreground">{t("pos.loyalty.searching")}</p>
              ) : visibleResults.length === 0 ? (
                <p className="p-2 text-xs text-muted-foreground">{t("pos.loyalty.noMatches")}</p>
              ) : (
                visibleResults.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="flex w-full flex-col items-start gap-0.5 px-2 py-1.5 text-left text-sm hover:bg-muted"
                    onClick={() => {
                      setSelected(c);
                      setQuery("");
                      setResults([]);
                    }}
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {c.phone ?? ""} {t("pos.loyalty.balance", { points: c.loyaltyPointsBalance })}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {selected && maxPoints > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="redeemPointsInput">{t("pos.loyalty.redeemLabel", { max: maxPoints })}</Label>
          <Input
            id="redeemPointsInput"
            inputMode="numeric"
            placeholder="0"
            value={redeemInput}
            onChange={(e) => setRedeemInput(e.target.value)}
          />
          {redeemPoints > 0 && <p className="text-xs text-muted-foreground">{t("pos.loyalty.redeemValue", { amount: formatCents(redeemValue) })}</p>}
        </div>
      )}

      <input type="hidden" name="customerId" value={selected?.id ?? ""} />
      <input type="hidden" name="redeemPoints" value={selected ? redeemPoints : ""} />
    </div>
  );
}
