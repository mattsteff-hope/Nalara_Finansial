/**
 * Money is always stored and passed around as integer cents, per
 * architecture rule #1 (never floating point). These helpers are the only
 * place cents <-> display-string conversion should happen.
 */

export function formatCents(cents: number, currency: string = "IDR"): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function formatPercent(fraction: number): string {
  return new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 0 }).format(fraction);
}

/**
 * Parses a user-typed decimal amount (e.g. "1250000" or "1,250,000.50")
 * into integer cents. Stays string-based until the final integer
 * conversion so IEEE-754 rounding never touches a balance. Returns null
 * for anything that isn't a valid non-negative-or-negative decimal.
 */
export function parseAmountToCents(input: string): number | null {
  const cleaned = input.replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;

  const negative = cleaned.startsWith("-");
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const parts = unsigned.split(".");
  if (parts.length > 2) return null;

  const whole = parts[0] || "0";
  const frac = ((parts[1] ?? "") + "00").slice(0, 2);
  if (!/^\d+$/.test(whole) || !/^\d{2}$/.test(frac)) return null;

  const cents = Number(whole) * 100 + Number(frac);
  return negative ? -cents : cents;
}
