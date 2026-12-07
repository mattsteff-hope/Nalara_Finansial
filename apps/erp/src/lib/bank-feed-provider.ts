/**
 * Provider-agnostic bank-feed layer (Tier 2). This interface is the seam
 * a real aggregator (Brick, Moota, or a direct bank API) drops into
 * later without touching any calling code — same shape as the Tier 1
 * payment-provider seam (src/lib/payment-provider.ts) and per the
 * matching Tier 2 scoping decision ("provider-agnostic layer + mock
 * feed"). Only MockBankFeedProvider is implemented: a working sandbox
 * that generates realistic simulated transactions so the pull → propose
 * → match → clear flow demos end-to-end without a live bank connection.
 */

export type BankFeedProviderName = "mock" | "brick" | "moota";

export type FetchTransactionsParams = {
  bankName: string;
  accountNumberMasked: string | null;
};

export type FetchedBankTransaction = {
  providerTransactionId: string;
  transactionDate: string; // YYYY-MM-DD
  description: string;
  amountCents: number; // signed: positive = money in, negative = money out
};

export interface BankFeedProvider {
  readonly name: BankFeedProviderName;
  fetchTransactions(params: FetchTransactionsParams): Promise<FetchedBankTransaction[]>;
}

const MOCK_CREDIT_DESCRIPTIONS = [
  "Transfer masuk - Pelanggan",
  "Setoran QRIS harian",
  "Transfer masuk - Pelunasan invoice",
  "Terima transfer - Mitra usaha",
];

const MOCK_DEBIT_DESCRIPTIONS = [
  "Biaya administrasi bulanan",
  "Transfer keluar - Pembayaran supplier",
  "Pembayaran BPJS Ketenagakerjaan",
  "Transfer keluar - Sewa tempat usaha",
  "Biaya transfer antar bank",
];

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function daysAgoIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

/**
 * Sandbox implementation. Each pull generates a handful of NEW simulated
 * transactions dated within the last week — repeated pulls accumulate
 * more rows, standing in for a live feed that has moved forward since
 * the last sync, rather than replaying the same fixed dataset.
 */
export class MockBankFeedProvider implements BankFeedProvider {
  readonly name: BankFeedProviderName = "mock";

  async fetchTransactions({ bankName }: FetchTransactionsParams): Promise<FetchedBankTransaction[]> {
    const count = randomInt(2, 5);
    const out: FetchedBankTransaction[] = [];
    for (let i = 0; i < count; i++) {
      const isCredit = Math.random() > 0.45;
      const description = isCredit
        ? MOCK_CREDIT_DESCRIPTIONS[randomInt(0, MOCK_CREDIT_DESCRIPTIONS.length - 1)]
        : MOCK_DEBIT_DESCRIPTIONS[randomInt(0, MOCK_DEBIT_DESCRIPTIONS.length - 1)];
      const amountCents = (isCredit ? 1 : -1) * randomInt(150_000, 8_500_000) * 100;
      out.push({
        providerTransactionId: `mockbank_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}`,
        transactionDate: daysAgoIso(randomInt(0, 6)),
        description: `${description} (${bankName || "Bank"})`,
        amountCents,
      });
    }
    return out;
  }
}

export function getBankFeedProvider(name: BankFeedProviderName): BankFeedProvider {
  switch (name) {
    case "mock":
      return new MockBankFeedProvider();
    case "brick":
    case "moota":
      throw new Error(`${name} isn't connected yet — only the "mock" sandbox feed is available in this build.`);
  }
}
