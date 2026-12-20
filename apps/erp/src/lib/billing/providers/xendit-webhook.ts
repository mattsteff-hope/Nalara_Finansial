import { createHash, timingSafeEqual } from "node:crypto";
import type { BillingSubscriptionEvent } from "../subscription-events";
import { parseXenditSubscriptionReference } from "./xendit-reference";

/**
 * Xendit Subscriptions webhook boundary (Workstream B3).
 *
 * Xendit authenticates subscription callbacks with the `x-callback-token`
 * header. The route compares it with the configured dashboard token before
 * parsing anything. Xendit does not supply a top-level event ID for these
 * callbacks, so provider event IDs are deterministic combinations of the
 * event name and the plan/cycle ID. Events that can occur repeatedly for the
 * same cycle (such as retrying notifications) are acknowledged and ignored.
 *
 * Sources (checked 20 December 2026):
 *   https://docs.xendit.co/apidocs/subscription-webhook
 *   https://docs.xendit.co/docs/handling-webhooks
 *   https://docs.xendit.co/docs/fixed-amount-subscriptions
 */

export const XENDIT_PROVIDER = "xendit";

export class XenditWebhookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "XenditWebhookError";
  }
}

export type XenditWebhookNormalization =
  | { kind: "event"; event: BillingSubscriptionEvent }
  | { kind: "ignored"; xenditEvent: string; reason: string };

/**
 * Compare a webhook's callback token with the configured token. Hashing both
 * inputs first gives equal-length buffers and avoids timing or length leaks.
 */
export function verifyXenditCallbackToken(
  provided: string | null | undefined,
  expected: string | undefined,
): boolean {
  if (!provided || !expected) return false;
  const providedDigest = createHash("sha256").update(provided, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as JsonObject;
}

function requireObject(value: unknown, field: string): JsonObject {
  const result = asObject(value);
  if (!result) throw new XenditWebhookError(`Xendit webhook field "${field}" must be an object.`);
  return result;
}

function requireText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new XenditWebhookError(`Xendit webhook field "${field}" must be a non-empty string.`);
  }
  return value;
}

function requireDate(value: unknown, field: string): Date {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new XenditWebhookError(`Xendit webhook field "${field}" must be a date-time string.`);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new XenditWebhookError(`Xendit webhook field "${field}" is not a valid date-time.`);
  }
  return parsed;
}

/**
 * Add one calendar month in UTC, clamping to the last day of the target month.
 * Xendit schedules monthly cycles; this derives the paid-period end from the
 * cycle's `scheduled_timestamp`. The plan is monthly-only while billing is
 * first launched, so this matches the subscription schedule.
 */
export function addOneMonthlyPeriod(start: Date): Date {
  if (Number.isNaN(start.getTime())) throw new RangeError("start must be a valid date.");

  const targetMonthIndex = start.getUTCMonth() + 1;
  const targetYear = start.getUTCFullYear() + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(start.getUTCDate(), daysInTargetMonth);

  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      targetDay,
      start.getUTCHours(),
      start.getUTCMinutes(),
      start.getUTCSeconds(),
      start.getUTCMilliseconds(),
    ),
  );
}

function requireReference(data: JsonObject) {
  const referenceId = requireText(data.reference_id, "data.reference_id");
  const reference = parseXenditSubscriptionReference(referenceId);
  if (!reference) {
    throw new XenditWebhookError("Xendit subscription reference_id is not a recognised Nalara checkout reference.");
  }
  return reference;
}

function assertStatusIfPresent(data: JsonObject, expected: string, eventName: string): void {
  if (data.status !== undefined && data.status !== expected) {
    throw new XenditWebhookError(`Xendit ${eventName} payload has status ${String(data.status)} instead of ${expected}.`);
  }
}

const IGNORED_EVENTS: Record<string, string> = {
  "recurring.plan.activated":
    "Plan activation does not grant access; a paid subscription starts with a successful cycle.",
  "recurring.cycle.created": "Cycle creation does not change entitlement.",
  "recurring.cycle.retrying":
    "A retry is in progress; entitlement changes only after the final cycle outcome.",
  "recurring.cycle.force_attempt_failed":
    "A forced-attempt failure is not the final cycle outcome.",
};

function ignored(xenditEvent: string, reason: string): XenditWebhookNormalization {
  return { kind: "ignored", xenditEvent, reason };
}

/**
 * Turn a verified Xendit subscription callback into one canonical Nalara
 * billing event. A return of `kind: "ignored"` still acknowledges the webhook
 * (HTTP 200) but does not touch subscription state or the billing ledger.
 *
 * State-changing mappings:
 *   recurring.cycle.succeeded, cycle_number 1 -> checkout.paid
 *   recurring.cycle.succeeded, cycle_number > 1 -> subscription.renewed
 *   recurring.cycle.failed                     -> subscription.payment_failed
 *   recurring.plan.inactivated                 -> subscription.cancelled
 *
 * `recurring.cycle.retrying` is intentionally ignored: access changes only
 * once Xendit reports either final success or final failure after retries.
 * Plan activation and cycle-created events do not by themselves change
 * entitlement. Unknown/payment-only Xendit events are acknowledged and ignored.
 */
export function normalizeXenditSubscriptionWebhook(
  payload: unknown,
  payloadHash: string,
): XenditWebhookNormalization {
  const top = asObject(payload);
  if (!top) throw new XenditWebhookError("Xendit webhook body must be a JSON object.");

  const eventName = requireText(top.event, "event");
  if (Object.hasOwn(IGNORED_EVENTS, eventName)) {
    return ignored(eventName, IGNORED_EVENTS[eventName]);
  }
  if (
    eventName !== "recurring.cycle.succeeded" &&
    eventName !== "recurring.cycle.failed" &&
    eventName !== "recurring.plan.inactivated"
  ) {
    return ignored(eventName, "Event is not part of the subscription lifecycle mapping.");
  }

  const data = requireObject(top.data, "data");
  const reference = requireReference(data);

  if (eventName === "recurring.plan.inactivated") {
    const planId = requireText(data.id, "data.id");
    assertStatusIfPresent(data, "INACTIVE", eventName);
    const event: BillingSubscriptionEvent = {
      provider: XENDIT_PROVIDER,
      providerEventId: `${eventName}:${planId}`,
      eventType: "subscription.cancelled",
      companyId: reference.companyId,
      providerSubscriptionId: planId,
      planCode: null,
      periodStart: null,
      periodEnd: null,
      payloadHash,
    };
    return { kind: "event", event };
  }

  const cycleId = requireText(data.id, "data.id");
  const planId = requireText(data.plan_id, "data.plan_id");

  if (eventName === "recurring.cycle.failed") {
    assertStatusIfPresent(data, "FAILED", eventName);
    const event: BillingSubscriptionEvent = {
      provider: XENDIT_PROVIDER,
      providerEventId: `${eventName}:${cycleId}`,
      eventType: "subscription.payment_failed",
      companyId: reference.companyId,
      providerSubscriptionId: planId,
      planCode: null,
      periodStart: null,
      periodEnd: null,
      payloadHash,
    };
    return { kind: "event", event };
  }

  assertStatusIfPresent(data, "SUCCEEDED", eventName);
  const cycleNumber = data.cycle_number;
  if (typeof cycleNumber !== "number" || !Number.isInteger(cycleNumber) || cycleNumber < 1) {
    throw new XenditWebhookError("Xendit recurring cycle webhook requires a positive integer cycle_number.");
  }
  const periodStart = requireDate(data.scheduled_timestamp, "data.scheduled_timestamp");
  const periodEnd = addOneMonthlyPeriod(periodStart);
  const firstCycle = cycleNumber === 1;
  const event: BillingSubscriptionEvent = {
    provider: XENDIT_PROVIDER,
    providerEventId: `${eventName}:${cycleId}`,
    eventType: firstCycle ? "checkout.paid" : "subscription.renewed",
    companyId: reference.companyId,
    providerSubscriptionId: planId,
    planCode: firstCycle ? reference.planCode : null,
    periodStart,
    periodEnd,
    payloadHash,
  };
  return { kind: "event", event };
}
