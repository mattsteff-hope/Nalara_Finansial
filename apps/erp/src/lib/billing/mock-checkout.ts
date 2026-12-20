import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { billingCheckoutSessions } from "@nalara/db/schema";
import { addOneMonthlyPeriod } from "./billing-period";
import { BillingSubscriptionEventError, type BillingSubscriptionEvent } from "./subscription-events";
import { ingestBillingSubscriptionEvent } from "./webhook-events";

/**
 * Fulfilment for the dev-only mock hosted checkout. The real provider flow
 * will use signature-verified webhooks; this helper synthesizes the same
 * canonical checkout.paid event through the production ingestion service so
 * the B4 UI and subscription state machine can be exercised locally.
 */

export class MockCheckoutError extends Error {
  constructor(
    readonly code: "not_found" | "not_open" | "subscription",
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "MockCheckoutError";
  }
}

type MockCheckoutRow = {
  id: number;
  companyId: number;
  planCode: string;
  providerSessionId: string | null;
  status: string;
};

async function findMockCheckout(checkoutId: number, companyId: number): Promise<MockCheckoutRow | null> {
  const [row] = await db
    .select({
      id: billingCheckoutSessions.id,
      companyId: billingCheckoutSessions.companyId,
      planCode: billingCheckoutSessions.planCode,
      providerSessionId: billingCheckoutSessions.providerSessionId,
      status: billingCheckoutSessions.status,
    })
    .from(billingCheckoutSessions)
    .where(
      and(
        eq(billingCheckoutSessions.id, checkoutId),
        eq(billingCheckoutSessions.companyId, companyId),
        eq(billingCheckoutSessions.provider, "mock"),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function completeMockCheckout(input: {
  checkoutId: number;
  companyId: number;
  now?: Date;
}): Promise<{ status: "completed"; planCode: "starter" | "growth" }> {
  if (!Number.isSafeInteger(input.checkoutId) || input.checkoutId <= 0) {
    throw new MockCheckoutError("not_found", "Mock checkout was not found.");
  }
  const row = await findMockCheckout(input.checkoutId, input.companyId);
  if (!row) throw new MockCheckoutError("not_found", "Mock checkout was not found for this company.");
  if (row.status === "completed") {
    return { status: "completed", planCode: row.planCode as "starter" | "growth" };
  }
  if (row.status !== "open") {
    throw new MockCheckoutError("not_open", `Mock checkout is ${row.status}.`);
  }
  if (row.planCode !== "starter" && row.planCode !== "growth") {
    throw new MockCheckoutError("not_open", "Mock checkout has an unsupported plan.");
  }

  const now = input.now ?? new Date();
  const event: BillingSubscriptionEvent = {
    provider: "mock",
    providerEventId: `mock-checkout-${row.id}-paid`,
    eventType: "checkout.paid",
    companyId: row.companyId,
    providerSubscriptionId: `mock-sub-${row.id}`,
    providerCheckoutSessionId: row.providerSessionId ?? `mock-session-${row.id}`,
    planCode: row.planCode,
    periodStart: now,
    periodEnd: addOneMonthlyPeriod(now),
    payloadHash: createHash("sha256").update(`mock-checkout:${row.id}:paid`).digest("hex"),
  };

  try {
    await ingestBillingSubscriptionEvent(event, now);
  } catch (error) {
    if (error instanceof BillingSubscriptionEventError) {
      throw new MockCheckoutError("subscription", error.message, { cause: error });
    }
    throw error;
  }

  await db
    .update(billingCheckoutSessions)
    .set({ status: "completed", completedAt: now, updatedAt: now })
    .where(
      and(
        eq(billingCheckoutSessions.id, row.id),
        eq(billingCheckoutSessions.provider, "mock"),
        eq(billingCheckoutSessions.status, "open"),
      ),
    );
  return { status: "completed", planCode: row.planCode };
}

export async function cancelMockCheckout(input: {
  checkoutId: number;
  companyId: number;
  now?: Date;
}): Promise<{ status: "cancelled" }> {
  if (!Number.isSafeInteger(input.checkoutId) || input.checkoutId <= 0) {
    throw new MockCheckoutError("not_found", "Mock checkout was not found.");
  }
  const row = await findMockCheckout(input.checkoutId, input.companyId);
  if (!row) throw new MockCheckoutError("not_found", "Mock checkout was not found for this company.");
  if (row.status === "cancelled") return { status: "cancelled" };
  if (row.status !== "open") throw new MockCheckoutError("not_open", `Mock checkout is ${row.status}.`);

  const now = input.now ?? new Date();
  await db
    .update(billingCheckoutSessions)
    .set({ status: "cancelled", updatedAt: now })
    .where(
      and(
        eq(billingCheckoutSessions.id, row.id),
        eq(billingCheckoutSessions.provider, "mock"),
        eq(billingCheckoutSessions.status, "open"),
      ),
    );
  return { status: "cancelled" };
}
