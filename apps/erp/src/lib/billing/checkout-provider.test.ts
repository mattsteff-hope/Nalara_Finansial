import { describe, expect, it } from "vitest";
import { getCheckoutPlanPricing } from "./checkout-provider";

describe("checkout plan pricing", () => {
  it("maps the founder-set public prices into checkout amounts", () => {
    expect(getCheckoutPlanPricing("starter")).toEqual({
      planCode: "starter",
      amountCents: 9_900_000,
      currency: "IDR",
    });
    expect(getCheckoutPlanPricing("growth")).toEqual({
      planCode: "growth",
      amountCents: 24_900_000,
      currency: "IDR",
    });
  });

  it("never offers legacy or unknown plans for checkout", () => {
    expect(getCheckoutPlanPricing("legacy")).toBeNull();
    expect(getCheckoutPlanPricing("enterprise")).toBeNull();
    expect(getCheckoutPlanPricing("")).toBeNull();
  });
});
