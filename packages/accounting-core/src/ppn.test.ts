import { describe, it, expect } from "vitest";
import { DEFAULT_PPN_RATE, calculatePpnCents } from "./ppn";

describe("DEFAULT_PPN_RATE", () => {
  it("is the effective 11% rate (12% statutory x 11/12 reduced base, PP 1/2025)", () => {
    expect(DEFAULT_PPN_RATE).toBe(0.11);
  });
});

describe("calculatePpnCents", () => {
  it("computes 11% PPN on a round base amount", () => {
    // Rp 10,000,000 base -> Rp 1,100,000 PPN.
    expect(calculatePpnCents(10_000_000_00)).toBe(1_100_000_00);
  });

  it("rounds to the nearest cent rather than truncating", () => {
    // 333 * 0.11 = 36.63 -> rounds to 37.
    expect(calculatePpnCents(333, 0.11)).toBe(37);
  });

  it("accepts a custom rate, e.g. the 12% luxury-goods rate", () => {
    expect(calculatePpnCents(10_000_000_00, 0.12)).toBe(1_200_000_00);
  });

  it("returns 0 for a zero base", () => {
    expect(calculatePpnCents(0)).toBe(0);
  });

  it("returns 0 for a 0% rate", () => {
    expect(calculatePpnCents(10_000_000_00, 0)).toBe(0);
  });

  it("never returns a fractional cent (integer cents, architecture rule #1)", () => {
    for (const base of [1, 99, 12_345, 1_000_001, 7_777_777]) {
      expect(Number.isInteger(calculatePpnCents(base))).toBe(true);
    }
  });
});
