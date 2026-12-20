import { PLAN_CATALOG, isPlanCode } from "./plans";

/**
 * Provider-neutral contract for hosted recurring checkout (Workstream B3/B4).
 * Adapters translate this request to a provider API and return an opaque
 * session ID plus the hosted URL. Verified provider webhooks remain the only
 * path that changes subscription entitlement.
 */

export type PublicCheckoutPlanCode = "starter" | "growth";

export type CheckoutPlanPricing = {
  planCode: PublicCheckoutPlanCode;
  amountCents: number;
  currency: "IDR";
};

export function getCheckoutPlanPricing(planCode: string): CheckoutPlanPricing | null {
  if (!isPlanCode(planCode) || planCode === "legacy") return null;
  const plan = PLAN_CATALOG[planCode];
  if (plan.visibility !== "public" || plan.monthlyPriceCents === null) return null;
  return { planCode, amountCents: plan.monthlyPriceCents, currency: "IDR" };
}

export type BillingCheckoutCustomer = {
  companyName: string;
  contactName: string | null;
  contactEmail: string | null;
};

export type BillingCheckoutRequest = {
  checkoutSessionId: number;
  reference: string;
  companyId: number;
  planCode: PublicCheckoutPlanCode;
  /** App rupiah-cents convention (Rp1 = 100 cents); adapter converts if needed. */
  amountCents: number;
  currency: "IDR";
  interval: "month";
  successUrl: string;
  cancelUrl: string;
  customer: BillingCheckoutCustomer;
  now: Date;
};

export type BillingCheckoutResult = {
  providerSessionId: string;
  checkoutUrl: string;
  expiresAt?: Date | null;
};

export interface BillingCheckoutProvider {
  readonly name: string;
  createHostedCheckout(request: BillingCheckoutRequest): Promise<BillingCheckoutResult>;
}
