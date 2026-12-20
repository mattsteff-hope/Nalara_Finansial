/**
 * Commercial plan catalogue (Workstream B2).
 *
 * The catalogue lives in reviewed application code rather than an editable
 * database table. The founder set the public monthly prices on 20 December
 * 2026: Starter Rp99,000 and Growth Rp249,000 per company per month. Prices
 * are in rupiah cents (Rp1 = 100 cents), exclude PPN and are monthly-only at
 * launch; annual pricing is not defined. Legacy is not sold and has no price.
 * The Growth fair-use guardrails are in `fair-use.ts`.
 *
 * The database (migration 0032) mirrors three of these constants:
 *   - plan codes starter / growth / legacy
 *   - a 14-day trial for new companies
 *   - the default trial plan (growth)
 * Keep those in sync if B1 changes them.
 */

export const FEATURE_KEYS = [
  "payroll",
  "budgets",
  "projects",
  "integrations",
  "ai",
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

export function isFeatureKey(value: string): value is FeatureKey {
  return (FEATURE_KEYS as readonly string[]).includes(value);
}

/**
 * Entitlement keys that are not yet shipped as customer-facing capabilities.
 * Keep them in FEATURE_KEYS so gates and overrides stay prepared, but do not
 * advertise them as available in Billing & plan or public pricing copy.
 * Integrations currently ship only the mock connector; no AI endpoint exists.
 */
const IN_DEVELOPMENT_FEATURE_KEYS: readonly FeatureKey[] = ["integrations", "ai"];

export function isFeatureShipped(feature: FeatureKey): boolean {
  return !IN_DEVELOPMENT_FEATURE_KEYS.includes(feature);
}

export const PLAN_CODES = ["starter", "growth", "legacy"] as const;

export type PlanCode = (typeof PLAN_CODES)[number];

export function isPlanCode(value: string): value is PlanCode {
  return (PLAN_CODES as readonly string[]).includes(value);
}

export type PlanDefinition = {
  code: PlanCode;
  name: string;
  /** Modules unlocked by the plan while the subscription is in good standing. */
  includedFeatures: readonly FeatureKey[];
  /** `legacy` is assigned only by migration/backoffice and is never sold. */
  visibility: "public" | "internal";
  /** Monthly list price per company in rupiah cents; null when the plan is not sold. */
  monthlyPriceCents: number | null;
};

export const TRIAL_LENGTH_DAYS = 14;
export const DEFAULT_TRIAL_PLAN_CODE: PlanCode = "growth";

export const PLAN_CATALOG: Record<PlanCode, PlanDefinition> = {
  starter: {
    code: "starter",
    name: "Starter",
    includedFeatures: [],
    visibility: "public",
    monthlyPriceCents: 9_900_000,
  },
  growth: {
    code: "growth",
    name: "Growth",
    includedFeatures: FEATURE_KEYS,
    visibility: "public",
    monthlyPriceCents: 24_900_000,
  },
  legacy: {
    code: "legacy",
    name: "Legacy",
    includedFeatures: FEATURE_KEYS,
    visibility: "internal",
    monthlyPriceCents: null,
  },
};

export const PUBLIC_PLANS: readonly PlanDefinition[] = PLAN_CODES.filter(
  (code) => PLAN_CATALOG[code].visibility === "public",
).map((code) => PLAN_CATALOG[code]);

export function getPlanDefinition(planCode: string): PlanDefinition {
  return isPlanCode(planCode) ? PLAN_CATALOG[planCode] : PLAN_CATALOG.starter;
}
