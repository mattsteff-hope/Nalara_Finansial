import {
  FEATURE_KEYS,
  getPlanDefinition,
  isFeatureKey,
  type FeatureKey,
  type PlanCode,
  type PlanDefinition,
} from "./plans";

/**
 * Pure entitlement resolution (Workstream B2).
 *
 * This file has no database or Next.js imports so the commercial rules can
 * be unit-tested directly. The server data loader lives in `server.ts`.
 */

export const SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "cancelled"] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export function isSubscriptionStatus(value: string): value is SubscriptionStatus {
  return (SUBSCRIPTION_STATUSES as readonly string[]).includes(value);
}

export type SubscriptionSnapshot = {
  planCode: string;
  status: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

export type EntitlementOverrideSnapshot = {
  featureKey: string;
  enabled: boolean;
  expiresAt: Date | null;
};

export type ResolvedEntitlements = {
  plan: PlanDefinition;
  effectiveStatus: SubscriptionStatus;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  trialActive: boolean;
  trialExpired: boolean;
  hasSubscription: boolean;
  features: FeatureKey[];
};

function asSubscriptionStatus(value: string): SubscriptionStatus {
  return isSubscriptionStatus(value) ? value : "cancelled";
}

/**
 * Derive the state that gates access.
 *
 * The stored status is authoritative once a billing lifecycle exists. Before
 * a lifecycle worker exists, a trial that has passed its end time must not
 * keep granting access, and an active period that has lapsed without renewal
 * falls into the safe past-due state. Both transitions are derived here so a
 * missed job cannot silently grant access forever.
 */
export function deriveEffectiveStatus(
  subscription: SubscriptionSnapshot,
  now: Date = new Date(),
): { status: SubscriptionStatus; trialActive: boolean; trialExpired: boolean } {
  let status = asSubscriptionStatus(subscription.status);
  const trialExpired =
    status === "trialing" && subscription.trialEndsAt !== null && subscription.trialEndsAt <= now;

  if (trialExpired) {
    status = "past_due";
  } else if (
    (status === "trialing" || status === "active") &&
    subscription.currentPeriodEnd !== null &&
    subscription.currentPeriodEnd <= now
  ) {
    status = subscription.cancelAtPeriodEnd ? "cancelled" : "past_due";
  }

  return {
    status,
    trialActive: status === "trialing",
    trialExpired,
  };
}

/**
 * Resolve which Growth features a company may use right now.
 *
 * - active/trialing subscriptions get the plan's included features;
 * - past-due, cancelled, missing or lapsed-trial subscriptions only keep base
 *   access (no Growth features);
 * - active, non-expired per-company overrides are applied last, so support can
 *   grant or revoke one feature without changing the plan.
 */
export function resolveEntitlements(input: {
  subscription: SubscriptionSnapshot | null;
  overrides?: readonly EntitlementOverrideSnapshot[];
  now?: Date;
}): ResolvedEntitlements {
  const now = input.now ?? new Date();
  const subscription = input.subscription;

  if (!subscription) {
    const plan = getPlanDefinition("starter");
    const features = applyOverrides(
      new Set<FeatureKey>(),
      input.overrides ?? [],
      now,
    );
    return {
      plan,
      effectiveStatus: "cancelled",
      trialEndsAt: null,
      currentPeriodEnd: null,
      trialActive: false,
      trialExpired: false,
      hasSubscription: false,
      features: orderFeatures(features),
    };
  }

  const plan = getPlanDefinition(subscription.planCode);
  const derived = deriveEffectiveStatus(subscription, now);
  const hasPlanAccess = derived.status === "active" || derived.status === "trialing";

  const baseFeatures = new Set<FeatureKey>(hasPlanAccess ? plan.includedFeatures : []);
  const features = applyOverrides(baseFeatures, input.overrides ?? [], now);

  return {
    plan,
    effectiveStatus: derived.status,
    trialEndsAt: subscription.trialEndsAt,
    currentPeriodEnd: subscription.currentPeriodEnd,
    trialActive: derived.trialActive,
    trialExpired: derived.trialExpired,
    hasSubscription: true,
    features: orderFeatures(features),
  };
}

function applyOverrides(
  base: Set<FeatureKey>,
  overrides: readonly EntitlementOverrideSnapshot[],
  now: Date,
): Set<FeatureKey> {
  const features = new Set(base);
  for (const override of overrides) {
    if (!isFeatureKey(override.featureKey)) continue;
    if (override.expiresAt !== null && override.expiresAt <= now) continue;
    if (override.enabled) features.add(override.featureKey);
    else features.delete(override.featureKey);
  }
  return features;
}

function orderFeatures(features: Set<FeatureKey>): FeatureKey[] {
  return FEATURE_KEYS.filter((feature) => features.has(feature));
}

export function hasFeature(entitlements: ResolvedEntitlements, feature: FeatureKey): boolean {
  return entitlements.features.includes(feature);
}

export function planCodeOf(entitlements: ResolvedEntitlements): PlanCode {
  return entitlements.plan.code;
}
