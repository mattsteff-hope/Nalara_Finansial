import type { FeatureKey } from "./plans";

/**
 * Growth fair-use guardrails (Workstream B2).
 *
 * Founder decision, 20 December 2026:
 *   - 50 active employees in Payroll
 *   - 25 projects
 *   - 3 active marketplace/delivery connectors
 *
 * Budgets and AI are deliberately uncapped for now. Legacy/founding access is
 * unlimited. Feature overrides do not lift these limits: a Growth feature
 * granted to a non-legacy company is still subject to the same guardrails.
 */
export type GrowthFairUseLimits = Readonly<{
  activeEmployees: number;
  projects: number;
  activeConnectors: number;
}>;

export const GROWTH_FAIR_USE_LIMITS: GrowthFairUseLimits = {
  activeEmployees: 50,
  projects: 25,
  activeConnectors: 3,
};

export type FairUseMetric = {
  key: keyof GrowthFairUseLimits;
  feature: FeatureKey;
  labelKey: string;
};

/** The capped metrics in billing-screen order. */
export const FAIR_USE_METRICS: readonly FairUseMetric[] = [
  { key: "activeEmployees", feature: "payroll", labelKey: "billing.limits.employees" },
  { key: "projects", feature: "projects", labelKey: "billing.limits.projects" },
  { key: "activeConnectors", feature: "integrations", labelKey: "billing.limits.connectors" },
];

/**
 * Legacy/founding access is unlimited. All other plans use the Growth
 * guardrails whenever a capped Growth module is available (including via an
 * admin feature override on Starter).
 */
export function fairUseLimitsForPlan(planCode: string): GrowthFairUseLimits | null {
  return planCode === "legacy" ? null : GROWTH_FAIR_USE_LIMITS;
}

/** True when one more record would exceed the fair-use cap. */
export function hasReachedFairUseLimit(currentCount: number, limit: number): boolean {
  return currentCount >= limit;
}
