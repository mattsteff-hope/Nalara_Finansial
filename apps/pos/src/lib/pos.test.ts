import { describe, it, expect } from "vitest";
import {
  distributeDiscountByRevenueAccount,
  posOrderNumber,
  splitOrderLines,
  canAdvanceKitchenStatus,
  pointsEarnedForSale,
  redemptionValueCents,
  maxRedeemablePoints,
} from "./pos";

describe("distributeDiscountByRevenueAccount", () => {
  it("returns each account's raw subtotal when there's no discount", () => {
    const result = distributeDiscountByRevenueAccount(
      [
        { revenueAccountId: 1, amountCents: 10_000_00 },
        { revenueAccountId: 2, amountCents: 5_000_00 },
      ],
      0,
    );
    expect(result.get(1)).toBe(10_000_00);
    expect(result.get(2)).toBe(5_000_00);
  });

  it("splits a flat discount proportionally across revenue accounts and sums to subtotal minus discount", () => {
    const result = distributeDiscountByRevenueAccount(
      [
        { revenueAccountId: 1, amountCents: 75_000_00 },
        { revenueAccountId: 2, amountCents: 25_000_00 },
      ],
      10_000_00,
    );
    const total = [...result.values()].reduce((a, b) => a + b, 0);
    expect(total).toBe(90_000_00);
    // 75% of the discount lands on account 1, 25% on account 2.
    expect(result.get(1)).toBe(75_000_00 - 7_500_00);
    expect(result.get(2)).toBe(25_000_00 - 2_500_00);
  });

  it("groups multiple lines against the same revenue account before splitting", () => {
    const result = distributeDiscountByRevenueAccount(
      [
        { revenueAccountId: 1, amountCents: 10_000_00 },
        { revenueAccountId: 1, amountCents: 10_000_00 },
      ],
      2_000_00,
    );
    expect(result.get(1)).toBe(18_000_00);
    expect(result.size).toBe(1);
  });

  it("absorbs any rounding remainder in the largest group so the total is always exact", () => {
    const result = distributeDiscountByRevenueAccount(
      [
        { revenueAccountId: 1, amountCents: 333 },
        { revenueAccountId: 2, amountCents: 333 },
        { revenueAccountId: 3, amountCents: 334 },
      ],
      100,
    );
    const total = [...result.values()].reduce((a, b) => a + b, 0);
    expect(total).toBe(333 + 333 + 334 - 100);
  });

  it("a full discount (100% of subtotal) zeroes every group", () => {
    const result = distributeDiscountByRevenueAccount(
      [
        { revenueAccountId: 1, amountCents: 10_000 },
        { revenueAccountId: 2, amountCents: 5_000 },
      ],
      15_000,
    );
    expect(result.get(1)).toBe(0);
    expect(result.get(2)).toBe(0);
  });

  it("throws for a negative discount", () => {
    expect(() => distributeDiscountByRevenueAccount([{ revenueAccountId: 1, amountCents: 1_000 }], -1)).toThrow();
  });

  it("throws when the discount exceeds the subtotal", () => {
    expect(() => distributeDiscountByRevenueAccount([{ revenueAccountId: 1, amountCents: 1_000 }], 1_001)).toThrow();
  });

  it("handles an empty cart with a zero discount without throwing", () => {
    const result = distributeDiscountByRevenueAccount([], 0);
    expect(result.size).toBe(0);
  });
});

describe("posOrderNumber", () => {
  it("zero-pads to 6 digits with a POS- prefix", () => {
    expect(posOrderNumber(1)).toBe("POS-000001");
    expect(posOrderNumber(42)).toBe("POS-000042");
  });

  it("doesn't truncate an id wider than 6 digits", () => {
    expect(posOrderNumber(1_234_567)).toBe("POS-1234567");
  });
});

describe("splitOrderLines", () => {
  const lines = [{ id: 1 }, { id: 2 }, { id: 3 }];

  it("partitions moved lines from remaining lines", () => {
    const { remaining, moved } = splitOrderLines(lines, [2]);
    expect(moved.map((l) => l.id)).toEqual([2]);
    expect(remaining.map((l) => l.id)).toEqual([1, 3]);
  });

  it("supports moving more than one line at once", () => {
    const { remaining, moved } = splitOrderLines(lines, [1, 3]);
    expect(moved.map((l) => l.id)).toEqual([1, 3]);
    expect(remaining.map((l) => l.id)).toEqual([2]);
  });

  it("throws when nothing is selected", () => {
    expect(() => splitOrderLines(lines, [])).toThrow();
  });

  it("throws when a selected id isn't on the order", () => {
    expect(() => splitOrderLines(lines, [99])).toThrow();
  });

  it("throws when every line is selected, a full move isn't a split", () => {
    expect(() => splitOrderLines(lines, [1, 2, 3])).toThrow();
  });
});

describe("canAdvanceKitchenStatus", () => {
  it("allows each forward step", () => {
    expect(canAdvanceKitchenStatus("New", "Sent")).toBe(true);
    expect(canAdvanceKitchenStatus("Sent", "Preparing")).toBe(true);
    expect(canAdvanceKitchenStatus("Preparing", "Ready")).toBe(true);
    expect(canAdvanceKitchenStatus("Ready", "Served")).toBe(true);
  });

  it("rejects skipping a step", () => {
    expect(canAdvanceKitchenStatus("New", "Preparing")).toBe(false);
    expect(canAdvanceKitchenStatus("Sent", "Served")).toBe(false);
  });

  it("rejects going backward", () => {
    expect(canAdvanceKitchenStatus("Preparing", "Sent")).toBe(false);
    expect(canAdvanceKitchenStatus("Served", "Ready")).toBe(false);
  });

  it("rejects a no-op", () => {
    expect(canAdvanceKitchenStatus("Sent", "Sent")).toBe(false);
  });
});

describe("pointsEarnedForSale", () => {
  it("floors to whole points at the configured earn rate", () => {
    expect(pointsEarnedForSale(105_000_00, 10_000_00)).toBe(10);
  });

  it("earns nothing below one full point's worth of spend", () => {
    expect(pointsEarnedForSale(9_999_00, 10_000_00)).toBe(0);
  });

  it("earns nothing when the company hasn't configured a rate", () => {
    expect(pointsEarnedForSale(100_000_00, 0)).toBe(0);
  });

  it("earns nothing on a zero or negative net sale", () => {
    expect(pointsEarnedForSale(0, 10_000_00)).toBe(0);
    expect(pointsEarnedForSale(-500, 10_000_00)).toBe(0);
  });
});

describe("redemptionValueCents", () => {
  it("multiplies points by the configured redeem value", () => {
    expect(redemptionValueCents(20, 10_000)).toBe(200_000);
  });

  it("is worth nothing when redemption hasn't been configured", () => {
    expect(redemptionValueCents(20, 0)).toBe(0);
  });

  it("is worth nothing for zero or negative points", () => {
    expect(redemptionValueCents(0, 10_000)).toBe(0);
    expect(redemptionValueCents(-5, 10_000)).toBe(0);
  });
});

describe("maxRedeemablePoints", () => {
  it("caps at the customer's balance when the order is large enough to absorb it", () => {
    const result = maxRedeemablePoints({ pointsBalance: 50, redeemValueCents: 10_000, subtotalCents: 10_000_00 });
    expect(result).toBe(50);
  });

  it("caps at what would zero out the subtotal, even with a bigger balance", () => {
    const result = maxRedeemablePoints({ pointsBalance: 500, redeemValueCents: 10_000, subtotalCents: 30_000 });
    expect(result).toBe(3);
  });

  it("is zero when redemption hasn't been configured", () => {
    expect(maxRedeemablePoints({ pointsBalance: 50, redeemValueCents: 0, subtotalCents: 10_000_00 })).toBe(0);
  });

  it("is zero when the customer has no points", () => {
    expect(maxRedeemablePoints({ pointsBalance: 0, redeemValueCents: 10_000, subtotalCents: 10_000_00 })).toBe(0);
  });
});
