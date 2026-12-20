import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { billingWebhookEvents, companies, companySubscriptions } from "@nalara/db/schema";
import { logAudit } from "@nalara/accounting-core";
import {
  applyBillingSubscriptionEvent,
  validateBillingSubscriptionEvent,
  BillingSubscriptionEventError,
  type BillingEventType,
  type BillingSubscriptionEvent,
  type BillingSubscriptionState,
} from "./subscription-events";
import { getPlanDefinition } from "./plans";

/**
 * Server-side ingestion for canonical billing webhook events (Workstream B3).
 *
 * Security boundary: this function accepts canonical events, not raw provider
 * payloads. The future provider route must verify the provider's webhook
 * signature before calling it. The event row and subscription update commit in
 * one transaction; duplicate provider event ids are acknowledged without
 * touching the subscription again. No raw provider payload is persisted.
 */

const AUDIT_ACTIONS: Record<BillingEventType, string> = {
  "checkout.paid": "Subscription activated by billing provider",
  "subscription.renewed": "Subscription renewed by billing provider",
  "subscription.payment_failed": "Subscription payment failed (billing provider)",
  "subscription.cancel_scheduled": "Subscription cancellation scheduled by billing provider",
  "subscription.cancelled": "Subscription cancelled by billing provider",
};

export type BillingEventIngestionResult =
  | { status: "processed"; eventId: number }
  | { status: "duplicate"; eventId: number };

type CurrentSubscriptionRow = BillingSubscriptionState & {
  companyId: number;
};

function auditDetail(event: BillingSubscriptionEvent, patch: ReturnType<typeof applyBillingSubscriptionEvent>): string {
  const planName = getPlanDefinition(patch.planCode).name;
  const period =
    patch.currentPeriodStart && patch.currentPeriodEnd
      ? `; period=${patch.currentPeriodStart.toISOString()}..${patch.currentPeriodEnd.toISOString()}`
      : "";
  return `event=${event.eventType}; providerEventId=${event.providerEventId}; plan=${planName}; status=${patch.status}${period}`;
}

export async function ingestBillingSubscriptionEvent(
  event: BillingSubscriptionEvent,
  now: Date = new Date(),
): Promise<BillingEventIngestionResult> {
  validateBillingSubscriptionEvent(event);

  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(billingWebhookEvents)
      .values({
        companyId: event.companyId,
        provider: event.provider,
        providerEventId: event.providerEventId,
        eventType: event.eventType,
        providerSubscriptionId: event.providerSubscriptionId,
        providerCheckoutSessionId: event.providerCheckoutSessionId ?? null,
        planCode: event.planCode ?? null,
        periodStart: event.periodStart ?? null,
        periodEnd: event.periodEnd ?? null,
        payloadHash: event.payloadHash,
        processedAt: now,
      })
      .onConflictDoNothing({
        target: [billingWebhookEvents.provider, billingWebhookEvents.providerEventId],
      })
      .returning({ id: billingWebhookEvents.id });

    if (!inserted) {
      const [existing] = await tx
        .select({
          id: billingWebhookEvents.id,
          companyId: billingWebhookEvents.companyId,
          eventType: billingWebhookEvents.eventType,
          payloadHash: billingWebhookEvents.payloadHash,
        })
        .from(billingWebhookEvents)
        .where(
          and(
            eq(billingWebhookEvents.provider, event.provider),
            eq(billingWebhookEvents.providerEventId, event.providerEventId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new BillingSubscriptionEventError(
          "A duplicate webhook event was detected but its existing ledger row could not be found.",
        );
      }
      if (
        existing.companyId !== event.companyId ||
        existing.eventType !== event.eventType ||
        existing.payloadHash !== event.payloadHash
      ) {
        throw new BillingSubscriptionEventError(
          "A provider event id was reused with different event content.",
        );
      }
      return { status: "duplicate", eventId: existing.id };
    }

    const [company] = await tx
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.id, event.companyId))
      .limit(1);
    if (!company) {
      throw new BillingSubscriptionEventError("Billing event references a company that does not exist.");
    }

    const [row] = await tx
      .select({
        companyId: companySubscriptions.companyId,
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
      .where(eq(companySubscriptions.companyId, event.companyId))
      .for("update");

    const current: CurrentSubscriptionRow | null = row ?? null;
    const patch = applyBillingSubscriptionEvent(current, event, now);

    if (current) {
      await tx
        .update(companySubscriptions)
        .set(patch)
        .where(eq(companySubscriptions.companyId, event.companyId));
    } else {
      await tx.insert(companySubscriptions).values({
        companyId: event.companyId,
        ...patch,
      });
    }

    await logAudit(tx, {
      companyId: event.companyId,
      userName: `Billing provider (${event.provider})`,
      action: AUDIT_ACTIONS[event.eventType],
      detail: auditDetail(event, patch),
    });

    return { status: "processed", eventId: inserted.id };
  });
}
