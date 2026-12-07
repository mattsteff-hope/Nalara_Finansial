/**
 * Bea Meterai (Indonesian stamp duty) awareness — task #132, "The
 * Table Stakes" build list. Under UU No. 10/2020 and PP No. 24/2021, a
 * single flat Rp 10,000 stamp duty applies to documents of proof
 * (dokumen yang menyatakan jumlah uang) with a nominal value exceeding
 * Rp 5,000,000 — invoices and bills (as evidence of a receivable/
 * payable transaction) are the app's two document types this applies
 * to. This module only computes whether the duty is REQUIRED, purely
 * from the document's own totalCents — never persisted, so it can
 * never drift out of sync with the actual amount. Whether the duty has
 * actually been paid/affixed is a real-world action this app can't
 * observe on its own (e-meterai is purchased and affixed via Peruri,
 * outside this app) — that's the separate, persisted
 * stampDutyStamped/stampDutyStampedAt fields on invoices/bills, set
 * only by the manual "Mark as stamped" control (see stamp-duty-actions.ts).
 */

/** Rp 5,000,000, in integer cents (architecture rule #1). */
export const BEA_METERAI_THRESHOLD_CENTS = 500_000_000;

/** The flat Rp 10,000 stamp duty amount, in integer cents. */
export const BEA_METERAI_DUTY_CENTS = 1_000_000;

/** True when a document with this total is subject to Bea Meterai (nominal value > Rp 5,000,000). */
export function isBeaMeteraiRequired(totalCents: number): boolean {
  return totalCents > BEA_METERAI_THRESHOLD_CENTS;
}

export type StampDutyStatus = "not_required" | "required" | "stamped";

export function stampDutyStatus(totalCents: number, stamped: boolean): StampDutyStatus {
  if (!isBeaMeteraiRequired(totalCents)) return "not_required";
  return stamped ? "stamped" : "required";
}
