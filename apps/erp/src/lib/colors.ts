/**
 * Chart and status colours for budgeting screens, drawn only from Brand
 * Book Vol. 02 Option 24. The values are CSS custom properties so the
 * same component works in light and dark mode without a second palette:
 *   - categorical marks: Spruce Jade / Warm Amber Gold / Muted Pine
 *     (Luminous Jade / Sunlit Ochre / Silver Sage in dark mode)
 *   - health + workflow states: the ratified semantic status pairings
 *
 * Any direct label that accompanies a chart stays text, never colour
 * alone, so the palette is never the only carrier of meaning.
 */
export const CATEGORY_COLORS: Record<"Direct" | "Indirect" | "Contingency", string> = {
  Direct: "var(--chart-1)",
  Indirect: "var(--chart-2)",
  Contingency: "var(--chart-3)",
};

export const BUDGET_HEALTH_COLORS = {
  "on-track": "var(--status-positive-fg)",
  "near-limit": "var(--status-warning-fg)",
  "over-budget": "var(--status-critical-fg)",
} as const;

export const BUDGET_HEALTH_LABELS = {
  "on-track": "On Track",
  "near-limit": "Near Limit",
  "over-budget": "Over Budget",
} as const;

/** Line-item workflow status colours (Approved/Pending/Review/Rejected). */
export const LINE_STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  Approved: { bg: "var(--status-positive-bg)", fg: "var(--status-positive-fg)" },
  Pending: { bg: "var(--status-neutral-bg)", fg: "var(--status-neutral-fg)" },
  Review: { bg: "var(--status-warning-bg)", fg: "var(--status-warning-fg)" },
  Rejected: { bg: "var(--status-critical-bg)", fg: "var(--status-critical-fg)" },
};
