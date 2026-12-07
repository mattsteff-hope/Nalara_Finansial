/**
 * Indonesian PPN (VAT) math — extracted from ledger.ts (task #133,
 * "The Table Stakes": a real unit-test suite) into its own
 * dependency-free module, same reasoning as coa-template-options.ts:
 * ledger.ts pulls in @/db/schema and other server-only modules, so a
 * Vitest unit test importing it would need a live DATABASE_URL just to
 * resolve the module graph. This file has zero imports, so it's safe
 * to unit-test directly. ledger.ts re-exports both names below so
 * every existing `import { DEFAULT_PPN_RATE } from "@/lib/ledger"`
 * across the accounting Server Actions keeps working unchanged.
 *
 * The statutory rate became 12% in January 2025 (PP 1/2025), but a
 * reduced tax base (11/12 of the transaction value) keeps the
 * EFFECTIVE rate at 11% for all non-luxury goods/services — the rate
 * most UMKM businesses actually compute with day to day. Luxury goods
 * bear the full 12%. Exposed as a default, not a hardcoded constant, so
 * a company can override it per entry if their transaction needs the
 * luxury rate or a future regulation changes it again.
 */
export const DEFAULT_PPN_RATE = 0.11;

/**
 * PPN owed on a base amount (in integer cents), at the given rate
 * (default 11%). Rounds to the nearest cent — the same
 * `Math.round(baseCents * rate)` every invoice/bill/quote/credit-note/
 * purchase-order/recurring-template Server Action already computes
 * inline; this is that formula, named and tested in one place.
 */
export function calculatePpnCents(baseCents: number, rate: number = DEFAULT_PPN_RATE): number {
  return Math.round(baseCents * rate);
}
