/**
 * Point of Sale (Phase 22, Restaurant & Cafe; Phase 26, Table/Floor +
 * Kitchen Display + Kiosk) — dependency-free math, same reasoning as
 * ppn.ts/coa-template-options.ts: this file has zero imports so a
 * Vitest unit test can exercise it without a live DATABASE_URL. The
 * Server Action (pos-actions.ts) does the DB/ledger work and calls
 * into these pure functions for the arithmetic and validation.
 */

export type PosCartLine = {
  /** Stable key to group by — the line's revenue account id. */
  revenueAccountId: number;
  amountCents: number;
};

/**
 * Distributes a flat discount proportionally across the order's lines,
 * grouped by revenue account, so a multi-category order (e.g. food on
 * one revenue account, drinks on another) still posts a Cr per account
 * that sums to exactly (subtotal - discount) — never the discount as
 * its own unbalanced line, since this app has no "Sales Discount"
 * contra-revenue account yet. Rounding remainder is absorbed by the
 * largest group so every cent is accounted for.
 *
 * Returns a map of revenueAccountId -> post-discount credit amount.
 * Throws if discountCents is negative or exceeds the subtotal.
 */
export function distributeDiscountByRevenueAccount(
  lines: PosCartLine[],
  discountCents: number,
): Map<number, number> {
  const subtotalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);
  if (discountCents < 0) throw new Error("Discount can't be negative.");
  if (discountCents > subtotalCents) throw new Error("Discount can't exceed the order subtotal.");

  const groupTotals = new Map<number, number>();
  for (const line of lines) {
    groupTotals.set(line.revenueAccountId, (groupTotals.get(line.revenueAccountId) ?? 0) + line.amountCents);
  }
  if (discountCents === 0 || subtotalCents === 0) return groupTotals;

  const entries = [...groupTotals.entries()];
  // Largest group first, so it's the one that absorbs the rounding
  // remainder below — keeps every other group's discount share exact.
  entries.sort((a, b) => b[1] - a[1]);

  const result = new Map<number, number>();
  let allocated = 0;
  for (let i = 0; i < entries.length; i++) {
    const [accountId, groupSubtotal] = entries[i];
    if (i === entries.length - 1) {
      result.set(accountId, groupSubtotal - (discountCents - allocated));
      break;
    }
    const share = Math.round((groupSubtotal / subtotalCents) * discountCents);
    result.set(accountId, groupSubtotal - share);
    allocated += share;
  }
  return result;
}

/**
 * Generates the display order number the same way invoices/bills do:
 * a fixed prefix plus the zero-padded serial row id, computed after the
 * insert-with-placeholder so there's no separate counter table to race
 * against (see openPosOrderAction).
 */
export function posOrderNumber(id: number): string {
  return `POS-${String(id).padStart(6, "0")}`;
}

// ---------- Running-tab helpers (Phase 26) ----------

/**
 * Splits a bill: partitions an open order's lines into the ones staying
 * on the original tab and the ones moving to a brand-new tab at the
 * same table. Pure so both the confirmation UI (which lines would move)
 * and the Server Action (which actually moves them) agree on the same
 * rule. Throws rather than silently no-op-ing on a bad selection:
 *   - nothing selected, there's nothing to split.
 *   - a selected line id isn't actually on this order (stale UI state,
 *     someone else already moved/removed it).
 *   - every line selected, that's a full move, not a split, do a table
 *     move instead so history doesn't get an order with zero lines.
 */
export function splitOrderLines<T extends { id: number }>(
  lines: T[],
  lineIdsToMove: number[],
): { remaining: T[]; moved: T[] } {
  const moveSet = new Set(lineIdsToMove);
  if (moveSet.size === 0) throw new Error("Choose at least one item to move to the new bill.");

  const moved = lines.filter((l) => moveSet.has(l.id));
  const remaining = lines.filter((l) => !moveSet.has(l.id));
  if (moved.length !== moveSet.size) {
    throw new Error("One or more selected items are no longer on this order.");
  }
  if (remaining.length === 0) {
    throw new Error("Can't split every item off a tab, move the whole table instead.");
  }
  return { remaining, moved };
}

/**
 * A kitchen ticket's lifecycle, strictly forward. 'New': added to the
 * tab but not sent yet, freely editable. 'Sent': on the Kitchen
 * Display. 'Preparing'/'Ready': kitchen-set. 'Served': floor-set once
 * it reaches the table.
 */
export const KITCHEN_STATUS_ORDER = ["New", "Sent", "Preparing", "Ready", "Served"] as const;
export type KitchenStatus = (typeof KITCHEN_STATUS_ORDER)[number];

/**
 * Whether a ticket can move directly from `from` to `to`. Strictly one
 * step forward, no skipping (Sent straight to Served) and no going
 * backward, a correction is a new line, not a status rewind, keeping
 * the Kitchen Display's timing/elapsed-time reads meaningful.
 */
export function canAdvanceKitchenStatus(from: KitchenStatus, to: KitchenStatus): boolean {
  const fromIndex = KITCHEN_STATUS_ORDER.indexOf(from);
  const toIndex = KITCHEN_STATUS_ORDER.indexOf(to);
  return fromIndex !== -1 && toIndex === fromIndex + 1;
}

// ---------- Loyalty program (Phase 27) ----------
// Same "flat discount reusing the existing revenue-account split"
// design as the manual discount above: redeeming points never gets its
// own ledger treatment, it just becomes extra discountCents fed into
// distributeDiscountByRevenueAccount alongside any manual discount.
// Earning is a straight floor-division on the net amount actually paid
// (post-discount, pre-PPN — see settleOrderCore), never on tax, and
// never on money the customer didn't end up paying because they
// redeemed points for it.

/**
 * How many points a sale earns. earnRateCents is "cents of net sale per
 * 1 point" (a company setting, see companies.loyaltyEarnRateCents);
 * 0 means the company hasn't configured a rate yet, so nothing is
 * earned rather than dividing by zero. Floors, a partial point is never
 * awarded, same rounding-direction bias as the discount split above (it
 * favors the business, not the customer, on the leftover fraction).
 */
export function pointsEarnedForSale(netSaleCents: number, earnRateCents: number): number {
  if (earnRateCents <= 0 || netSaleCents <= 0) return 0;
  return Math.floor(netSaleCents / earnRateCents);
}

/**
 * The Rupiah-cents value of redeeming a given number of points.
 * redeemValueCents is "cents per 1 point" (companies.loyaltyRedeemValueCents);
 * 0 means redemption hasn't been configured, so it's worth nothing
 * rather than worth an arbitrary amount.
 */
export function redemptionValueCents(pointsToRedeem: number, redeemValueCents: number): number {
  if (pointsToRedeem <= 0 || redeemValueCents <= 0) return 0;
  return pointsToRedeem * redeemValueCents;
}

/**
 * The most points a customer can actually redeem on this sale: never
 * more than their balance, and never more than would zero out the
 * order's subtotal (redeeming past that would make the discount
 * negative-total, meaningless for a flat discount). Pure so the POS UI
 * (capping the redeem input) and the Server Action (validating it)
 * agree on the same ceiling.
 */
export function maxRedeemablePoints(params: {
  pointsBalance: number;
  redeemValueCents: number;
  subtotalCents: number;
}): number {
  const { pointsBalance, redeemValueCents, subtotalCents } = params;
  if (redeemValueCents <= 0 || pointsBalance <= 0 || subtotalCents <= 0) return 0;
  const pointsToZeroOutSubtotal = Math.floor(subtotalCents / redeemValueCents);
  return Math.min(pointsBalance, pointsToZeroOutSubtotal);
}
