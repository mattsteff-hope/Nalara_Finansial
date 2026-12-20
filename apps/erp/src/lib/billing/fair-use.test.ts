import { describe, expect, it } from "vitest";
import {
  FAIR_USE_METRICS,
  GROWTH_FAIR_USE_LIMITS,
  fairUseLimitsForPlan,
  hasReachedFairUseLimit,
} from "./fair-use";

describe("Growth fair-use limits", () => {
  it("uses the founder-selected guardrails", () => {
    expect(GROWTH_FAIR_USE_LIMITS).toEqual({
      activeEmployees: 50,
      projects: 25,
      activeConnectors: 3,
    });
  });

  it("leaves legacy unlimited and applies the same caps to non-legacy feature access", () => {
    expect(fairUseLimitsForPlan("legacy")).toBeNull();
    expect(fairUseLimitsForPlan("growth")).toBe(GROWTH_FAIR_USE_LIMITS);
    expect(fairUseLimitsForPlan("starter")).toBe(GROWTH_FAIR_USE_LIMITS);
  });

  it("blocks the next record at the cap but not below it", () => {
    expect(hasReachedFairUseLimit(49, 50)).toBe(false);
    expect(hasReachedFairUseLimit(50, 50)).toBe(true);
    expect(hasReachedFairUseLimit(51, 50)).toBe(true);
  });

  it("caps only the three chosen metrics and leaves budgets and AI uncapped", () => {
    expect(FAIR_USE_METRICS.map((metric) => [metric.key, metric.feature])).toEqual([
      ["activeEmployees", "payroll"],
      ["projects", "projects"],
      ["activeConnectors", "integrations"],
    ]);
  });
});
