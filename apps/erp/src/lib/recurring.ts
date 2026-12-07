/**
 * Shared date arithmetic for Recurring Invoices / Recurring Bills
 * (Phase 17/18). Plain UTC Date math — a known simplification (e.g. a
 * Monthly template starting Jan 31 rolls to Mar 2/3 rather than clamping
 * to the last day of February), the same class of simplifying choice
 * "whole units only" inventory quantities made elsewhere in this app.
 */
export type RecurringFrequency = "Weekly" | "Monthly" | "Quarterly" | "Yearly";

export function addInterval(dateStr: string, frequency: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  switch (frequency) {
    case "Weekly":
      d.setUTCDate(d.getUTCDate() + 7);
      break;
    case "Monthly":
      d.setUTCMonth(d.getUTCMonth() + 1);
      break;
    case "Quarterly":
      d.setUTCMonth(d.getUTCMonth() + 3);
      break;
    case "Yearly":
      d.setUTCFullYear(d.getUTCFullYear() + 1);
      break;
  }
  return d.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Fixed payment term used for every auto-generated recurring invoice/bill
 * (issue date + this many days), to avoid one more schema column in this
 * pass — a company that needs a different term edits the generated
 * document's due date isn't supported yet, generate manually instead. */
export const RECURRING_DUE_DAYS = 14;
