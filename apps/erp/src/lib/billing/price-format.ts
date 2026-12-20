/**
 * Display helper for plan prices stored in rupiah cents. The ERP stores money
 * in integer cents (Rp1 = 100); public prices are whole Rupiah amounts.
 */
export function formatIdrCents(cents: number, lang: "id" | "en"): string {
  const locale = lang === "id" ? "id-ID" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "IDR",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}
