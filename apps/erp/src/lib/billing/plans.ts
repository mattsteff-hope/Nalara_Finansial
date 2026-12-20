/**
 * Commercial plan catalogue (Workstream B2).
 *
 * The catalogue lives in reviewed application code rather than an editable
 * database table. Prices and final packaging are separate founder decisions
 * (B1); this module deliberately defines only the plan identities and which
 * modules they unlock. The Growth fair-use guardrails are in `fair-use.ts`.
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
};

export const TRIAL_LENGTH_DAYS = 14;
export const DEFAULT_TRIAL_PLAN_CODE: PlanCode = "growth";

export const PLAN_CATALOG: Record<PlanCode, PlanDefinition> = {
  starter: {
    code: "starter",
    name: "Starter",
    includedFeatures: [],
    visibility: "public",
  },
  growth: {
    code: "growth",
    name: "Growth",
    includedFeatures: FEATURE_KEYS,
    visibility: "public",
  },
  legacy: {
    code: "legacy",
    name: "Legacy",
    includedFeatures: FEATURE_KEYS,
    visibility: "internal",
  },
};

export const PUBLIC_PLANS: readonly PlanDefinition[] = PLAN_CODES.filter(
  (code) => PLAN_CATALOG[code].visibility === "public",
).map((code) => PLAN_CATALOG[code]);

export function getPlanDefinition(planCode: string): PlanDefinition {
  return isPlanCode(planCode) ? PLAN_CATALOG[planCode] : PLAN_CATALOG.starter;
}
