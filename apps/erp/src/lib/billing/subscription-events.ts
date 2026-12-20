import { getPlanDefinition, isPlanCode, type PlanCode } from "./plans";
import type { SubscriptionStatus } from "./entitlements";

/**
 * Provider-agnostic subscription events (Workstream B3).
 *
 * A provider adapter must verify the webhook signature and translate the raw
 * provider payload into one of these canonical events before the server
 * ingestion path runs. Keeping this module dependency-free makes the access
 * rules testable without a payment provider or database.
 */

export const BILLING_EVENT_TYPES = [
  "checkout.paid",
  "subscription.renewed",
  "subscription.payment_failed",
  "subscription.cancel_scheduled",
  "subscription.cancelled",
] as const;

export type BillingEventType = (typeof BILLING_EVENT_TYPES)[number];

export function isBillingEventType(value: string): value is BillingEventType {
  return (BILLING_EVENT_TYPES as readonly string[]).includes(value);
}

export type BillingSubscriptionEvent = {
  provider: string;
  providerEventId: string;
  eventType: BillingEventType;
  companyId: number;
  providerSubscriptionId: string;
  providerCheckoutSessionId?: string | null;
  planCode?: string | null;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  /** SHA-256 hex digest of the raw provider body; raw payloads are not stored. */
  payloadHash: string;
};

export type BillingSubscriptionState = {
  planCode: string;
  status: string;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt: Date | null;
  billingProvider: string | null;
  billingProviderSubscriptionId: string | null;
};

export type BillingSubscriptionPatch = {
  planCode: string;
  status: SubscriptionStatus;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt: Date | null;
  billingProvider: string;
  billingProviderSubscriptionId: string;
  updatedAt: Date;
};

export class BillingSubscriptionEventError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BillingSubscriptionEventError";
  }
}

function requireText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new BillingSubscriptionEventError(`${field} must be a non-empty string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new BillingSubscriptionEventError(`${field} must be at most ${maxLength} characters.`);
  }
  return trimmed;
}

function requireDate(value: unknown, field: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new BillingSubscriptionEventError(`${field} must be a valid date.`);
  }
  return value;
}

function validatePeriod(event: BillingSubscriptionEvent): void {
  const hasStart = event.periodStart != null;
  const hasEnd = event.periodEnd != null;
  if (!hasStart && !hasEnd) return;
  if (!hasStart || !hasEnd) {
    throw new BillingSubscriptionEventError("Both periodStart and periodEnd are required when a period is supplied.");
  }
  const start = requireDate(event.periodStart, "periodStart");
  const end = requireDate(event.periodEnd, "periodEnd");
  if (start.getTime() >= end.getTime()) {
    throw new BillingSubscriptionEventError("periodEnd must be after periodStart.");
  }
}

export function validateBillingSubscriptionEvent(event: BillingSubscriptionEvent): void {
  if (!Number.isInteger(event.companyId) || event.companyId <= 0) {
    throw new BillingSubscriptionEventError("companyId must be a positive integer.");
  }
  requireText(event.provider, "provider", 64);
  requireText(event.providerEventId, "providerEventId", 255);
  requireText(event.providerSubscriptionId, "providerSubscriptionId", 255);
  if (!/^[0-9a-f]{64}$/i.test(event.payloadHash)) {
    throw new BillingSubscriptionEventError("payloadHash must be a SHA-256 hex digest.");
  }
  if (!isBillingEventType(event.eventType)) {
    throw new BillingSubscriptionEventError(`Unsupported billing event type: ${String(event.eventType)}.`);
  }
  if (event.providerCheckoutSessionId != null) {
    requireText(event.providerCheckoutSessionId, "providerCheckoutSessionId", 255);
  }
  if (event.planCode != null && !isPlanCode(event.planCode)) {
    throw new BillingSubscriptionEventError("planCode must be a known plan code.");
  }
  validatePeriod(event);

  if (event.eventType === "checkout.paid") {
    if (!event.planCode) {
      throw new BillingSubscriptionEventError("checkout.paid requires a planCode.");
    }
    if (getPlanDefinition(event.planCode).visibility !== "public") {
      throw new BillingSubscriptionEventError("checkout.paid must purchase a public plan.");
    }
    if (!event.periodStart || !event.periodEnd) {
      throw new BillingSubscriptionEventError("checkout.paid requires periodStart and periodEnd.");
    }
  }
  if (event.eventType === "subscription.renewed") {
    if (!event.periodStart || !event.periodEnd) {
      throw new BillingSubscriptionEventError("subscription.renewed requires periodStart and periodEnd.");
    }
  }
}

function ensureProviderMatches(current: BillingSubscriptionState, event: BillingSubscriptionEvent): void {
  if (current.billingProvider && current.billingProvider !== event.provider) {
    throw new BillingSubscriptionEventError(
      `Billing provider mismatch for company ${event.companyId}: subscription belongs to ${current.billingProvider}.`,
    );
  }
  if (
    current.billingProviderSubscriptionId &&
    current.billingProviderSubscriptionId !== event.providerSubscriptionId
  ) {
    throw new BillingSubscriptionEventError(
      `Provider subscription mismatch for company ${event.companyId}.`,
    );
  }
}

/**
 * Apply a canonical billing event to the current subscription state.
 *
 * - checkout.paid activates the purchased public plan for the paid period and
 *   records the provider subscription;
 * - subscription.renewed extends the paid period and restores active status;
 * - subscription.payment_failed moves the subscription to past_due;
 * - subscription.cancel_scheduled keeps access through the current period;
 * - subscription.cancelled ends access immediately.
 *
 * Provider identifiers are immutable during a provider subscription's
 * lifecycle: lifecycle events for a different provider/subscription are
 * rejected rather than allowed to mutate another company's subscription.
 */
export function applyBillingSubscriptionEvent(
  current: BillingSubscriptionState | null,
  event: BillingSubscriptionEvent,
  now: Date = new Date(),
): BillingSubscriptionPatch {
  validateBillingSubscriptionEvent(event);

  if (event.eventType === "checkout.paid") {
    const planCode = event.planCode as PlanCode;
    return {
      planCode,
      status: "active",
      currentPeriodStart: event.periodStart!,
      currentPeriodEnd: event.periodEnd!,
      cancelAtPeriodEnd: false,
      cancelledAt: null,
      billingProvider: event.provider,
      billingProviderSubscriptionId: event.providerSubscriptionId,
      updatedAt: now,
    };
  }

  if (!current) {
    throw new BillingSubscriptionEventError("A subscription must already exist before lifecycle events can apply.");
  }
  ensureProviderMatches(current, event);
  if (current.status === "cancelled" && event.eventType !== "subscription.cancelled") {
    throw new BillingSubscriptionEventError(
      "A cancelled subscription cannot be reactivated by a lifecycle event; a new checkout is required.",
    );
  }

  switch (event.eventType) {
    case "subscription.renewed":
      return {
        planCode: current.planCode,
        status: "active",
        currentPeriodStart: event.periodStart!,
        currentPeriodEnd: event.periodEnd!,
        cancelAtPeriodEnd: current.cancelAtPeriodEnd,
        cancelledAt: null,
        billingProvider: event.provider,
        billingProviderSubscriptionId: event.providerSubscriptionId,
        updatedAt: now,
      };
    case "subscription.payment_failed":
      return {
        planCode: current.planCode,
        status: "past_due",
        currentPeriodStart: current.currentPeriodStart,
        currentPeriodEnd: current.currentPeriodEnd,
        cancelAtPeriodEnd: current.cancelAtPeriodEnd,
        cancelledAt: current.cancelledAt,
        billingProvider: event.provider,
        billingProviderSubscriptionId: event.providerSubscriptionId,
        updatedAt: now,
      };
    case "subscription.cancel_scheduled":
      return {
        planCode: current.planCode,
        status: current.status as SubscriptionStatus,
        currentPeriodStart: current.currentPeriodStart,
        currentPeriodEnd: current.currentPeriodEnd,
        cancelAtPeriodEnd: true,
        cancelledAt: current.cancelledAt,
        billingProvider: event.provider,
        billingProviderSubscriptionId: event.providerSubscriptionId,
        updatedAt: now,
      };
    case "subscription.cancelled":
      return {
        planCode: current.planCode,
        status: "cancelled",
        currentPeriodStart: current.currentPeriodStart,
        currentPeriodEnd: current.currentPeriodEnd,
        cancelAtPeriodEnd: false,
        cancelledAt: current.cancelledAt ?? now,
        billingProvider: event.provider,
        billingProviderSubscriptionId: event.providerSubscriptionId,
        updatedAt: now,
      };
    default:
      // Exhaustive for the declared canonical event union; retained for runtime safety.
      throw new BillingSubscriptionEventError(`Unsupported billing event type: ${String(event.eventType)}.`);
  }
}
