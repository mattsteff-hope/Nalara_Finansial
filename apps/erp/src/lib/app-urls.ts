/**
 * Absolute URLs for the sibling Nalara apps. The ERP links to Nalara POS
 * instead of rendering it, because the two products deploy separately
 * (erp.nalarafinansial.com vs pos.nalarafinansial.com).
 */
const POS_FALLBACK =
  process.env.NODE_ENV === "development" ? "http://localhost:3001" : "https://pos.nalarafinansial.com";

export function posAppUrl(path = "/"): string {
  const base = (process.env.NEXT_PUBLIC_POS_APP_URL || POS_FALLBACK).replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}
