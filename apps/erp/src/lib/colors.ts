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
 * so it correctly uses brand Gold/Terracotta/Indigo per the Brand Bible's
 * "status-indicator use only" carve-out, not the chart palette.
 */
export const LINE_STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  Approved: { bg: "#1C2B4A", fg: "#F6F1E7" }, // Nalara Indigo
  Pending: { bg: "#ECE5D6", fg: "#4B4B55" }, // neutral
  Review: { bg: "#C89B3C", fg: "#1C2B4A" }, // Nalara Gold
  Rejected: { bg: "#B1543A", fg: "#F6F1E7" }, // Nalara Terracotta
};
