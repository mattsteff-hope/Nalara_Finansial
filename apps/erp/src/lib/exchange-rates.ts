import { and, desc, eq, lte } from "drizzle-orm";
import type { db as dbInstance } from "@nalara/db";
import type { Tx } from "@nalara/accounting-core";
import { exchangeRates } from "@nalara/db/schema";

/**
 * Multi-currency (Phase 15) — Invoices & Bills only, no foreign-currency
 * bank accounts or FX gain/loss tracking. A company maintains its own
 * daily rate table (source: Bank Indonesia's published rate, entered by
 * an admin — not auto-fetched). This module is the one shared place both
 * invoices-actions.ts and bills-actions.ts read/convert through, so the
 * rate-lookup fallback and the conversion math stay identical on both
 * sides of the ledger. See the comment on invoices/exchangeRates in
 * src/db/schema.ts for the full column-level design.
 */

type ReadableDb = Tx | typeof dbInstance;

export const FOREIGN_CURRENCIES = ["USD", "CNY", "MYR", "SGD", "EUR"] as const;
export type ForeignCurrency = (typeof FOREIGN_CURRENCIES)[number];
export type Currency = "IDR" | ForeignCurrency;
export const ALL_CURRENCIES: readonly Currency[] = ["IDR", ...FOREIGN_CURRENCIES];

export function isForeignCurrency(value: string): value is ForeignCurrency {
  return (FOREIGN_CURRENCIES as readonly string[]).includes(value);
}

/**
 * The rate to use for a given currency on a given date: an exact match on
 * that date if one was entered, otherwise the most recent rate entered on
 * or before that date (a company doesn't have to re-enter a rate every
 * single day if it hasn't changed). Returns null if no rate exists on or
 * before that date at all.
 */
export async function getEffectiveExchangeRate(
  db: ReadableDb,
  params: { companyId: number; currency: string; onOrBeforeDate: string },
): Promise<{ rateToIdrMicros: number; rateDate: string } | null> {
  const [row] = await db
    .select({ rateToIdrMicros: exchangeRates.rateToIdrMicros, rateDate: exchangeRates.rateDate })
    .from(exchangeRates)
    .where(
      and(
        eq(exchangeRates.companyId, params.companyId),
        eq(exchangeRates.currency, params.currency),
        lte(exchangeRates.rateDate, params.onOrBeforeDate),
      ),
    )
    .orderBy(desc(exchangeRates.rateDate))
    .limit(1);
  return row ?? null;
}

/**
 * Converts an amount in foreign-currency cents (i.e. already ×100, same
 * "cents" convention as every *Cents column in this app) to IDR cents at
 * the given rate (IDR per 1 foreign-currency unit, stored ×1,000,000).
 * Uses BigInt for the multiply so a large amount × a large micro-rate
 * never risks exceeding Number.MAX_SAFE_INTEGER before rounding back down.
 */
export function convertForeignCentsToIdrCents(foreignCents: number, rateToIdrMicros: number): number {
  const raw = BigInt(Math.round(foreignCents)) * BigInt(Math.round(rateToIdrMicros));
  const divisor = BigInt(1_000_000);
  const half = divisor / BigInt(2);
  const zero = BigInt(0);
  const rounded = raw >= zero ? (raw + half) / divisor : (raw - half) / divisor;
  return Number(rounded);
}

/** Parses a user-typed rate like "15750.25" (IDR per 1 foreign unit) into rateToIdrMicros. */
export function parseRateToMicros(input: string): number | null {
  const cleaned = input.replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 1_000_000);
}
