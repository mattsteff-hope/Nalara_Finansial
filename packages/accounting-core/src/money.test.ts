import { describe, it, expect } from "vitest";
import { formatCents, formatPercent, parseAmountToCents } from "./money";

// Node's id-ID ICU data separates the "Rp" symbol from the digits with
// a non-breaking space, so exact string equality is brittle across
// ICU/Node versions — normalize whitespace before comparing.
function normalizeSpaces(s: string): string {
  return s.replace(/\s/g, " ");
}

describe("formatCents", () => {
  it("formats whole-rupiah amounts with no decimals", () => {
    expect(normalizeSpaces(formatCents(150_000_00))).toBe("Rp 150.000");
  });

  it("formats zero", () => {
    expect(normalizeSpaces(formatCents(0))).toBe("Rp 0");
  });

  it("formats a non-IDR currency", () => {
    // id-ID locale + USD still yields a currency-symbol-prefixed string; just assert the digits round-trip.
    const out = formatCents(150_00, "USD");
    expect(out).toContain("150");
  });

  it("rounds down sub-cent cents to whole rupiah (architecture rule #1: cents are already the smallest unit)", () => {
    // 1 cent = Rp 0.01 -> displayed with 0 fraction digits.
    expect(normalizeSpaces(formatCents(1))).toBe("Rp 0");
  });
});

describe("formatPercent", () => {
  it("formats a fraction as a whole-number percent", () => {
    expect(formatPercent(0.11)).toContain("11");
  });

  it("formats zero", () => {
    expect(formatPercent(0)).toContain("0");
  });
});

describe("parseAmountToCents", () => {
  it("parses a plain integer string", () => {
    expect(parseAmountToCents("1250000")).toBe(125_000_000);
  });

  it("parses a comma-grouped string", () => {
    expect(parseAmountToCents("1,250,000")).toBe(125_000_000);
  });

  it("parses a decimal amount, keeping exactly 2 fraction digits", () => {
    expect(parseAmountToCents("1250000.50")).toBe(125_000_050);
  });

  it("pads a single fraction digit to 2", () => {
    expect(parseAmountToCents("10.5")).toBe(1050);
  });

  it("truncates extra fraction digits beyond 2 rather than rounding", () => {
    expect(parseAmountToCents("10.999")).toBe(1099);
  });

  it("parses a negative amount", () => {
    expect(parseAmountToCents("-500")).toBe(-50_000);
  });

  it("parses zero", () => {
    expect(parseAmountToCents("0")).toBe(0);
  });

  it("treats a bare fraction (no whole part) as zero whole rupiah", () => {
    expect(parseAmountToCents(".50")).toBe(50);
  });

  it("returns null for an empty string", () => {
    expect(parseAmountToCents("")).toBeNull();
  });

  it("returns null for a lone minus sign", () => {
    expect(parseAmountToCents("-")).toBeNull();
  });

  it("returns null for a lone decimal point", () => {
    expect(parseAmountToCents(".")).toBeNull();
  });

  it("returns null for more than one decimal point", () => {
    expect(parseAmountToCents("1.2.3")).toBeNull();
  });

  it("returns null for Indonesian dot-grouped thousands (ambiguous with a decimal point)", () => {
    expect(parseAmountToCents("1.250.000")).toBeNull();
  });

  it("strips non-numeric characters like a leading currency label before parsing", () => {
    // Only a single "." is treated as the decimal point (see the
    // multiple-dot case below), so a plain "Rp " prefix strips cleanly
    // but Indonesian dot-grouped thousands ("1.250.000") does not —
    // that's covered separately as a rejected/ambiguous input.
    expect(parseAmountToCents("Rp 1250000")).toBe(125_000_000);
  });

  it("never produces a value affected by IEEE-754 float rounding for large amounts", () => {
    // A classic float trap: 0.1 + 0.2 !== 0.3 in raw JS floats. Confirm
    // the string-based parse gives the exact integer for a value that
    // would misround if it were parsed via parseFloat(...) * 100.
    expect(parseAmountToCents("999999999999.99")).toBe(99_999_999_999_999);
  });
});
