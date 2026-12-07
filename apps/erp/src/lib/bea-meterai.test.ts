import { describe, it, expect } from "vitest";
import { isBeaMeteraiRequired, stampDutyStatus, BEA_METERAI_THRESHOLD_CENTS, BEA_METERAI_DUTY_CENTS } from "./bea-meterai";

describe("Bea Meterai thresholds", () => {
  it("threshold is Rp 5,000,000", () => {
    expect(BEA_METERAI_THRESHOLD_CENTS).toBe(500_000_000);
  });

  it("duty is a flat Rp 10,000", () => {
    expect(BEA_METERAI_DUTY_CENTS).toBe(1_000_000);
  });
});

describe("isBeaMeteraiRequired", () => {
  it("is false at exactly the threshold (strictly greater than, per UU No. 10/2020)", () => {
    expect(isBeaMeteraiRequired(BEA_METERAI_THRESHOLD_CENTS)).toBe(false);
  });

  it("is true just above the threshold", () => {
    expect(isBeaMeteraiRequired(BEA_METERAI_THRESHOLD_CENTS + 1)).toBe(true);
  });

  it("is false well below the threshold", () => {
    expect(isBeaMeteraiRequired(1_000_000_00)).toBe(false);
  });

  it("is false for zero", () => {
    expect(isBeaMeteraiRequired(0)).toBe(false);
  });
});

describe("stampDutyStatus", () => {
  it("is 'not_required' below the threshold regardless of the stamped flag", () => {
    expect(stampDutyStatus(1_000_000_00, false)).toBe("not_required");
    expect(stampDutyStatus(1_000_000_00, true)).toBe("not_required");
  });

  it("is 'required' above the threshold when not yet stamped", () => {
    expect(stampDutyStatus(10_000_000_00, false)).toBe("required");
  });

  it("is 'stamped' above the threshold once acknowledged", () => {
    expect(stampDutyStatus(10_000_000_00, true)).toBe("stamped");
  });
});
