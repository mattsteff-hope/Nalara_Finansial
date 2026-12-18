import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { companyEntitlementOverrides, companySubscriptions } from "@nalara/db/schema";
import {
  hasFeature,
  resolveEntitlements,
  type EntitlementOverrideSnapshot,
  type ResolvedEntitlements,
  type SubscriptionSnapshot,
} from "./entitlements";
import type { FeatureKey } from "./plans";

/**
 * Server data loader for commercial entitlements (Workstream B2).
 *
 * Every call is explicitly scoped to the tenant's company id. The app
 * connects as the database owner, so RLS is the Data API boundary rather than
 * an application-role tenant policy; callers must pass the authenticated
 * company id and never a user-supplied one without an authorization check.
 */
export type CompanyEntitlements = ResolvedEntitlements & { companyId: number };

export async function getCompanyEntitlements(
  companyId: number,
  now: Date = new Date(),
): Promise<CompanyEntitlements> {
  const [subscriptionRows, overrideRows] = await Promise.all([
    db
      .select({
        planCode: companySubscriptions.planCode,
        status: companySubscriptions.status,
        trialEndsAt: companySubscriptions.trialEndsAt,
        currentPeriodEnd: companySubscriptions.currentPeriodEnd,
        cancelAtPeriodEnd: companySubscriptions.cancelAtPeriodEnd,
      })
      .from(companySubscriptions)
      .where(eq(companySubscriptions.companyId, companyId))
      .limit(1),
    db
      .select({
        featureKey: companyEntitlementOverrides.featureKey,
        enabled: companyEntitlementOverrides.enabled,
        expiresAt: companyEntitlementOverrides.expiresAt,
      })
      .from(companyEntitlementOverrides)
      .where(eq(companyEntitlementOverrides.companyId, companyId)),
  ]);

  const subscription: SubscriptionSnapshot | null = subscriptionRows[0] ?? null;
  const overrides: EntitlementOverrideSnapshot[] = overrideRows;

  return {
    companyId,
    ...resolveEntitlements({ subscription, overrides, now }),
  };
}

export async function companyHasFeature(
  companyId: number,
  feature: FeatureKey,
  now: Date = new Date(),
): Promise<boolean> {
  const entitlements = await getCompanyEntitlements(companyId, now);
  return hasFeature(entitlements, feature);
}
