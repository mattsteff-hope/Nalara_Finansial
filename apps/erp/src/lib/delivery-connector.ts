/**
 * Provider-agnostic delivery-platform-sync layer (Phase 28) — GoFood,
 * GrabFood. Same seam pattern as marketplace-connector.ts and
 * bank-feed-provider.ts: a real connector (GoFood Merchant API, GrabFood
 * Merchant Partner API) drops in later without touching any calling
 * code. Only MockDeliveryConnector is implemented — a working sandbox
 * that generates realistic simulated settlements (gross sale, platform
 * commission, net payout) so the pull → review → post flow demos
 * end-to-end without live delivery-platform credentials. Deliberately
 * mirrors marketplace-connector.ts's shape (same pattern, new provider)
 * rather than inventing a different one — a delivery-platform payout is
 * settled by the platform after the fact exactly like a marketplace
 * payout is, so it gets the same stage-then-post treatment. This is
 * settlement reconciliation, not live order intake into pos_orders —
 * see delivery-actions.ts's header comment for that scope boundary.
 */

export type DeliveryPlatformName = "gofood" | "grabfood";
export type DeliveryProviderName = "mock";

export const DELIVERY_PLATFORM_LABELS: Record<DeliveryPlatformName, string> = {
  gofood: "GoFood",
  grabfood: "GrabFood",
};

// Typical blended platform-commission ranges for Indonesian food-delivery
// platforms, used only to make the mock data look plausible — not a
// claim about either platform's actual current fee schedule.
const COMMISSION_RATE_RANGE: Record<DeliveryPlatformName, [number, number]> = {
  gofood: [0.15, 0.2],
  grabfood: [0.18, 0.23],
};

export type FetchSettlementsParams = {
  platform: DeliveryPlatformName;
  storeName: string | null;
};

export type FetchedSettlement = {
  providerSettlementId: string;
  settlementDate: string; // YYYY-MM-DD
  orderReference: string;
  grossSalesCents: number;
  commissionFeeCents: number;
  otherFeeCents: number;
  netPayoutCents: number;
};

export interface DeliveryConnector {
  readonly name: DeliveryProviderName;
  fetchSettlements(params: FetchSettlementsParams): Promise<FetchedSettlement[]>;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

function daysAgoIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

/** Sandbox implementation — see file header. */
export class MockDeliveryConnector implements DeliveryConnector {
  readonly name: DeliveryProviderName = "mock";

  async fetchSettlements({ platform }: FetchSettlementsParams): Promise<FetchedSettlement[]> {
    const count = randomInt(2, 4);
    const [minRate, maxRate] = COMMISSION_RATE_RANGE[platform];
    const out: FetchedSettlement[] = [];
    for (let i = 0; i < count; i++) {
      const grossSalesCents = randomInt(30_000, 350_000) * 100; // a single food order, not a batch of many
      const commissionRate = randomFloat(minRate, maxRate);
      const commissionFeeCents = Math.round(grossSalesCents * commissionRate);
      const otherFeeCents = randomInt(500, 2_000) * 100; // payment processing / service fee
      const netPayoutCents = grossSalesCents - commissionFeeCents - otherFeeCents;
      out.push({
        providerSettlementId: `mock_${platform}_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}`,
        settlementDate: daysAgoIso(randomInt(0, 6)),
        orderReference: `${platform === "gofood" ? "GF" : "GB"}-${randomInt(100000, 999999)}`,
        grossSalesCents,
        commissionFeeCents,
        otherFeeCents,
        netPayoutCents,
      });
    }
    return out;
  }
}

export function getDeliveryConnector(name: DeliveryProviderName): DeliveryConnector {
  if (name === "mock") return new MockDeliveryConnector();
  throw new Error(`${name} isn't connected yet — only the "mock" sandbox connector is available in this build.`);
}
