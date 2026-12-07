/**
 * PPh Final UMKM (final income tax for micro/small/medium enterprises)
 * math — extracted from pph-final-umkm-actions.ts into its own
 * dependency-free module (task #133, same reasoning as ppn.ts: a unit
 * test importing the Server Action file would pull in @/db and need a
 * live DATABASE_URL). Under PP 23/2018 (now PP 55/2022), a flat 0.5%
 * final tax applies to monthly gross turnover for eligible UMKM
 * taxpayers, in lieu of the regular progressive Art. 17 income tax.
 */

/** 0.5%, expressed in basis points (bps) — matches how the rate is stored on pph_final_umkm_records.tax_rate_bps. */
export const DEFAULT_UMKM_RATE_BPS = 50;

/** The final tax owed on a month's gross revenue (in integer cents), at the given rate in bps (default 0.5%). */
export function calculatePphFinalUmkmCents(grossRevenueCents: number, rateBps: number = DEFAULT_UMKM_RATE_BPS): number {
  return Math.round((grossRevenueCents * rateBps) / 10000);
}
