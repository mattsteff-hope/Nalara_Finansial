import { describe, expect, it } from "vitest";
import { validateBillingSubscriptionEvent } from "../subscription-events";
import { addOneMonthlyPeriod } from "../billing-period";
import {
  createBillingCheckoutReference,
  parseBillingCheckoutReference,
} from "../checkout-reference";
import {
  normalizeXenditSubscriptionWebhook,
  verifyXenditCallbackToken,
  XenditWebhookError,
} from "./xendit-webhook";

const REFERENCE = "nalara-sub-7-growth-11111111-1111-4111-8111-111111111111";
const PLAN_ID = "repl_test_0001";
const PAYLOAD_HASH = "a".repeat(64);
const SCHEDULED = "2026-12-20T21:30:00.000Z";

function cyclePayload(
  event: string,
  dataOverrides: Record<string, unknown> = {},
  topOverrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    event,
    business_id: "business_test",
    created: "2026-12-20T21:31:00.000Z",
    api_version: "2026-01-01",
    data: {
      id: "recy_test_0001",
      type: "IMMEDIATE",
      reference_id: REFERENCE,
      plan_id: PLAN_ID,
      customer_id: "cust_test",
      cycle_number: 1,
      status: "SUCCEEDED",
      scheduled_timestamp: SCHEDULED,
      currency: "IDR",
      amount: 199000,
      ...dataOverrides,
    },
    ...topOverrides,
  };
}

describe("Xendit callback token verification", () => {
  it("accepts an exact token and rejects wrong, missing or empty tokens", () => {
    expect(verifyXenditCallbackToken("callback-token-value", "callback-token-value")).toBe(true);
    expect(verifyXenditCallbackToken("wrong-token", "callback-token-value")).toBe(false);
    expect(verifyXenditCallbackToken("callback-token-value ", "callback-token-value")).toBe(false);
    expect(verifyXenditCallbackToken(null, "callback-token-value")).toBe(false);
    expect(verifyXenditCallbackToken("", "callback-token-value")).toBe(false);
    expect(verifyXenditCallbackToken("callback-token-value", undefined)).toBe(false);
  });
});

describe("Xendit subscription references", () => {
  it("round-trips a company and public plan through a unique reference", () => {
    const first = createBillingCheckoutReference(42, "growth");
    const second = createBillingCheckoutReference(42, "growth");
    expect(first).toMatch(/^nalara-sub-42-growth-/);
    expect(first).not.toBe(second);
    expect(parseBillingCheckoutReference(first)).toMatchObject({ companyId: 42, planCode: "growth" });
    expect(parseBillingCheckoutReference(createBillingCheckoutReference(42, "starter"))).toMatchObject({
      companyId: 42,
      planCode: "starter",
    });
  });

  it("rejects non-public plans and malformed or foreign references", () => {
    expect(() => createBillingCheckoutReference(42, "legacy")).toThrow(/public plan/i);
    expect(parseBillingCheckoutReference("nalara-sub-42-legacy-11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(parseBillingCheckoutReference("someone-elses-reference")).toBeNull();
    expect(parseBillingCheckoutReference(REFERENCE.replace("growth", "starter"))).not.toBeNull();
    expect(parseBillingCheckoutReference(REFERENCE.replace("nalara-sub", "nalara-other"))).toBeNull();
  });
});

describe("Xendit subscription webhook mapping", () => {
  it("maps the first successful cycle to checkout.paid with a one-month paid period", () => {
    const result = normalizeXenditSubscriptionWebhook(cyclePayload("recurring.cycle.succeeded"), PAYLOAD_HASH);
    expect(result.kind).toBe("event");
    if (result.kind !== "event") throw new Error("expected an event");
    expect(result.event).toMatchObject({
      provider: "xendit",
      providerEventId: "recurring.cycle.succeeded:recy_test_0001",
      eventType: "checkout.paid",
      companyId: 7,
      providerSubscriptionId: PLAN_ID,
      planCode: "growth",
      payloadHash: PAYLOAD_HASH,
      periodStart: new Date(SCHEDULED),
      periodEnd: new Date("2027-01-20T21:30:00.000Z"),
    });
    expect(() => validateBillingSubscriptionEvent(result.event)).not.toThrow();
  });

  it("maps later successful cycles to subscription.renewed", () => {
    const result = normalizeXenditSubscriptionWebhook(
      cyclePayload("recurring.cycle.succeeded", {
        id: "recy_test_0002",
        cycle_number: 2,
        type: "SCHEDULED",
        scheduled_timestamp: "2027-01-20T21:30:00.000Z",
      }),
      PAYLOAD_HASH,
    );
    expect(result.kind).toBe("event");
    if (result.kind !== "event") throw new Error("expected an event");
    expect(result.event).toMatchObject({
      providerEventId: "recurring.cycle.succeeded:recy_test_0002",
      eventType: "subscription.renewed",
      planCode: null,
      providerSubscriptionId: PLAN_ID,
      periodStart: new Date("2027-01-20T21:30:00.000Z"),
      periodEnd: new Date("2027-02-20T21:30:00.000Z"),
    });
    expect(() => validateBillingSubscriptionEvent(result.event)).not.toThrow();
  });

  it("maps a cycle failure after retries to payment_failed without prescribing a period", () => {
    const result = normalizeXenditSubscriptionWebhook(
      cyclePayload("recurring.cycle.failed", { id: "recy_failed_0002", cycle_number: 2, status: "FAILED" }),
      PAYLOAD_HASH,
    );
    expect(result.kind).toBe("event");
    if (result.kind !== "event") throw new Error("expected an event");
    expect(result.event).toMatchObject({
      providerEventId: "recurring.cycle.failed:recy_failed_0002",
      eventType: "subscription.payment_failed",
      companyId: 7,
      providerSubscriptionId: PLAN_ID,
      planCode: null,
      periodStart: null,
      periodEnd: null,
    });
    expect(() => validateBillingSubscriptionEvent(result.event)).not.toThrow();
  });

  it("maps plan inactivation to subscription.cancelled", () => {
    const payload = {
      event: "recurring.plan.inactivated",
      business_id: "business_test",
      created: "2026-12-20T21:31:00.000Z",
      data: {
        id: PLAN_ID,
        reference_id: REFERENCE,
        status: "INACTIVE",
        currency: "IDR",
        amount: 199000,
      },
    };
    const result = normalizeXenditSubscriptionWebhook(payload, PAYLOAD_HASH);
    expect(result.kind).toBe("event");
    if (result.kind !== "event") throw new Error("expected an event");
    expect(result.event).toMatchObject({
      providerEventId: `recurring.plan.inactivated:${PLAN_ID}`,
      eventType: "subscription.cancelled",
      companyId: 7,
      providerSubscriptionId: PLAN_ID,
      planCode: null,
      periodStart: null,
      periodEnd: null,
    });
    expect(() => validateBillingSubscriptionEvent(result.event)).not.toThrow();
  });

  it("acknowledges non-state Xendit events without creating a billing event", () => {
    for (const event of [
      "recurring.plan.activated",
      "recurring.cycle.created",
      "recurring.cycle.retrying",
      "recurring.cycle.force_attempt_failed",
      "payment.succeeded",
    ]) {
      const result = normalizeXenditSubscriptionWebhook(cyclePayload(event), PAYLOAD_HASH);
      expect(result).toMatchObject({ kind: "ignored", xenditEvent: event });
    }
  });

  it("rejects invalid references, missing cycle numbers and status/event mismatches", () => {
    expect(() =>
      normalizeXenditSubscriptionWebhook(cyclePayload("recurring.cycle.succeeded", { reference_id: "other" }), PAYLOAD_HASH),
    ).toThrow(XenditWebhookError);
    expect(() =>
      normalizeXenditSubscriptionWebhook(cyclePayload("recurring.cycle.succeeded", { cycle_number: undefined }), PAYLOAD_HASH),
    ).toThrow(/cycle_number/i);
    expect(() =>
      normalizeXenditSubscriptionWebhook(cyclePayload("recurring.cycle.succeeded", { status: "FAILED" }), PAYLOAD_HASH),
    ).toThrow(/status/i);
    expect(() => normalizeXenditSubscriptionWebhook(null, PAYLOAD_HASH)).toThrow(XenditWebhookError);
    expect(() => normalizeXenditSubscriptionWebhook({ event: "recurring.cycle.succeeded" }, PAYLOAD_HASH)).toThrow(
      XenditWebhookError,
    );
  });
});

describe("monthly billing-period arithmetic", () => {
  it("adds one UTC calendar month", () => {
    expect(addOneMonthlyPeriod(new Date("2026-12-20T21:30:00.000Z")).toISOString()).toBe(
      "2027-01-20T21:30:00.000Z",
    );
    expect(addOneMonthlyPeriod(new Date("2027-12-31T23:59:59.123Z")).toISOString()).toBe(
      "2028-01-31T23:59:59.123Z",
    );
  });

  it("clamps month-end dates including leap years", () => {
    expect(addOneMonthlyPeriod(new Date("2026-01-31T10:00:00.000Z")).toISOString()).toBe(
      "2026-02-28T10:00:00.000Z",
    );
    expect(addOneMonthlyPeriod(new Date("2028-01-31T10:00:00.000Z")).toISOString()).toBe(
      "2028-02-29T10:00:00.000Z",
    );
    expect(addOneMonthlyPeriod(new Date("2028-03-31T10:00:00.000Z")).toISOString()).toBe(
      "2028-04-30T10:00:00.000Z",
    );
  });
});
