/**
 * Server-side PDF generation for invoices, bills, and expense claims
 * (task #128, "The Table Stakes" build list). Built on pdf-lib rather
 * than a headless-browser HTML->PDF pipeline (Playwright's page.pdf(),
 * the approach used for this session's own Playwright verification
 * scripts): pdf-lib is pure JS with zero native dependencies and no
 * network fetch of its own (its standard fonts — Helvetica/Helvetica-
 * Bold below — are baked into the library, unlike next/font/google's
 * build-time Google Fonts fetch, see layout.tsx). That matters here
 * because this app's own deploy target is Cloudflare Workers
 * (wrangler.jsonc / opennextjs-cloudflare) — a headless-Chromium
 * approach would work in local/Node verification but never run on the
 * actual deployed Worker, which can't spawn a browser process. pdf-lib
 * runs anywhere JS runs, verification sandbox and Workers alike.
 *
 * All money in/out is integer cents (architecture rule #1) — see
 * src/lib/money.ts.
 */
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb, type RGB } from "pdf-lib";
import { terbilangRupiah } from "./terbilang";
import { isBeaMeteraiRequired, BEA_METERAI_DUTY_CENTS } from "./bea-meterai";

export type DocumentPdfLine = {
  description: string;
  /** null for expense claim lines, which have no quantity/unit price. */
  quantity: number | null;
  unitPriceCents: number | null;
  amountCents: number;
};

export type DocumentPdfInput = {
  kind: "invoice" | "bill" | "expense_claim";
  /** e.g. "INVOICE", "BILL", "EXPENSE CLAIM" */
  docLabel: string;
  docNumber: string;
  issueDate: string; // ISO yyyy-mm-dd
  dueDate: string | null;
  company: {
    name: string;
    address: string | null;
    phone: string | null;
    contactEmail: string | null;
    logoDataUrl: string | null;
    npwp: string | null;
  };
  party: {
    /** e.g. "Bill to", "Vendor", "Employee" */
    role: string;
    name: string;
    npwp?: string | null;
  };
  lines: DocumentPdfLine[];
  subtotalCents: number;
  ppnCents: number;
  /** Bills only — PPh 23 withheld from the vendor, shown as a deduction. */
  pph23Cents?: number;
  /** Bills only — subtotal + PPN - PPh23, the actual amount payable. */
  netPayableCents?: number;
  totalCents: number;
  currency: string;
  foreignTotalCents: number | null;
  memo: string | null;
  /** Task #132 — whether a Bea Meterai stamp has already been affixed/acknowledged; ignored when the total is below the threshold. */
  stampDutyStamped?: boolean;
};

// Exported (not just local consts) so src/lib/sak-emkm-pdf.ts (task #131)
// reuses the exact same page geometry/palette/helpers/PdfWriter instead
// of a second copy that could drift — see that file's header comment.
export const PAGE_WIDTH = 595.28; // A4
export const PAGE_HEIGHT = 841.89;
export const MARGIN = 48;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

export const INK: RGB = rgb(0.06, 0.06, 0.07); // Nalara Ink
export const INDIGO: RGB = rgb(0.11, 0.17, 0.29); // Nalara Indigo
export const MUTED: RGB = rgb(0.42, 0.42, 0.46);
export const RULE: RGB = rgb(0.85, 0.83, 0.79);

export function formatCentsPlain(cents: number, currency: string): string {
  // A locale-independent formatter for use inside the PDF — pdf-lib's
  // standard fonts (WinAnsi encoding) don't reliably cover the
  // currency-symbol glyphs Intl.NumberFormat can emit for some
  // currencies, so amounts are rendered as "IDR 1.234.567" plainly.
  const whole = Math.round(cents / 100);
  const grouped = Math.abs(whole)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${whole < 0 ? "-" : ""}${currency} ${grouped}`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Greedy word-wrap for a single font/size against a max width in points. */
export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = words[0];
  for (const word of words.slice(1)) {
    const candidate = `${current} ${word}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  lines.push(current);
  return lines;
}

/** Detects mime + decodes the base64 payload of a `data:` URL (as stored in companies.logoDataUrl). */
export function decodeDataUrl(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const match = /^data:([^;]+);base64,([\s\S]*)$/.exec(dataUrl);
  if (!match) return null;
  const [, mime, base64] = match;
  return { mime, bytes: Uint8Array.from(Buffer.from(base64, "base64")) };
}

export class PdfWriter {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  regular: PDFFont;
  bold: PDFFont;

  private constructor(doc: PDFDocument, page: PDFPage, regular: PDFFont, bold: PDFFont) {
    this.doc = doc;
    this.page = page;
    this.regular = regular;
    this.bold = bold;
    this.y = PAGE_HEIGHT - MARGIN;
  }

  static async create(doc: PDFDocument): Promise<PdfWriter> {
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    return new PdfWriter(doc, page, regular, bold);
  }

  /** Starts a new page if fewer than `needed` points remain above the bottom margin. */
  ensureSpace(needed: number) {
    if (this.y - needed < MARGIN) {
      this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      this.y = PAGE_HEIGHT - MARGIN;
    }
  }

  text(str: string, x: number, size: number, opts: { bold?: boolean; color?: RGB } = {}) {
    this.page.drawText(str, {
      x,
      y: this.y,
      size,
      font: opts.bold ? this.bold : this.regular,
      color: opts.color ?? INK,
    });
  }

  /** Right-aligned text at the given right edge x. */
  textRight(str: string, rightX: number, size: number, opts: { bold?: boolean; color?: RGB } = {}) {
    const font = opts.bold ? this.bold : this.regular;
    const w = font.widthOfTextAtSize(str, size);
    this.text(str, rightX - w, size, opts);
  }

  line(x1: number, x2: number, color: RGB = RULE, thickness = 1) {
    this.page.drawLine({ start: { x: x1, y: this.y }, end: { x: x2, y: this.y }, thickness, color });
  }

  down(amount: number) {
    this.y -= amount;
  }
}

/** Renders one invoice/bill/expense-claim as a PDF and returns the raw bytes. */
export async function buildDocumentPdf(input: DocumentPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${input.docLabel} ${input.docNumber}`);
  doc.setProducer("Nalara Finansial");
  const w = await PdfWriter.create(doc);

  // ---------- Header: logo + company block (left), doc title (right) ----------
  const headerTop = w.y;
  let logoBottom = headerTop;
  if (input.company.logoDataUrl) {
    const decoded = decodeDataUrl(input.company.logoDataUrl);
    if (decoded) {
      try {
        const img = decoded.mime.includes("png") ? await doc.embedPng(decoded.bytes) : await doc.embedJpg(decoded.bytes);
        const maxW = 100;
        const maxH = 48;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        w.page.drawImage(img, { x: MARGIN, y: headerTop - drawH, width: drawW, height: drawH });
        logoBottom = headerTop - drawH - 8;
      } catch {
        // Corrupt/unsupported image data — fall back to text-only header
        // rather than failing the whole PDF.
        logoBottom = headerTop;
      }
    }
  }

  w.text(input.company.name, MARGIN, 15, { bold: true, color: INDIGO });
  w.down(18);
  const companyDetailLines = [input.company.address, [input.company.phone, input.company.contactEmail].filter(Boolean).join(" · ")].filter(
    (s): s is string => !!s && s.length > 0,
  );
  for (const line of companyDetailLines) {
    for (const wrapped of wrapText(line, w.regular, 9, 260)) {
      w.text(wrapped, MARGIN, 9, { color: MUTED });
      w.down(12);
    }
  }
  if (input.company.npwp) {
    w.text(`NPWP: ${input.company.npwp}`, MARGIN, 9, { color: MUTED });
    w.down(12);
  }
  const leftBottom = Math.min(w.y, logoBottom);

  // Right-aligned doc title block, drawn independently of the left cursor.
  const rightX = PAGE_WIDTH - MARGIN;
  let ry = headerTop;
  w.y = ry;
  w.textRight(input.docLabel, rightX, 18, { bold: true, color: INDIGO });
  ry -= 22;
  w.y = ry;
  w.textRight(`No. ${input.docNumber}`, rightX, 11, { bold: true });
  ry -= 16;
  w.y = ry;
  w.textRight(`Issued: ${formatDate(input.issueDate)}`, rightX, 9, { color: MUTED });
  ry -= 13;
  if (input.dueDate) {
    w.y = ry;
    w.textRight(`Due: ${formatDate(input.dueDate)}`, rightX, 9, { color: MUTED });
    ry -= 13;
  }

  w.y = Math.min(leftBottom, ry) - 10;
  w.line(MARGIN, PAGE_WIDTH - MARGIN, INDIGO, 1.5);
  w.down(20);

  // ---------- Party block ----------
  w.text(input.party.role.toUpperCase(), MARGIN, 8, { color: MUTED });
  w.down(13);
  w.text(input.party.name, MARGIN, 12, { bold: true });
  w.down(15);
  if (input.party.npwp) {
    w.text(`NPWP: ${input.party.npwp}`, MARGIN, 9, { color: MUTED });
    w.down(13);
  }
  w.down(8);

  // ---------- Line items table ----------
  const hasQty = input.lines.some((l) => l.quantity !== null);
  const colDesc = MARGIN;
  const colQty = MARGIN + CONTENT_WIDTH - 260;
  const colUnit = MARGIN + CONTENT_WIDTH - 190;
  const colAmount = PAGE_WIDTH - MARGIN;
  const descWidth = (hasQty ? colQty : colAmount - 90) - colDesc - 10;

  w.ensureSpace(24);
  w.text("Description", colDesc, 9, { bold: true, color: MUTED });
  if (hasQty) {
    w.textRight("Qty", colQty + 30, 9, { bold: true, color: MUTED });
    w.textRight("Unit price", colUnit + 80, 9, { bold: true, color: MUTED });
  }
  w.textRight("Amount", colAmount, 9, { bold: true, color: MUTED });
  w.down(6);
  w.line(MARGIN, PAGE_WIDTH - MARGIN, RULE);
  w.down(14);

  for (const line of input.lines) {
    const descLines = wrapText(line.description || "-", w.regular, 9.5, descWidth);
    w.ensureSpace(descLines.length * 13 + 6);
    const rowTop = w.y;
    for (const dl of descLines) {
      w.text(dl, colDesc, 9.5);
      w.down(13);
    }
    w.y = rowTop;
    if (hasQty && line.quantity !== null) {
      w.textRight(String(line.quantity), colQty + 30, 9.5);
      w.textRight(line.unitPriceCents !== null ? formatCentsPlain(line.unitPriceCents, input.currency) : "-", colUnit + 80, 9.5);
    }
    w.textRight(formatCentsPlain(line.amountCents, input.currency), colAmount, 9.5, { bold: true });
    w.y = rowTop - Math.max(descLines.length * 13, 13) - 6;
    w.line(MARGIN, PAGE_WIDTH - MARGIN, rgb(0.93, 0.92, 0.89), 0.5);
    w.down(10);
  }

  // ---------- Totals ----------
  w.ensureSpace(90);
  w.down(4);
  const totalsLabelX = colAmount - 160;
  function totalRow(label: string, cents: number, opts: { bold?: boolean; color?: RGB } = {}) {
    w.text(label, totalsLabelX, 10, opts);
    w.textRight(formatCentsPlain(cents, input.currency), colAmount, 10, opts);
    w.down(15);
  }
  totalRow("Subtotal", input.subtotalCents);
  if (input.ppnCents > 0) totalRow("PPN (VAT)", input.ppnCents);
  if (input.pph23Cents && input.pph23Cents > 0) totalRow("PPh 23 withheld", -input.pph23Cents, { color: MUTED });
  w.line(totalsLabelX, PAGE_WIDTH - MARGIN, RULE);
  w.down(14);
  const grandTotal = input.netPayableCents ?? input.totalCents;
  totalRow(input.kind === "bill" ? "Net payable" : "Total", grandTotal, { bold: true });
  if (input.currency !== "IDR" && input.foreignTotalCents !== null) {
    w.text(`(${formatCentsPlain(input.foreignTotalCents, input.currency)} at time of issue, IDR-equivalent above)`, totalsLabelX, 8, {
      color: MUTED,
    });
    w.down(14);
  }

  // ---------- Terbilang ----------
  w.down(6);
  w.ensureSpace(30);
  const terbilangLines = wrapText(`Terbilang: ${terbilangRupiah(grandTotal)}`, w.regular, 9, CONTENT_WIDTH);
  for (const tl of terbilangLines) {
    w.text(tl, MARGIN, 9, { color: MUTED });
    w.down(13);
  }

  // ---------- Bea Meterai notice (task #132) ----------
  // Invoices/bills only — those are the two kinds with a persisted
  // stampDutyStamped/"Mark as stamped" control (stamp-duty-actions.ts);
  // showing this notice on an expense claim (kind === "expense_claim",
  // which has no such control) would be an unactionable dead end.
  if (input.kind !== "expense_claim" && isBeaMeteraiRequired(grandTotal)) {
    w.down(8);
    w.ensureSpace(26);
    const stampNote = input.stampDutyStamped
      ? `Bea Meterai ${formatCentsPlain(BEA_METERAI_DUTY_CENTS, "IDR")} telah dibubuhkan (UU No. 10/2020).`
      : `Dokumen ini dikenakan Bea Meterai ${formatCentsPlain(BEA_METERAI_DUTY_CENTS, "IDR")} (UU No. 10/2020) — belum dibubuhkan.`;
    for (const line of wrapText(stampNote, w.regular, 8.5, CONTENT_WIDTH)) {
      w.text(line, MARGIN, 8.5, { color: input.stampDutyStamped ? MUTED : INDIGO });
      w.down(12);
    }
  }

  // ---------- Memo ----------
  if (input.memo && input.memo.trim().length > 0) {
    w.down(10);
    w.ensureSpace(30);
    w.text("Notes", MARGIN, 8, { color: MUTED });
    w.down(12);
    for (const ml of wrapText(input.memo, w.regular, 9.5, CONTENT_WIDTH)) {
      w.ensureSpace(13);
      w.text(ml, MARGIN, 9.5);
      w.down(13);
    }
  }

  // ---------- Footer on every page ----------
  const generatedOn = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(`Generated by Nalara Finansial on ${generatedOn}`, { x: MARGIN, y: 24, size: 7, font: w.regular, color: MUTED });
    if (pages.length > 1) {
      const label = `Page ${i + 1} of ${pages.length}`;
      const width = w.regular.widthOfTextAtSize(label, 7);
      p.drawText(label, { x: PAGE_WIDTH - MARGIN - width, y: 24, size: 7, font: w.regular, color: MUTED });
    }
  });

  return doc.save();
}
