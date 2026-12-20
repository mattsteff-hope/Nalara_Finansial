import { afterEach, describe, expect, it, vi } from "vitest";
import type { BillingCheckoutRequest } from "../checkout-provider";
import { getConfiguredBillingCheckoutProvider } from "../checkout-provider-config";
import { MockBillingCheckoutProvider } from "./mock-checkout-provider";

const REQUEST: BillingCheckoutRequest = {
  checkoutSessionId: 7,
  reference: "nalara-sub-5-growth-11111111-1111-4111-8111-111111111111",
  companyId: 5,
  planCode: "growth",
  amountCents: 24_900_000,
  currency: "IDR",
  interval: "month",
  successUrl: "https://erp.example.test/dashboard/billing?checkout=success",
  cancelUrl: "https://erp.example.test/dashboard/billing?checkout=cancelled",
  customer: {
    companyName: "Test Company",
    contactName: "Admin",
    contactEmail: "admin@example.test",
  },
  now: new Date("2027-02-01T00:00:00.000Z"),
};

afterEach(() => vi.unstubAllEnvs());

describe("mock hosted checkout provider", () => {
  it("returns a same-origin test checkout URL with a unique session", async () => {
    const provider = new MockBillingCheckoutProvider();
    expect(provider.name).toBe("mock");
    const result = await provider.createHostedCheckout(REQUEST);
    expect(result).toMatchObject({
      providerSessionId: "mock-session-7",
      checkoutUrl: "https://erp.example.test/dashboard/billing?mockCheckout=7",
    });
    expect(result.expiresAt?.toISOString()).toBe("2027-02-01T00:30:00.000Z");
  });

  it("is available only when explicitly configured outside production", () => {
    vi.stubEnv("BILLING_PROVIDER", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(getConfiguredBillingCheckoutProvider()).toBeNull();

    vi.stubEnv("BILLING_PROVIDER", "mock");
    expect(getConfiguredBillingCheckoutProvider()?.name).toBe("mock");

    vi.stubEnv("NODE_ENV", "production");
    expect(getConfiguredBillingCheckoutProvider()).toBeNull();
  });
});
