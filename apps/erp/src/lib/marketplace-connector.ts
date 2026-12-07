/**
 * Provider-agnostic marketplace-sync layer (Tier 2) — Shopee, Tokopedia,
 * TikTok Shop. Same seam pattern as bank-feed-provider.ts and
 * payment-provider.ts: a real connector (Shopee Open Platform,
 * Tokopedia Seller API, TikTok Shop Partner API) drops in later without
 * touching any calling code. Only MockMarketplaceConnector is
 * implemented — a working sandbox that generates realistic simulated
 * settlements (gross sale, platform commission, net payout) so the
 * pull → review → post flow demos end-to-end without live marketplace
 * credentials.
 */

export type MarketplaceName = "shopee" | "tokopedia" | "tiktok_shop";
export type MarketplaceProviderName = "mock";

export const MARKETPLACE_LABELS: Record<MarketplaceName, string> = {
  shopee: "Shopee",
  tokopedia: "Tokopedia",
  tiktok_shop: "TikTok Shop",
};

// Typical blended platform-commission ranges, used only to make the
// mock data look plausible — not a claim about any marketplace's actual
// current fee schedule.
const COMMISSION_RATE_RANGE: Record<MarketplaceName, [number, number]> = {
  shopee: [0.05, 0.08],
  tokopedia: [0.04, 0.07],
  tiktok_shop: [0.05, 0.1],
};

export type FetchSettlementsParams = {
  marketplace: MarketplaceName;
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

export interface MarketplaceConnector {
  readonly name: MarketplaceProviderName;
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
export class MockMarketplaceConnector implements MarketplaceConnector {
  readonly name: MarketplaceProviderName = "mock";

  async fetchSettlements({ marketplace }: FetchSettlementsParams): Promise<FetchedSettlement[]> {
    const count = randomInt(2, 4);
    const [minRate, maxRate] = COMMISSION_RATE_RANGE[marketplace];
    const out: FetchedSettlement[] = [];
    for (let i = 0; i < count; i++) {
      const grossSalesCents = randomInt(120_000, 4_200_000) * 100;
      const commissionRate = randomFloat(minRate, maxRate);
      const commissionFeeCents = Math.round(grossSalesCents * commissionRate);
      const otherFeeCents = randomInt(1_000, 6_000) * 100; // payment processing / service fee
      const netPayoutCents = grossSalesCents - commissionFeeCents - otherFeeCents;
      out.push({
        providerSettlementId: `mock_${marketplace}_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}`,
        settlementDate: daysAgoIso(randomInt(0, 6)),
        orderReference: `${marketplace.slice(0, 2).toUpperCase()}-${randomInt(100000, 999999)}`,
        grossSalesCents,
        commissionFeeCents,
        otherFeeCents,
        netPayoutCents,
      });
    }
    return out;
  }
}

export function getMarketplaceConnector(name: MarketplaceProviderName): MarketplaceConnector {
  if (name === "mock") return new MockMarketplaceConnector();
  throw new Error(`${name} isn't connected yet — only the "mock" sandbox connector is available in this build.`);
}
