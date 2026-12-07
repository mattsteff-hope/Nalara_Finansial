/**
 * PPh 21 (Employee Income Tax Withholding) — monthly TER method, per PMK
 * 168/2023 (Tarif Efektif Rata-rata). This replaces the old progressive
 * bracket + PTKP-deduction calculation for MONTHLY withholding: instead
 * you look up gross monthly income directly against one of three
 * effective-rate tables (A/B/C), selected by PTKP status.
 *
 * Scope note: this implements the monthly TER withholding only, which is
 * what every pay run in the year actually uses. It deliberately does NOT
 * implement the December annual reconciliation (recomputing the full
 * year under the regular progressive Art. 17 rates and true-ing up
 * against TER withheld Jan–Nov) — that is a once-a-year, employer-wide
 * calculation well beyond a single pay run and out of scope for this
 * pass. The bracket tables below are transcribed from the published PMK
 * 168/2023 attachments to the best of this implementation's knowledge —
 * verify against the current official tables before relying on this for
 * real payroll filings.
 */

export type PtkpStatus = "TK0" | "TK1" | "TK2" | "TK3" | "K0" | "K1" | "K2" | "K3";

export const PTKP_STATUS_LABELS: Record<PtkpStatus, string> = {
  TK0: "TK/0 — Single, no dependents",
  TK1: "TK/1 — Single, 1 dependent",
  TK2: "TK/2 — Single, 2 dependents",
  TK3: "TK/3 — Single, 3 dependents",
  K0: "K/0 — Married, no dependents",
  K1: "K/1 — Married, 1 dependent",
  K2: "K/2 — Married, 2 dependents",
  K3: "K/3 — Married, 3 dependents",
};

type TerCategory = "A" | "B" | "C";

// PMK 168/2023 Lampiran II — which TER category each PTKP status falls
// under.
const PTKP_TO_TER_CATEGORY: Record<PtkpStatus, TerCategory> = {
  TK0: "A",
  TK1: "A",
  K0: "A",
  TK2: "B",
  TK3: "B",
  K1: "B",
  K2: "B",
  K3: "C",
};

// Each bracket is [floorCents (inclusive), rate]. The floor is compared
// against MONTHLY GROSS income in cents; the matching bracket's rate
// applies to the FULL gross amount (not marginal/progressive — that's
// the whole point of an "effective rate").
type Bracket = { floorCents: number; ratePermille: number }; // ratePermille = rate * 1000 for integer precision (e.g. 1.5% = 15)

function rp(idr: number): number {
  return idr * 100; // whole-rupiah threshold to cents
}

const TER_A: Bracket[] = [
  { floorCents: rp(0), ratePermille: 0 },
  { floorCents: rp(5_400_000), ratePermille: 2.5 },
  { floorCents: rp(5_650_000), ratePermille: 5 },
  { floorCents: rp(5_950_000), ratePermille: 7.5 },
  { floorCents: rp(6_300_000), ratePermille: 10 },
  { floorCents: rp(6_750_000), ratePermille: 12.5 },
  { floorCents: rp(7_500_000), ratePermille: 15 },
  { floorCents: rp(8_550_000), ratePermille: 17.5 },
  { floorCents: rp(9_650_000), ratePermille: 20 },
  { floorCents: rp(10_050_000), ratePermille: 22.5 },
  { floorCents: rp(10_350_000), ratePermille: 25 },
  { floorCents: rp(10_700_000), ratePermille: 30 },
  { floorCents: rp(11_050_000), ratePermille: 35 },
  { floorCents: rp(11_600_000), ratePermille: 40 },
  { floorCents: rp(12_500_000), ratePermille: 50 },
  { floorCents: rp(13_750_000), ratePermille: 60 },
  { floorCents: rp(15_100_000), ratePermille: 70 },
  { floorCents: rp(16_950_000), ratePermille: 80 },
  { floorCents: rp(19_750_000), ratePermille: 90 },
  { floorCents: rp(24_150_000), ratePermille: 100 },
  { floorCents: rp(26_450_000), ratePermille: 110 },
  { floorCents: rp(28_000_000), ratePermille: 120 },
  { floorCents: rp(30_050_000), ratePermille: 130 },
  { floorCents: rp(32_400_000), ratePermille: 140 },
  { floorCents: rp(35_400_000), ratePermille: 150 },
  { floorCents: rp(39_100_000), ratePermille: 160 },
  { floorCents: rp(43_850_000), ratePermille: 170 },
  { floorCents: rp(47_800_000), ratePermille: 180 },
  { floorCents: rp(51_400_000), ratePermille: 190 },
  { floorCents: rp(56_300_000), ratePermille: 200 },
  { floorCents: rp(62_200_000), ratePermille: 210 },
  { floorCents: rp(68_600_000), ratePermille: 220 },
  { floorCents: rp(77_500_000), ratePermille: 230 },
  { floorCents: rp(89_000_000), ratePermille: 240 },
  { floorCents: rp(103_000_000), ratePermille: 250 },
  { floorCents: rp(125_000_000), ratePermille: 260 },
  { floorCents: rp(157_000_000), ratePermille: 270 },
  { floorCents: rp(206_000_000), ratePermille: 280 },
  { floorCents: rp(337_000_000), ratePermille: 290 },
  { floorCents: rp(454_000_000), ratePermille: 300 },
  { floorCents: rp(550_000_000), ratePermille: 310 },
  { floorCents: rp(695_000_000), ratePermille: 320 },
  { floorCents: rp(910_000_000), ratePermille: 330 },
  { floorCents: rp(1_400_000_000), ratePermille: 340 },
];

const TER_B: Bracket[] = [
  { floorCents: rp(0), ratePermille: 0 },
  { floorCents: rp(6_200_000), ratePermille: 2.5 },
  { floorCents: rp(6_500_000), ratePermille: 5 },
  { floorCents: rp(6_850_000), ratePermille: 7.5 },
  { floorCents: rp(7_300_000), ratePermille: 10 },
  { floorCents: rp(9_200_000), ratePermille: 12.5 },
  { floorCents: rp(10_750_000), ratePermille: 15 },
  { floorCents: rp(11_250_000), ratePermille: 17.5 },
  { floorCents: rp(11_600_000), ratePermille: 20 },
  { floorCents: rp(12_600_000), ratePermille: 22.5 },
  { floorCents: rp(13_600_000), ratePermille: 25 },
  { floorCents: rp(14_950_000), ratePermille: 30 },
  { floorCents: rp(16_400_000), ratePermille: 35 },
  { floorCents: rp(18_450_000), ratePermille: 40 },
  { floorCents: rp(21_850_000), ratePermille: 50 },
  { floorCents: rp(26_000_000), ratePermille: 60 },
  { floorCents: rp(27_700_000), ratePermille: 70 },
  { floorCents: rp(29_350_000), ratePermille: 80 },
  { floorCents: rp(31_450_000), ratePermille: 90 },
  { floorCents: rp(33_950_000), ratePermille: 100 },
  { floorCents: rp(37_100_000), ratePermille: 110 },
  { floorCents: rp(41_100_000), ratePermille: 120 },
  { floorCents: rp(45_800_000), ratePermille: 130 },
  { floorCents: rp(49_500_000), ratePermille: 140 },
  { floorCents: rp(53_800_000), ratePermille: 150 },
  { floorCents: rp(58_500_000), ratePermille: 160 },
  { floorCents: rp(64_000_000), ratePermille: 170 },
  { floorCents: rp(71_000_000), ratePermille: 180 },
  { floorCents: rp(80_000_000), ratePermille: 190 },
  { floorCents: rp(93_000_000), ratePermille: 200 },
  { floorCents: rp(109_000_000), ratePermille: 210 },
  { floorCents: rp(129_000_000), ratePermille: 220 },
  { floorCents: rp(163_000_000), ratePermille: 230 },
  { floorCents: rp(211_000_000), ratePermille: 240 },
  { floorCents: rp(374_000_000), ratePermille: 250 },
  { floorCents: rp(459_000_000), ratePermille: 260 },
  { floorCents: rp(555_000_000), ratePermille: 270 },
  { floorCents: rp(704_000_000), ratePermille: 280 },
  { floorCents: rp(957_000_000), ratePermille: 290 },
  { floorCents: rp(1_405_000_000), ratePermille: 300 },
  { floorCents: rp(1_419_000_000), ratePermille: 310 },
  { floorCents: rp(1_803_000_000), ratePermille: 320 },
  { floorCents: rp(2_359_000_000), ratePermille: 330 },
  { floorCents: rp(3_651_000_000), ratePermille: 340 },
];

const TER_C: Bracket[] = [
  { floorCents: rp(0), ratePermille: 0 },
  { floorCents: rp(6_600_000), ratePermille: 2.5 },
  { floorCents: rp(6_950_000), ratePermille: 5 },
  { floorCents: rp(7_350_000), ratePermille: 7.5 },
  { floorCents: rp(7_800_000), ratePermille: 10 },
  { floorCents: rp(8_850_000), ratePermille: 12.5 },
  { floorCents: rp(9_800_000), ratePermille: 15 },
  { floorCents: rp(10_950_000), ratePermille: 17.5 },
  { floorCents: rp(11_200_000), ratePermille: 20 },
  { floorCents: rp(12_050_000), ratePermille: 22.5 },
  { floorCents: rp(12_950_000), ratePermille: 25 },
  { floorCents: rp(14_150_000), ratePermille: 30 },
  { floorCents: rp(15_550_000), ratePermille: 35 },
  { floorCents: rp(17_050_000), ratePermille: 40 },
  { floorCents: rp(19_500_000), ratePermille: 50 },
  { floorCents: rp(22_700_000), ratePermille: 60 },
  { floorCents: rp(26_600_000), ratePermille: 70 },
  { floorCents: rp(28_100_000), ratePermille: 80 },
  { floorCents: rp(30_100_000), ratePermille: 90 },
  { floorCents: rp(32_600_000), ratePermille: 100 },
  { floorCents: rp(35_400_000), ratePermille: 110 },
  { floorCents: rp(39_100_000), ratePermille: 120 },
  { floorCents: rp(43_850_000), ratePermille: 130 },
  { floorCents: rp(47_800_000), ratePermille: 140 },
  { floorCents: rp(51_400_000), ratePermille: 150 },
  { floorCents: rp(56_300_000), ratePermille: 160 },
  { floorCents: rp(62_200_000), ratePermille: 170 },
  { floorCents: rp(68_600_000), ratePermille: 180 },
  { floorCents: rp(77_500_000), ratePermille: 190 },
  { floorCents: rp(89_000_000), ratePermille: 200 },
  { floorCents: rp(103_000_000), ratePermille: 210 },
  { floorCents: rp(125_000_000), ratePermille: 220 },
  { floorCents: rp(157_000_000), ratePermille: 230 },
  { floorCents: rp(206_000_000), ratePermille: 240 },
  { floorCents: rp(337_000_000), ratePermille: 250 },
  { floorCents: rp(454_000_000), ratePermille: 260 },
  { floorCents: rp(550_000_000), ratePermille: 270 },
  { floorCents: rp(695_000_000), ratePermille: 280 },
  { floorCents: rp(910_000_000), ratePermille: 290 },
  { floorCents: rp(1_400_000_000), ratePermille: 300 },
];

const TER_TABLES: Record<TerCategory, Bracket[]> = { A: TER_A, B: TER_B, C: TER_C };

/**
 * Looks up the effective withholding rate for a given PTKP status and
 * monthly gross income, and returns the computed PPh 21 amount (in
 * cents, rounded to the nearest rupiah).
 *
 * `hasNpwp = false` applies the 20% surcharge PMK 168/2023 mandates for
 * employees without a registered NPWP (the effective rate is multiplied
 * by 1.2).
 */
export function calculatePph21MonthlyCents(grossCents: number, ptkpStatus: PtkpStatus, hasNpwp: boolean): number {
  if (grossCents <= 0) return 0;
  const table = TER_TABLES[PTKP_TO_TER_CATEGORY[ptkpStatus]];
  let bracket = table[0];
  for (const b of table) {
    if (grossCents >= b.floorCents) bracket = b;
    else break;
  }
  const effectiveRatePermille = hasNpwp ? bracket.ratePermille : bracket.ratePermille * 1.2;
  return Math.round((grossCents * effectiveRatePermille) / 1000);
}

export function terCategoryForPtkp(ptkpStatus: PtkpStatus): TerCategory {
  return PTKP_TO_TER_CATEGORY[ptkpStatus];
}
