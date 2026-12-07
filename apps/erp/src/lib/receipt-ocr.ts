/**
 * Receipt/bill OCR capture (Tier 3). Runs entirely offline, server-side,
 * via Tesseract.js — the English trained-data model ships as the npm
 * package `@tesseract.js-data/eng` (bundled in node_modules, not
 * downloaded from a CDN at request time), so this has no external API
 * key and no runtime network dependency. Accuracy is "good enough for a
 * draft, not commercial-grade" — a heuristic field parser runs over the
 * raw recognized text to guess a vendor name, a date, and a total
 * amount; the caller always treats these as a pre-filled DRAFT the user
 * reviews before saving, never as a direct write.
 */

import path from "node:path";
import { createWorker } from "tesseract.js";
import engData from "@tesseract.js-data/eng";

// Cache the decompressed trained-data file across requests in the
// server's own temp/writable directory so only the first OCR call in a
// given process pays the (small, local) decompression cost.
const CACHE_DIR = path.join(process.cwd(), ".tessdata-cache");

export type ExtractedReceiptFields = {
  rawText: string;
  vendorName: string | null;
  date: string | null; // YYYY-MM-DD
  totalCents: number | null;
};

const MONTHS_ID: Record<string, string> = {
  januari: "01", jan: "01",
  februari: "02", feb: "02",
  maret: "03", mar: "03",
  april: "04", apr: "04",
  mei: "05",
  juni: "06", jun: "06",
  juli: "07", jul: "07",
  agustus: "08", agu: "08", aug: "08",
  september: "09", sep: "09", sept: "09",
  oktober: "10", okt: "10", oct: "10",
  november: "11", nov: "11",
  desember: "12", des: "12", dec: "12",
};

function pad2(n: string | number): string {
  return String(n).padStart(2, "0");
}

function extractDate(text: string): string | null {
  // ISO first: 2026-08-14
  const iso = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return `${iso[1]}-${pad2(iso[2])}-${pad2(iso[3])}`;

  // Indonesian "14 Agustus 2026" / "14 Agu 2026"
  const idMonth = text.match(/\b(\d{1,2})\s+([A-Za-z]+)\.?\s+(20\d{2})\b/);
  if (idMonth) {
    const month = MONTHS_ID[idMonth[2].toLowerCase()];
    if (month) return `${idMonth[3]}-${month}-${pad2(idMonth[1])}`;
  }

  // Numeric DD/MM/YYYY or DD-MM-YYYY (Indonesian day-first convention)
  const dmy = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2}|\d{2})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = dmy[3];
    if (year.length === 2) year = `20${year}`;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }
  return null;
}

/** Parses an Indonesian-formatted number like "120.000" or "Rp 1.250.000" into a whole-Rupiah integer. Returns null if it doesn't look like a real amount. */
function parseRupiahToWhole(raw: string): number | null {
  const digitsOnly = raw.replace(/[^\d]/g, "");
  if (!digitsOnly) return null;
  const value = Number(digitsOnly);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

function extractTotalCents(text: string): number | null {
  const lines = text.split(/\r?\n/);
  const amountPattern = /(?:Rp\.?\s?)?(\d{1,3}(?:[.,]\d{3})+|\d{4,})/g;

  // Prefer a line that looks like a grand total.
  const totalLineRegex = /\b(grand\s*total|total\s*bayar|total|jumlah|amount\s*due)\b/i;
  for (const line of lines) {
    if (!totalLineRegex.test(line)) continue;
    const matches = [...line.matchAll(amountPattern)].map((m) => parseRupiahToWhole(m[1])).filter((n): n is number => n !== null);
    if (matches.length > 0) {
      const best = Math.max(...matches);
      return best * 100;
    }
  }

  // Fallback: the largest currency-looking number anywhere in the text.
  const allMatches = [...text.matchAll(amountPattern)].map((m) => parseRupiahToWhole(m[1])).filter((n): n is number => n !== null);
  if (allMatches.length === 0) return null;
  return Math.max(...allMatches) * 100;
}

function extractVendorName(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    const letters = (line.match(/[A-Za-z]/g) ?? []).length;
    if (letters < 3) continue; // skip pure numbers/symbols
    if (/^(tanggal|date|receipt|invoice|struk|no\.?|nomor)\b/i.test(line)) continue;
    return line.length > 80 ? line.slice(0, 80) : line;
  }
  return null;
}

export function extractReceiptFields(rawText: string): ExtractedReceiptFields {
  return {
    rawText,
    vendorName: extractVendorName(rawText),
    date: extractDate(rawText),
    totalCents: extractTotalCents(rawText),
  };
}

/**
 * Runs OCR on a base64 `data:image/...` URL and returns the raw text
 * plus heuristically-extracted fields. A fresh worker is spun up per
 * call — receipt scanning is a low-frequency, user-initiated action
 * (not a hot path), so the simplicity of not pooling workers across
 * requests is worth it.
 */
export async function runReceiptOcr(imageDataUrl: string): Promise<ExtractedReceiptFields> {
  const worker = await createWorker("eng", 1, {
    langPath: engData.langPath,
    gzip: engData.gzip,
    cachePath: CACHE_DIR,
  });
  try {
    const {
      data: { text },
    } = await worker.recognize(imageDataUrl);
    return extractReceiptFields(text);
  } finally {
    await worker.terminate();
  }
}
