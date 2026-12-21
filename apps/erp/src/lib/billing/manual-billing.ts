import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { billingManualRequests, companies, companySubscriptions, users } from "@nalara/db/schema";
import { logAudit } from "@nalara/accounting-core";
import { addOneMonthlyPeriod } from "./billing-period";
import { formatIdrCents } from "./price-format";
import { getPlanDefinition, PLAN_CATALOG } from "./plans";
import {
  applyBillingSubscriptionEvent,
  BillingSubscriptionEventError,
  type BillingSubscriptionEvent,
  type BillingSubscriptionState,
} from "./subscription-events";

/**
 * Manual billing review flow (Workstream B3, migration 0036).
 *
 * A Client Admin submits a public-plan request. An explicitly flagged billing
 * reviewer can approve it (which applies the normal checkout.paid state
 * transition and starts a one-month period) or reject it. Nothing activates
 * on request submission. Every request/decision writes an application audit
 * row; the subscription update shares its transaction with the decision.
 */

export type ManualBillingActor = { userId: string; userName: string };

export type ManualBillingErrorCode =
  | "invalid_company"
  | "invalid_plan"
  | "invalid_actor"
  | "invalid_reference"
  | "invalid_note"
  | "legacy_plan"
  | "no_subscription"
  | "pending_exists"
  | "not_found"
  | "invalid_status"
  | "subscription";

export class ManualBillingError extends Error {
  constructor(
    readonly code: ManualBillingErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ManualBillingError";
  }
}

function optionalText(value: string | null | undefined, maxLength: number, field: string, code: ManualBillingErrorCode): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > maxLength) throw new ManualBillingError(code, `${field} is too long.`);
  return trimmed;
}

export async function canUserReviewManualBilling(userId: string): Promise<boolean> {
  const [user] = await db
    .select({ billingReviewer: users.billingReviewer, role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return Boolean(user && (user.billingReviewer || user.role === "Nalara Platform Admin"));
}

export async function createManualBillingRequest(input: {
  companyId: number;
  planCode: string;
  actor: ManualBillingActor;
  paymentReference?: string | null;
  now?: Date;
}): Promise<{ id: number; status: "pending" }> {
  if (!Number.isSafeInteger(input.companyId) || input.companyId <= 0) {
    throw new ManualBillingError("invalid_company", "A valid company is required.");
  }
  if (!isPublicPlanCode(input.planCode)) {
    throw new ManualBillingError("invalid_plan", "Only a public plan with a configured monthly price can be requested.");
  }
  const plan = PLAN_CATALOG[input.planCode];
  const amountCents = plan.monthlyPriceCents;
  if (amountCents === null) {
    throw new ManualBillingError("invalid_plan", "Only a public plan with a configured monthly price can be requested.");
  }
  const pricing = { planCode: plan.code, amountCents, currency: "IDR" as const };
  const paymentReference = optionalText(input.paymentReference, 200, "paymentReference", "invalid_reference");
  const now = input.now ?? new Date();

  try {
    return await db.transaction(async (tx) => {
      const [company] = await tx
        .select({ id: companies.id })
        .from(companies)
        .where(eq(companies.id, input.companyId))
        .limit(1);
      if (!company) throw new ManualBillingError("invalid_company", "The company does not exist.");

      const [actor] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, input.actor.userId), eq(users.companyId, input.companyId)))
        .limit(1);
      if (!actor) throw new ManualBillingError("invalid_actor", "The requesting user does not belong to the company.");

      const [subscription] = await tx
        .select({ planCode: companySubscriptions.planCode })
        .from(companySubscriptions)
        .where(eq(companySubscriptions.companyId, input.companyId))
        .limit(1);
      if (!subscription) throw new ManualBillingError("no_subscription", "The company has no subscription record.");
      if (subscription.planCode === "legacy") {
        throw new ManualBillingError("legacy_plan", "Legacy access does not require a manual payment request.");
      }

      const [existing] = await tx
        .select({ id: billingManualRequests.id })
        .from(billingManualRequests)
        .where(and(eq(billingManualRequests.companyId, input.companyId), eq(billingManualRequests.status, "pending")))
        .limit(1);
      if (existing) throw new ManualBillingError("pending_exists", "A manual billing request is already pending for this company.");

      const [created] = await tx
        .insert(billingManualRequests)
        .values({
          companyId: input.companyId,
          planCode: pricing.planCode,
          amountCents: pricing.amountCents,
          currency: pricing.currency,
          status: "pending",
          requestedByUserId: input.actor.userId,
          paymentReference,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: billingManualRequests.id });

      await logAudit(tx, {
        companyId: input.companyId,
        userName: input.actor.userName,
        action: "Manual billing request submitted",
        detail: `Request #${created.id}; plan ${getPlanDefinition(pricing.planCode).name}; ${formatIdrCents(pricing.amountCents, "id")}`,
      });

      return { id: created.id, status: "pending" as const };
    });
  } catch (error) {
    if (error instanceof ManualBillingError) throw error;
    if ((error as { code?: string })?.code === "23505") {
      throw new ManualBillingError("pending_exists", "A manual billing request is already pending for this company.");
    }
    throw error;
  }
}

function isPublicPlanCode(value: string): value is "starter" | "growth" {
  return value === "starter" || value === "growth";
}

export async function approveManualBillingRequest(input: {
  requestId: number;
  reviewer: ManualBillingActor;
  decisionNote?: string | null;
  now?: Date;
}): Promise<{ status: "approved"; companyId: number; planCode: "starter" | "growth" }> {
  if (!Number.isSafeInteger(input.requestId) || input.requestId <= 0) {
    throw new ManualBillingError("not_found", "Manual billing request was not found.");
  }
  const decisionNote = optionalText(input.decisionNote, 500, "decisionNote", "invalid_note");
  const now = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const [request] = await tx
      .select({
        id: billingManualRequests.id,
        companyId: billingManualRequests.companyId,
        planCode: billingManualRequests.planCode,
        amountCents: billingManualRequests.amountCents,
        status: billingManualRequests.status,
      })
      .from(billingManualRequests)
      .where(eq(billingManualRequests.id, input.requestId))
      .limit(1)
      .for("update");
    if (!request) throw new ManualBillingError("not_found", "Manual billing request was not found.");
    if (!isPublicPlanCode(request.planCode)) {
      throw new ManualBillingError("invalid_plan", "The manual billing request has an unsupported plan.");
    }
    if (request.status === "approved") {
      return { status: "approved" as const, companyId: request.companyId, planCode: request.planCode };
    }
    if (request.status !== "pending") {
      throw new ManualBillingError("invalid_status", "Only a pending manual billing request can be approved.");
    }

    const [currentRow] = await tx
      .select({
        planCode: companySubscriptions.planCode,
        status: companySubscriptions.status,
        currentPeriodStart: companySubscriptions.currentPeriodStart,
        currentPeriodEnd: companySubscriptions.currentPeriodEnd,
        cancelAtPeriodEnd: companySubscriptions.cancelAtPeriodEnd,
        cancelledAt: companySubscriptions.cancelledAt,
        billingProvider: companySubscriptions.billingProvider,
        billingProviderSubscriptionId: companySubscriptions.billingProviderSubscriptionId,
      })
      .from(companySubscriptions)
      .where(eq(companySubscriptions.companyId, request.companyId))
      .limit(1)
      .for("update");
    const current: BillingSubscriptionState | null = currentRow ?? null;

    const event: BillingSubscriptionEvent = {
      provider: "manual",
      providerEventId: `manual-request-${request.id}`,
      eventType: "checkout.paid",
      companyId: request.companyId,
      providerSubscriptionId: `manual-request-${request.id}`,
      planCode: request.planCode,
      periodStart: now,
      periodEnd: addOneMonthlyPeriod(now),
      payloadHash: createHash("sha256").update(`manual-request:${request.id}:approved`).digest("hex"),
    };
    let patch;
    try {
      patch = applyBillingSubscriptionEvent(current, event, now);
    } catch (error) {
      if (error instanceof BillingSubscriptionEventError) {
        throw new ManualBillingError("subscription", error.message, { cause: error });
      }
      throw error;
    }

    if (current) {
      await tx.update(companySubscriptions).set(patch).where(eq(companySubscriptions.companyId, request.companyId));
    } else {
      await tx.insert(companySubscriptions).values({ companyId: request.companyId, ...patch });
    }
    await tx
      .update(billingManualRequests)
      .set({
        status: "approved",
        decidedByUserId: input.reviewer.userId,
        decidedAt: now,
        decisionNote,
        updatedAt: now,
      })
      .where(eq(billingManualRequests.id, request.id));

    await logAudit(tx, {
      companyId: request.companyId,
      userName: input.reviewer.userName,
      action: "Manual billing request approved",
      detail: `Request #${request.id}; plan ${getPlanDefinition(request.planCode).name}; ${formatIdrCents(request.amountCents, "id")}; period ${now.toISOString()}..${patch.currentPeriodEnd?.toISOString() ?? "unknown"}${decisionNote ? `; note: ${decisionNote}` : ""}`,
    });

    return { status: "approved" as const, companyId: request.companyId, planCode: request.planCode };
  });
}

export async function rejectManualBillingRequest(input: {
  requestId: number;
  reviewer: ManualBillingActor;
  decisionNote?: string | null;
  now?: Date;
}): Promise<{ status: "rejected"; companyId: number; planCode: "starter" | "growth" }> {
  if (!Number.isSafeInteger(input.requestId) || input.requestId <= 0) {
    throw new ManualBillingError("not_found", "Manual billing request was not found.");
  }
  const decisionNote = optionalText(input.decisionNote, 500, "decisionNote", "invalid_note");
  const now = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const [request] = await tx
      .select({
        id: billingManualRequests.id,
        companyId: billingManualRequests.companyId,
        planCode: billingManualRequests.planCode,
        status: billingManualRequests.status,
      })
      .from(billingManualRequests)
      .where(eq(billingManualRequests.id, input.requestId))
      .limit(1)
      .for("update");
    if (!request) throw new ManualBillingError("not_found", "Manual billing request was not found.");
    if (!isPublicPlanCode(request.planCode)) {
      throw new ManualBillingError("invalid_plan", "The manual billing request has an unsupported plan.");
    }
    if (request.status === "rejected") {
      return { status: "rejected" as const, companyId: request.companyId, planCode: request.planCode };
    }
    if (request.status !== "pending") {
      throw new ManualBillingError("invalid_status", "Only a pending manual billing request can be rejected.");
    }

    await tx
      .update(billingManualRequests)
      .set({
        status: "rejected",
        decidedByUserId: input.reviewer.userId,
        decidedAt: now,
        decisionNote,
        updatedAt: now,
      })
      .where(eq(billingManualRequests.id, request.id));

    await logAudit(tx, {
      companyId: request.companyId,
      userName: input.reviewer.userName,
      action: "Manual billing request rejected",
      detail: `Request #${request.id}; plan ${getPlanDefinition(request.planCode).name}${decisionNote ? `; note: ${decisionNote}` : ""}`,
    });

    return { status: "rejected" as const, companyId: request.companyId, planCode: request.planCode };
  });
}

export async function withdrawManualBillingRequest(input: {
  requestId: number;
  companyId: number;
  actor: ManualBillingActor;
  now?: Date;
}): Promise<{ status: "withdrawn" }> {
  if (!Number.isSafeInteger(input.requestId) || input.requestId <= 0) {
    throw new ManualBillingError("not_found", "Manual billing request was not found.");
  }
  const now = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const [request] = await tx
      .select({
        id: billingManualRequests.id,
        companyId: billingManualRequests.companyId,
        planCode: billingManualRequests.planCode,
        status: billingManualRequests.status,
      })
      .from(billingManualRequests)
      .where(
        and(
          eq(billingManualRequests.id, input.requestId),
          eq(billingManualRequests.companyId, input.companyId),
        ),
      )
      .limit(1)
      .for("update");
    if (!request) throw new ManualBillingError("not_found", "Manual billing request was not found.");
    if (request.status === "withdrawn") return { status: "withdrawn" as const };
    if (request.status !== "pending") {
      throw new ManualBillingError("invalid_status", "Only a pending manual billing request can be withdrawn.");
    }

    await tx
      .update(billingManualRequests)
      .set({ status: "withdrawn", updatedAt: now })
      .where(eq(billingManualRequests.id, request.id));

    await logAudit(tx, {
      companyId: request.companyId,
      userName: input.actor.userName,
      action: "Manual billing request withdrawn",
      detail: `Request #${request.id}; plan ${getPlanDefinition(request.planCode).name}`,
    });

    return { status: "withdrawn" as const };
  });
}
