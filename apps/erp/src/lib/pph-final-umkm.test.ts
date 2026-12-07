import { describe, it, expect } from "vitest";
import { DEFAULT_UMKM_RATE_BPS, calculatePphFinalUmkmCents } from "./pph-final-umkm";

describe("DEFAULT_UMKM_RATE_BPS", () => {
  it("is 50 bps (0.5%), the PP 23/2018 / PP 55/2022 final UMKM rate", () => {
    expect(DEFAULT_UMKM_RATE_BPS).toBe(50);
  });
});

describe("calculatePphFinalUmkmCents", () => {
  it("computes 0.5% of a round month's gross revenue", () => {
    // Rp 100,000,000 gross -> Rp 500,000 final tax.
    expect(calculatePphFinalUmkmCents(100_000_000_00)).toBe(500_000_00);
  });

  it("rounds to the nearest cent", () => {
    // 333 * 50 / 10000 = 1.665 -> rounds to 2.
    expect(calculatePphFinalUmkmCents(333)).toBe(2);
  });

  it("accepts a custom rate in bps", () => {
    // 100 bps = 1%.
    expect(calculatePphFinalUmkmCents(100_000_000_00, 100)).toBe(1_000_000_00);
  });

  it("returns 0 for zero gross revenue", () => {
    expect(calculatePphFinalUmkmCents(0)).toBe(0);
  });

  it("never returns a fractional cent (integer cents, architecture rule #1)", () => {
    for (const gross of [1, 999, 123_456, 7_777_777]) {
      expect(Number.isInteger(calculatePphFinalUmkmCents(gross))).toBe(true);
    }
  });
});
