/**
 * Coretax e-Faktur helpers (Phase 20) — pure functions for building the
 * generated payload and a mocked NSFP (Nomor Seri Faktur Pajak). Scope
 * per the Tier 1 decision: data model + filing UI only — nothing here
 * ever calls DJP or a certified ASP. "Filing" is a simulated status
 * transition (efaktur-actions.ts), and the NSFP block below is
 * synthesized locally, never requested from DJP's real numbering pool.
 */

export type EfakturPayloadInput = {
  fakturNumber: string | null;
  transactionCode: string;
  invoiceNumber: string;
  issueDate: string;
  sellerNpwp: string | null;
  sellerName: string;
  buyerNpwp: string | null;
  buyerNik: string | null;
  buyerName: string;
  buyerAddress: string | null;
  dppCents: number;
  ppnCents: number;
  ppnRateBps: number;
  lines: { description: string; quantity: number; unitPriceCents: number; amountCents: number }[];
};

/** Placeholder written into a generated payload when the seller has no NPWP on file. */
export const SELLER_NPWP_FALLBACK = "(not set — add your company NPWP in Tax Settings)";

/** Builds the Coretax-shaped JSON payload (invoice → e-Faktur field mapping per PMK 81/2024), as a plain object ready for JSON.stringify. */
export function buildEfakturPayload(input: EfakturPayloadInput) {
  return {
    _note: "MOCK payload — generated locally for demo/UI purposes only, never transmitted to DJP or an ASP.",
    fakturPajak: {
      nomorFaktur: input.fakturNumber,
      kodeTransaksi: input.transactionCode,
      referensiFaktur: input.invoiceNumber,
      tanggalFaktur: input.issueDate,
    },
    penjual: {
      npwp: input.sellerNpwp ?? SELLER_NPWP_FALLBACK,
      nama: input.sellerName,
    },
    pembeli: {
      npwp: input.buyerNpwp || null,
      nik: input.buyerNik || null,
      nama: input.buyerName,
      alamat: input.buyerAddress,
    },
    detailTransaksi: input.lines.map((l) => ({
      namaBarangJasa: l.description,
      hargaSatuan: l.unitPriceCents / 100,
      jumlahBarang: l.quantity,
      hargaJualPenggantian: l.amountCents / 100,
    })),
    ringkasan: {
      dpp: input.dppCents / 100,
      tarifPpn: `${(input.ppnRateBps / 100).toFixed(2)}%`,
      ppn: input.ppnCents / 100,
      ppnbm: 0,
    },
  };
}

/**
 * Synthesizes a Coretax-shaped NSFP (010.900-YY.NNNNNNNN) — the "900"
 * branch block and the whole numbering pool are fabricated locally
 * (never issued by DJP), so this can never collide with or be mistaken
 * for a real NSFP block.
 */
export function generateMockFakturNumber(transactionCode: string, sequence: number, year: number): string {
  const yy = String(year).slice(-2);
  return `${transactionCode}0.900-${yy}.${String(sequence).padStart(8, "0")}`;
}

export const TRANSACTION_CODE_LABELS: Record<string, string> = {
  "01": "01 — Domestic sale to a PKP buyer",
  "02": "02 — To a government treasury (Bendaharawan)",
  "03": "03 — To government, other than Bendaharawan",
  "04": "04 — Uses DPP Nilai Lain",
  "06": "06 — To a non-PKP end consumer",
  "07": "07 — Export / VAT facility (0%)",
  "08": "08 — VAT-exempt facility",
  "09": "09 — Leased-asset transfer",
};
