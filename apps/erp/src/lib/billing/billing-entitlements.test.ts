import { describe, expect, it } from "vitest";
import {
  deriveEffectiveStatus,
  hasFeature,
  resolveEntitlements,
  type EntitlementOverrideSnapshot,
  type SubscriptionSnapshot,
} from "./entitlements";
import {
  DEFAULT_TRIAL_PLAN_CODE,
  FEATURE_KEYS,
  PLAN_CATALOG,
  PUBLIC_PLANS,
  TRIAL_LENGTH_DAYS,
  getPlanDefinition,
  isFeatureKey,
} from "./plans";

const NOW = new Date("2027-01-01T00:00:00.000Z");

function subscription(overrides: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot {
  return {
    planCode: "growth",
    status: "active",
    trialEndsAt: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    ...overrides,
  };
}

describe("billing plan catalogue", () => {
  it("marks Starter/Growth as public and Legacy as internal", () => {
    expect(PUBLIC_PLANS.map((plan) => plan.code)).toEqual(["starter", "growth"]);
    expect(PLAN_CATALOG.legacy.visibility).toBe("internal");
    expect(PLAN_CATALOG.growth.includedFeatures).toEqual([...FEATURE_KEYS]);
    expect(PLAN_CATALOG.starter.includedFeatures).toEqual([]);
  });

  it("uses the plan default trial settings", () => {
    expect(TRIAL_LENGTH_DAYS).toBe(14);
    expect(DEFAULT_TRIAL_PLAN_CODE).toBe("growth");
  });

  it("falls back to Starter for unknown plan/feature values", () => {
    expect(getPlanDefinition("unknown").code).toBe("starter");
    expect(isFeatureKey("payroll")).toBe(true);
    expect(isFeatureKey("not-a-feature")).toBe(false);
  });
});

describe("effective subscription status", () => {
  it("starts a future trial as active and reports trialActive", () => {
    const result = deriveEffectiveStatus(
      subscription({
        status: "trialing",
        trialEndsAt: new Date("2027-01-14T00:00:00.000Z"),
      }),
      NOW,
    );
    expect(result).toEqual({ status: "trialing", trialActive: true, trialExpired: false });
  });

  it("moves an expired trial to past_due", () => {
    const result = deriveEffectiveStatus(
      subscription({
        status: "trialing",
        trialEndsAt: new Date("2026-12-31T23:59:59.000Z"),
      }),
      NOW,
    );
    expect(result).toEqual({ status: "past_due", trialActive: false, trialExpired: true });
  });

  it("moves a lapsed active period to past_due, or cancelled at period end", () => {
    expect(
      deriveEffectiveStatus(
        subscription({ currentPeriodEnd: new Date("2026-12-31T23:59:59.000Z") }),
        NOW,
      ).status,
    ).toBe("past_due");
    expect(
      deriveEffectiveStatus(
        subscription({
          currentPeriodEnd: new Date("2026-12-31T23:59:59.000Z"),
          cancelAtPeriodEnd: true,
        }),
        NOW,
      ).status,
    ).toBe("cancelled");
  });

  it("does not reprieve an explicitly cancelled or past-due subscription", () => {
    expect(deriveEffectiveStatus(subscription({ status: "cancelled" }), NOW).status).toBe("cancelled");
    expect(deriveEffectiveStatus(subscription({ status: "past_due" }), NOW).status).toBe("past_due");
  });
});

describe("entitlement resolution", () => {
  it("grants Growth modules only during an active/trialing Growth subscription", () => {
    expect(resolveEntitlements({ subscription: subscription(), now: NOW }).features).toEqual([
      ...FEATURE_KEYS,
    ]);
    expect(
      resolveEntitlements({
        subscription: subscription({
          status: "trialing",
          trialEndsAt: new Date("2027-01-14T00:00:00.000Z"),
        }),
        now: NOW,
      }).features,
    ).toEqual([...FEATURE_KEYS]);
    expect(
      resolveEntitlements({
        subscription: subscription({ planCode: "starter" }),
        now: NOW,
      }).features,
    ).toEqual([]);
  });

  it("removes Growth modules after trial expiry, cancellation or a lapsed period", () => {
    const expiredTrial = resolveEntitlements({
      subscription: subscription({
        status: "trialing",
        trialEndsAt: new Date("2026-12-31T23:59:59.000Z"),
      }),
      now: NOW,
    });
    expect(expiredTrial.effectiveStatus).toBe("past_due");
    expect(expiredTrial.features).toEqual([]);

    expect(
      resolveEntitlements({
        subscription: subscription({ status: "past_due" }),
        now: NOW,
      }).features,
    ).toEqual([]);
    expect(
      resolveEntitlements({
        subscription: subscription({ status: "cancelled" }),
        now: NOW,
      }).features,
    ).toEqual([]);
  });

  it("keeps the internal Legacy plan entitled", () => {
    const legacy = resolveEntitlements({
      subscription: subscription({ planCode: "legacy" }),
      now: NOW,
    });
    expect(legacy.plan.code).toBe("legacy");
    expect(legacy.features).toEqual([...FEATURE_KEYS]);
  });

  it("treats a missing subscription as cancelled Starter access", () => {
    const missing = resolveEntitlements({ subscription: null, now: NOW });
    expect(missing.hasSubscription).toBe(false);
    expect(missing.effectiveStatus).toBe("cancelled");
    expect(missing.plan.code).toBe("starter");
    expect(missing.features).toEqual([]);
  });

  it("applies active overrides after plan features, including expired overrides being ignored", () => {
    const overrides: EntitlementOverrideSnapshot[] = [
      { featureKey: "payroll", enabled: false, expiresAt: null },
      { featureKey: "ai", enabled: true, expiresAt: new Date("2027-02-01T00:00:00.000Z") },
      { featureKey: "integrations", enabled: true, expiresAt: new Date("2026-12-31T00:00:00.000Z") },
    ];
    const entitlements = resolveEntitlements({
      subscription: subscription(),
      overrides,
      now: NOW,
    });
    // The expired integrations override is ignored, so the Growth plan's
    // included integrations feature remains available.
    expect(entitlements.features).toEqual(["budgets", "projects", "integrations", "ai"]);
    expect(hasFeature(entitlements, "payroll")).toBe(false);
    expect(hasFeature(entitlements, "ai")).toBe(true);
    expect(hasFeature(entitlements, "integrations")).toBe(true);
  });

  it("allows an explicit override to grant a Growth feature after cancellation", () => {
    const entitlements = resolveEntitlements({
      subscription: subscription({ status: "cancelled", planCode: "growth" }),
      overrides: [{ featureKey: "payroll", enabled: true, expiresAt: null }],
      now: NOW,
    });
    expect(entitlements.effectiveStatus).toBe("cancelled");
    expect(entitlements.features).toEqual(["payroll"]);
  });

  it("ignores unknown feature keys from an override snapshot", () => {
    const entitlements = resolveEntitlements({
      subscription: subscription(),
      overrides: [{ featureKey: "made-up", enabled: true, expiresAt: null }],
      now: NOW,
    });
    expect(entitlements.features).toEqual([...FEATURE_KEYS]);
  });
});
