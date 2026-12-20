import { describe, expect, it } from "vitest";
import { FEATURE_KEYS, PLAN_CATALOG, PUBLIC_PLANS, isFeatureShipped } from "./plans";
import { formatIdrCents } from "./price-format";

describe("B1 plan prices", () => {
  it("uses the founder-set monthly prices before PPN", () => {
    expect(PLAN_CATALOG.starter.monthlyPriceCents).toBe(9_900_000);
    expect(PLAN_CATALOG.growth.monthlyPriceCents).toBe(24_900_000);
    expect(PLAN_CATALOG.legacy.monthlyPriceCents).toBeNull();
    expect(PUBLIC_PLANS.every((plan) => (plan.monthlyPriceCents ?? 0) > 0)).toBe(true);
  });

  it("formats rupiah-cents prices as whole Rupiah amounts in both languages", () => {
    const english = formatIdrCents(24_900_000, "en").replace(/\s/g, " ");
    const indonesian = formatIdrCents(9_900_000, "id").replace(/\s/g, " ");
    expect(english).toMatch(/249,000/);
    expect(indonesian).toMatch(/99\.000/);
    expect(english).toMatch(/Rp|IDR/);
    expect(indonesian).toMatch(/Rp|IDR/);
  });

  it("keeps unshipped integration and AI keys out of customer-facing availability claims", () => {
    expect(FEATURE_KEYS.filter(isFeatureShipped)).toEqual(["payroll", "budgets", "projects"]);
    expect(isFeatureShipped("integrations")).toBe(false);
    expect(isFeatureShipped("ai")).toBe(false);
  });
});
