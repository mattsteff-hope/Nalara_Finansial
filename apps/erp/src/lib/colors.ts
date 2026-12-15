/**
 * Chart color tokens for the budgeting module, sourced from the dataviz
 * skill's validated default palette (see that skill's
 * references/palette.md), NOT from Nalara's Brand Bible directly.
 *
 * Why: Brand Bible v2.0 explicitly has no ratified chart/data-viz palette
 * (Section 14 flags no error/critical red decided yet, and Gold/Terracotta
 * are reserved for status-indicator UI chrome in Data-Dense Mode, "never
 * backgrounds/large fills" i.e. never chart marks). Re-validated
 * in-session against a white (#FFFFFF) surface, matching Data-Dense
 * Mode's white working surface: all-pairs CVD/normal-vision checks PASS.
 * `Contingency` (aqua) has a contrast WARN against white, so it's always
 * paired with a visible text label wherever it's used, never color alone.
 */
export const CATEGORY_COLORS: Record<"Direct" | "Indirect" | "Contingency", string> = {
  Direct: "#2a78d6",
  Indirect: "#eb6834",
  Contingency: "#1baf7a",
};

export const BUDGET_HEALTH_COLORS = {
  "on-track": "#0ca30c",
  "near-limit": "#fab219",
  "over-budget": "#d03b3b",
} as const;

export const BUDGET_HEALTH_LABELS = {
  "on-track": "On Track",
  "near-limit": "Near Limit",
  "over-budget": "Over Budget",
} as const;

/**
 * Line-item workflow status colors (Approved/Pending/Review/Rejected).
 * Distinct from budget-health above, this is UI chrome (a status badge),
 * so it uses the Brand Book Vol. 02 ("The Ledger Edition") semantic
 * status tokens — §08 Color: Light/Dark's "Reconciled/Paid/Positive",
 * "Warning/Due Soon/Low Stock" and "Critical/Error/Overdue/Deficit"
 * pairings — not the chart palette, and not Signal Red (that's reserved
 * for the marketing/campaign layer, never the product UI).
 */
export const LINE_STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  Approved: { bg: "#E6F4EE", fg: "#15694B" }, // Positive
  Pending: { bg: "#E7EFEA", fg: "#4A5D56" }, // Soft Dew / Muted Pine, neutral
  Review: { bg: "#FEF5E7", fg: "#9A5B13" }, // Warning
  Rejected: { bg: "#FDF2F2", fg: "#9E2A2B" }, // Critical
};
