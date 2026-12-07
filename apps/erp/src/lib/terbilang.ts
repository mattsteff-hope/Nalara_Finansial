/**
 * "Terbilang" — spelling a Rupiah amount out in words, the way Indonesian
 * formal documents (invoices, receipts, cheques, notarial deeds) present
 * a monetary figure a second time in prose so it can't be silently
 * altered by changing a digit. Task #128 (invoice/bill PDFs).
 *
 * Pure recursive digit-group algorithm, the standard approach for this —
 * no external library needed (there's no meaningful "npm package churn"
 * risk here, the rule set is small and has been stable for decades).
 */

const SATUAN = [
  "", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan",
  "sepuluh", "sebelas",
];

/** Spells out a non-negative integer < 1e15 in Indonesian words, no trailing "rupiah". */
function spellInteger(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${spellInteger(n - 10)} belas`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rest = n % 10;
    const tensWord = tens === 1 ? "sepuluh" : `${spellInteger(tens)} puluh`;
    return `${tensWord}${rest ? ` ${spellInteger(rest)}` : ""}`;
  }
  if (n < 200) {
    const rest = n - 100;
    return `seratus${rest ? ` ${spellInteger(rest)}` : ""}`;
  }
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    return `${spellInteger(hundreds)} ratus${rest ? ` ${spellInteger(rest)}` : ""}`;
  }
  if (n < 2000) {
    const rest = n - 1000;
    return `seribu${rest ? ` ${spellInteger(rest)}` : ""}`;
  }
  if (n < 1_000_000) {
    const thousands = Math.floor(n / 1000);
    const rest = n % 1000;
    return `${spellInteger(thousands)} ribu${rest ? ` ${spellInteger(rest)}` : ""}`;
  }
  if (n < 1_000_000_000) {
    const millions = Math.floor(n / 1_000_000);
    const rest = n % 1_000_000;
    return `${spellInteger(millions)} juta${rest ? ` ${spellInteger(rest)}` : ""}`;
  }
  if (n < 1_000_000_000_000) {
    const billions = Math.floor(n / 1_000_000_000);
    const rest = n % 1_000_000_000;
    return `${spellInteger(billions)} miliar${rest ? ` ${spellInteger(rest)}` : ""}`;
  }
  const trillions = Math.floor(n / 1_000_000_000_000);
  const rest = n % 1_000_000_000_000;
  return `${spellInteger(trillions)} triliun${rest ? ` ${spellInteger(rest)}` : ""}`;
}

function capitalizeFirst(s: string): string {
  return s.length ? s[0].toUpperCase() + s.slice(1) : s;
}

/**
 * Spells out an integer-cents amount (architecture rule #1) as Indonesian
 * words, e.g. 150_000_00 -> "Seratus Lima Puluh Ribu Rupiah". Whole
 * Rupiah only (IDR has no subunit in display, matching formatCents) —
 * any residual sub-Rupiah cents are rounded to the nearest Rupiah first.
 */
export function terbilangRupiah(cents: number): string {
  const rupiah = Math.round(Math.abs(cents) / 100);
  const words = rupiah === 0 ? "nol" : spellInteger(rupiah);
  const sign = cents < 0 ? "Minus " : "";
  return `${sign}${capitalizeFirst(words)} Rupiah`;
}
