import { describe, expect, it } from "vitest";
import {
  applyBillingSubscriptionEvent,
  BillingSubscriptionEventError,
  validateBillingSubscriptionEvent,
  type BillingSubscriptionEvent,
  type BillingSubscriptionState,
} from "./subscription-events";

const HASH = "a".repeat(64);
const NOW = new Date("2026-12-20T00:00:00.000Z");
const PERIOD_START = new Date("2026-12-20T01:00:00.000Z");
const PERIOD_END = new Date("2027-01-20T01:00:00.000Z");

function makeEvent(overrides: Partial<BillingSubscriptionEvent> = {}): BillingSubscriptionEvent {
  return {
    provider: "provider_test",
    providerEventId: "evt_1",
    eventType: "checkout.paid",
    companyId: 7,
    providerSubscriptionId: "sub_1",
    planCode: "growth",
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    payloadHash: HASH,
    ...overrides,
  };
}

function makeCurrent(overrides: Partial<BillingSubscriptionState> = {}): BillingSubscriptionState {
  return {
    planCode: "growth",
    status: "active",
    currentPeriodStart: new Date("2026-11-20T01:00:00.000Z"),
    currentPeriodEnd: new Date("2026-12-20T01:00:00.000Z"),
    cancelAtPeriodEnd: false,
    cancelledAt: null,
    billingProvider: "provider_test",
    billingProviderSubscriptionId: "sub_1",
    ...overrides,
  };
}

describe("billing subscription events", () => {
  it("activates a plan after a successful checkout, including from a trial", () => {
    const trial: BillingSubscriptionState = {
      planCode: "starter",
      status: "trialing",
      currentPeriodStart: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      cancelledAt: null,
      billingProvider: null,
      billingProviderSubscriptionId: null,
    };
    const patch = applyBillingSubscriptionEvent(trial, makeEvent(), NOW);
    expect(patch).toMatchObject({
      planCode: "growth",
      status: "active",
      currentPeriodStart: PERIOD_START,
      currentPeriodEnd: PERIOD_END,
      cancelAtPeriodEnd: false,
      cancelledAt: null,
      billingProvider: "provider_test",
      billingProviderSubscriptionId: "sub_1",
      updatedAt: NOW,
    });
  });

  it("can create the subscription row for a paid checkout when none exists", () => {
    const patch = applyBillingSubscriptionEvent(null, makeEvent(), NOW);
    expect(patch.planCode).toBe("growth");
    expect(patch.status).toBe("active");
  });

  it("allows checkout.paid to switch to a newly purchased provider subscription", () => {
    const current = makeCurrent();
    const patch = applyBillingSubscriptionEvent(
      current,
      makeEvent({ providerSubscriptionId: "sub_new", planCode: "starter", periodEnd: new Date("2027-02-20T01:00:00.000Z") }),
      NOW,
    );
    expect(patch.planCode).toBe("starter");
    expect(patch.billingProviderSubscriptionId).toBe("sub_new");
    expect(patch.status).toBe("active");
  });

  it("rejects checkout.paid for the internal legacy plan", () => {
    expect(() => applyBillingSubscriptionEvent(null, makeEvent({ planCode: "legacy" }), NOW)).toThrow(
      /public plan/i,
    );
  });

  it("requires a plan and valid period dates for checkout.paid", () => {
    expect(() => validateBillingSubscriptionEvent(makeEvent({ periodStart: null, periodEnd: null }))).toThrow(
      /periodStart and periodEnd/i,
    );
    expect(() => validateBillingSubscriptionEvent(makeEvent({ planCode: null }))).toThrow(/planCode/i);
    expect(() => validateBillingSubscriptionEvent(makeEvent({ periodEnd: PERIOD_START }))).toThrow(
      /periodEnd must be after/i,
    );
  });

  it("renews a subscription for the new provider period", () => {
    const nextStart = new Date("2026-12-20T01:00:00.000Z");
    const nextEnd = new Date("2027-01-20T01:00:00.000Z");
    const current = makeCurrent({ status: "past_due", cancelledAt: NOW });
    const patch = applyBillingSubscriptionEvent(
      current,
      makeEvent({
        eventType: "subscription.renewed",
        periodStart: nextStart,
        periodEnd: nextEnd,
      }),
      NOW,
    );
    expect(patch.status).toBe("active");
    expect(patch.cancelledAt).toBeNull();
    expect(patch.currentPeriodStart).toBe(nextStart);
    expect(patch.currentPeriodEnd).toBe(nextEnd);
    expect(patch.planCode).toBe("growth");
  });

  it("keeps a scheduled cancellation flag on a renewal event", () => {
    const patch = applyBillingSubscriptionEvent(
      makeCurrent({ cancelAtPeriodEnd: true }),
      makeEvent({ eventType: "subscription.renewed" }),
      NOW,
    );
    expect(patch.cancelAtPeriodEnd).toBe(true);
  });

  it("requires a current subscription for lifecycle events", () => {
    expect(() =>
      applyBillingSubscriptionEvent(null, makeEvent({ eventType: "subscription.renewed" }), NOW),
    ).toThrow(/must already exist/i);
  });

  it("moves the subscription to past_due when the provider reports a failed payment", () => {
    const current = makeCurrent();
    const patch = applyBillingSubscriptionEvent(
      current,
      makeEvent({
        eventType: "subscription.payment_failed",
        planCode: null,
        periodStart: null,
        periodEnd: null,
      }),
      NOW,
    );
    expect(patch.status).toBe("past_due");
    expect(patch.currentPeriodEnd).toBe(current.currentPeriodEnd);
    expect(patch.cancelledAt).toBeNull();
  });

  it("schedules cancellation without ending access immediately", () => {
    const patch = applyBillingSubscriptionEvent(
      makeCurrent(),
      makeEvent({
        eventType: "subscription.cancel_scheduled",
        planCode: null,
        periodStart: null,
        periodEnd: null,
      }),
      NOW,
    );
    expect(patch.status).toBe("active");
    expect(patch.cancelAtPeriodEnd).toBe(true);
    expect(patch.cancelledAt).toBeNull();
  });

  it("cancels immediately and records the cancellation time", () => {
    const patch = applyBillingSubscriptionEvent(
      makeCurrent(),
      makeEvent({
        eventType: "subscription.cancelled",
        planCode: null,
        periodStart: null,
        periodEnd: null,
      }),
      NOW,
    );
    expect(patch.status).toBe("cancelled");
    expect(patch.cancelAtPeriodEnd).toBe(false);
    expect(patch.cancelledAt).toBe(NOW);
  });

  it("does not overwrite an existing cancellation time on a repeated cancellation event", () => {
    const earlier = new Date("2026-12-01T00:00:00.000Z");
    const patch = applyBillingSubscriptionEvent(
      makeCurrent({ status: "cancelled", cancelledAt: earlier }),
      makeEvent({
        eventType: "subscription.cancelled",
        planCode: null,
        periodStart: null,
        periodEnd: null,
      }),
      NOW,
    );
    expect(patch.cancelledAt).toBe(earlier);
  });

  it("rejects lifecycle events for a different provider subscription", () => {
    expect(() =>
      applyBillingSubscriptionEvent(
        makeCurrent(),
        makeEvent({
          eventType: "subscription.payment_failed",
          providerSubscriptionId: "sub_other",
          planCode: null,
          periodStart: null,
          periodEnd: null,
        }),
        NOW,
      ),
    ).toThrow(/subscription mismatch/i);
  });

  it("does not reactivate a cancelled subscription via a renewal event", () => {
    expect(() =>
      applyBillingSubscriptionEvent(
        makeCurrent({ status: "cancelled", cancelledAt: NOW }),
        makeEvent({ eventType: "subscription.renewed" }),
        NOW,
      ),
    ).toThrow(/cancelled subscription cannot be reactivated/i);
  });

  it("rejects invalid hashes and unknown event types", () => {
    expect(() => validateBillingSubscriptionEvent(makeEvent({ payloadHash: "not-a-hash" }))).toThrow(
      /SHA-256/i,
    );
    expect(() =>
      validateBillingSubscriptionEvent(
        makeEvent({ eventType: "subscription.reactivated" as unknown as BillingSubscriptionEvent["eventType"] }),
      ),
    ).toThrow(BillingSubscriptionEventError);
  });
});
