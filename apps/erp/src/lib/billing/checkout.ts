import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { billingCheckoutSessions, companies, users } from "@nalara/db/schema";
import { createBillingCheckoutReference } from "./checkout-reference";
import {
  getCheckoutPlanPricing,
  type BillingCheckoutProvider,
  type BillingCheckoutRequest,
} from "./checkout-provider";

/**
 * Provider-agnostic orchestration for a hosted monthly checkout attempt.
 *
 * Lifecycle: insert a pending local attempt with a server-issued reference,
 * ask the injected provider adapter to create its hosted session, then store
 * the provider session ID, URL and expiry as `open`. A provider failure marks
 * the attempt `failed`. This service never grants entitlement; only the
 * signature-verified webhook ingestion path may do that.
 */

export type BillingCheckoutErrorCode =
  | "invalid_company"
  | "invalid_plan"
  | "invalid_user"
  | "invalid_url"
  | "invalid_provider"
  | "provider_error";

export class BillingCheckoutError extends Error {
  constructor(
    readonly code: BillingCheckoutErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "BillingCheckoutError";
  }
}

export type StartBillingCheckoutInput = {
  companyId: number;
  planCode: string;
  createdByUserId: string | null;
  provider: BillingCheckoutProvider;
  successUrl: string;
  cancelUrl: string;
  now?: Date;
};

export type StartedBillingCheckout = {
  id: number;
  reference: string;
  providerSessionId: string;
  checkoutUrl: string;
  expiresAt: Date | null;
};

function assertWebUrl(value: string, field: string): void {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new BillingCheckoutError("invalid_url", `${field} must be an absolute URL.`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new BillingCheckoutError("invalid_url", `${field} must use HTTP or HTTPS.`);
  }
}

function isValidProviderResult(result: unknown): result is {
  providerSessionId: string;
  checkoutUrl: string;
  expiresAt?: Date | null;
} {
  if (typeof result !== "object" || result === null) return false;
  const value = result as Record<string, unknown>;
  if (typeof value.providerSessionId !== "string" || value.providerSessionId.trim().length === 0) return false;
  if (typeof value.checkoutUrl !== "string") return false;
  try {
    const url = new URL(value.checkoutUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  } catch {
    return false;
  }
  if (value.expiresAt !== undefined && value.expiresAt !== null) {
    if (!(value.expiresAt instanceof Date) || Number.isNaN(value.expiresAt.getTime())) return false;
  }
  return true;
}

export async function startBillingCheckout(input: StartBillingCheckoutInput): Promise<StartedBillingCheckout> {
  const now = input.now ?? new Date();
  if (!Number.isSafeInteger(input.companyId) || input.companyId <= 0) {
    throw new BillingCheckoutError("invalid_company", "A valid company is required to start checkout.");
  }
  const pricing = getCheckoutPlanPricing(input.planCode);
  if (!pricing) {
    throw new BillingCheckoutError("invalid_plan", "Only a public plan with a configured monthly price can be purchased.");
  }
  const providerName = input.provider.name.trim();
  if (!providerName) {
    throw new BillingCheckoutError("invalid_provider", "The billing provider must have a name.");
  }
  assertWebUrl(input.successUrl, "successUrl");
  assertWebUrl(input.cancelUrl, "cancelUrl");

  const [company] = await db
    .select({ id: companies.id, name: companies.name, contactEmail: companies.contactEmail })
    .from(companies)
    .where(eq(companies.id, input.companyId))
    .limit(1);
  if (!company) {
    throw new BillingCheckoutError("invalid_company", "The company for this checkout does not exist.");
  }

  let operator: { id: string; name: string | null; email: string } | null = null;
  if (input.createdByUserId !== null) {
    const [found] = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(and(eq(users.id, input.createdByUserId), eq(users.companyId, input.companyId)))
      .limit(1);
    if (!found) {
      throw new BillingCheckoutError("invalid_user", "The checkout initiator must belong to the company.");
    }
    operator = found;
  }

  const reference = createBillingCheckoutReference(input.companyId, pricing.planCode);
  const [attempt] = await db
    .insert(billingCheckoutSessions)
    .values({
      companyId: input.companyId,
      planCode: pricing.planCode,
      provider: providerName,
      reference,
      status: "pending",
      amountCents: pricing.amountCents,
      currency: pricing.currency,
      createdByUserId: operator?.id ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: billingCheckoutSessions.id });

  const request: BillingCheckoutRequest = {
    checkoutSessionId: attempt.id,
    reference,
    companyId: input.companyId,
    planCode: pricing.planCode,
    amountCents: pricing.amountCents,
    currency: pricing.currency,
    interval: "month",
    successUrl: input.successUrl,
    cancelUrl: input.cancelUrl,
    customer: {
      companyName: company.name,
      contactName: operator?.name ?? null,
      contactEmail: company.contactEmail ?? operator?.email ?? null,
    },
    now,
  };

  let result: unknown;
  try {
    result = await input.provider.createHostedCheckout(request);
  } catch (error) {
    await db
      .update(billingCheckoutSessions)
      .set({ status: "failed", updatedAt: now })
      .where(eq(billingCheckoutSessions.id, attempt.id));
    throw new BillingCheckoutError("provider_error", "The billing provider could not start a checkout.", {
      cause: error,
    });
  }

  if (!isValidProviderResult(result)) {
    await db
      .update(billingCheckoutSessions)
      .set({ status: "failed", updatedAt: now })
      .where(eq(billingCheckoutSessions.id, attempt.id));
    throw new BillingCheckoutError("provider_error", "The billing provider returned an invalid checkout response.");
  }

  const expiresAt = result.expiresAt ?? null;
  await db
    .update(billingCheckoutSessions)
    .set({
      providerSessionId: result.providerSessionId,
      checkoutUrl: result.checkoutUrl,
      expiresAt,
      status: "open",
      updatedAt: now,
    })
    .where(eq(billingCheckoutSessions.id, attempt.id));

  return {
    id: attempt.id,
    reference,
    providerSessionId: result.providerSessionId,
    checkoutUrl: result.checkoutUrl,
    expiresAt,
  };
}
