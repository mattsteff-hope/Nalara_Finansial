import { describe, it, expect } from "vitest";
import { calculatePph21MonthlyCents, terCategoryForPtkp, type PtkpStatus } from "./pph21";

describe("terCategoryForPtkp", () => {
  it("maps each PTKP status to its PMK 168/2023 Lampiran II TER category", () => {
    const expected: Record<PtkpStatus, "A" | "B" | "C"> = {
      TK0: "A",
      TK1: "A",
      K0: "A",
      TK2: "B",
      TK3: "B",
      K1: "B",
      K2: "B",
      K3: "C",
    };
    for (const [status, category] of Object.entries(expected) as [PtkpStatus, "A" | "B" | "C"][]) {
      expect(terCategoryForPtkp(status)).toBe(category);
    }
  });
});

describe("calculatePph21MonthlyCents", () => {
  it("returns 0 for zero or negative gross income", () => {
    expect(calculatePph21MonthlyCents(0, "TK0", true)).toBe(0);
    expect(calculatePph21MonthlyCents(-100, "TK0", true)).toBe(0);
  });

  it("returns 0 below the first nonzero TER A bracket floor (Rp 5,400,000)", () => {
    const belowFloorCents = 5_000_000_00; // Rp 5,000,000
    expect(calculatePph21MonthlyCents(belowFloorCents, "TK0", true)).toBe(0);
  });

  it("applies the 2.5% rate exactly at the TER A Rp 5,400,000 floor, with an NPWP on file", () => {
    const grossCents = 5_400_000_00; // Rp 5,400,000
    // Rp 5,400,000 * 2.5% = Rp 13,500 -> 1,350,000 cents.
    expect(calculatePph21MonthlyCents(grossCents, "TK0", true)).toBe(1_350_000);
  });

  it("applies the PMK 168/2023 20% no-NPWP surcharge (effective rate x 1.2)", () => {
    const grossCents = 5_400_000_00;
    const withNpwp = calculatePph21MonthlyCents(grossCents, "TK0", true);
    const withoutNpwp = calculatePph21MonthlyCents(grossCents, "TK0", false);
    expect(withoutNpwp).toBe(Math.round(withNpwp * 1.2));
  });

  it("selects TER B for TK2 at its own bracket schedule (Rp 6,200,000 floor, not TER A's Rp 5,400,000)", () => {
    // A gross between TER A's and TER B's first floors is taxed under A but not yet under B.
    const betweenFloors = 5_800_000_00; // Rp 5,800,000: >= TER A's 5,400,000 floor, < TER B's 6,200,000 floor
    expect(calculatePph21MonthlyCents(betweenFloors, "TK0", true)).toBeGreaterThan(0); // TER A (category A)
    expect(calculatePph21MonthlyCents(betweenFloors, "TK2", true)).toBe(0); // TER B (category B) — still below its own floor
  });

  it("is monotonically non-decreasing in gross income, within a fixed PTKP status", () => {
    const steps = [0, 1_000_000_00, 5_400_000_00, 10_000_000_00, 50_000_000_00, 200_000_000_00, 1_500_000_000_00];
    let prev = -1;
    for (const gross of steps) {
      const tax = calculatePph21MonthlyCents(gross, "K3", true);
      expect(tax).toBeGreaterThanOrEqual(prev);
      prev = tax;
    }
  });

  it("does not throw and applies the top bracket for income beyond the highest published floor", () => {
    const veryHigh = 5_000_000_000_00; // Rp 5,000,000,000/month
    expect(() => calculatePph21MonthlyCents(veryHigh, "TK0", true)).not.toThrow();
    expect(calculatePph21MonthlyCents(veryHigh, "TK0", true)).toBeGreaterThan(0);
  });

  it("always returns an integer number of cents (architecture rule #1)", () => {
    for (const gross of [1_234_567, 5_400_001_00, 99_999_999]) {
      expect(Number.isInteger(calculatePph21MonthlyCents(gross, "K1", false))).toBe(true);
    }
  });
});
