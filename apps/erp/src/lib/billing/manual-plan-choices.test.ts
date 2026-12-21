import { describe, expect, it } from "vitest";
import { getAvailableManualPlanCodes, isManualPlanCode } from "./manual-plan-choices";

describe("manual billing plan choices", () => {
  it("offers both public plans to trial, past-due and cancelled companies", () => {
    for (const effectiveStatus of ["trialing", "past_due", "cancelled"]) {
      expect(getAvailableManualPlanCodes({ planCode: "growth", effectiveStatus })).toEqual(["starter", "growth"]);
      expect(getAvailableManualPlanCodes({ planCode: "starter", effectiveStatus })).toEqual(["starter", "growth"]);
    }
  });

  it("offers only Growth to an active Starter company and nothing to active Growth", () => {
    expect(getAvailableManualPlanCodes({ planCode: "starter", effectiveStatus: "active" })).toEqual(["growth"]);
    expect(getAvailableManualPlanCodes({ planCode: "growth", effectiveStatus: "active" })).toEqual([]);
  });

  it("never offers paid plans to legacy access, regardless of stored status", () => {
    expect(getAvailableManualPlanCodes({ planCode: "legacy", effectiveStatus: "active" })).toEqual([]);
    expect(getAvailableManualPlanCodes({ planCode: "legacy", effectiveStatus: "trialing" })).toEqual([]);
  });

  it("accepts only public plan codes", () => {
    expect(isManualPlanCode("starter")).toBe(true);
    expect(isManualPlanCode("growth")).toBe(true);
    expect(isManualPlanCode("legacy")).toBe(false);
    expect(isManualPlanCode("enterprise")).toBe(false);
  });
});
