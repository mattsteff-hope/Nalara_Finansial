/**
 * SAK EMKM-formatted statement export (task #131, "The Table Stakes"
 * build list). SAK EMKM (Standar Akuntansi Keuangan Entitas Mikro,
 * Kecil, dan Menengah — Indonesia's simplified accounting standard for
 * micro/small/medium entities, DSAK IAI 2016) requires exactly three
 * statements: Laporan Posisi Keuangan (Balance Sheet), Laporan Laba
 * Rugi (Income Statement), and Catatan atas Laporan Keuangan (Notes).
 *
 * Reuses the exact Balance Sheet/P&L figures the Accounting > Reports
 * tab already computes (src/lib/financial-statements.ts) rather than a
 * second calc engine — see that file's header comment — and the same
 * pdf-lib page geometry/palette/PdfWriter as invoice/bill/expense-claim
 * PDFs (src/lib/document-pdf.ts), for a consistent letterhead and to
 * avoid a second PDF pipeline. Same reasoning as document-pdf.ts for
 * choosing pdf-lib over a headless-browser render: this app deploys to
 * Cloudflare Workers, which can't spawn a headless-Chromium process.
 *
 * SAK EMKM para 3.12 requires the Notes to include, at minimum: (a) a
 * statement that the financial statements are prepared in accordance
 * with SAK EMKM, (b) a summary of significant accounting policies, and
 * (c) additional information/narrative detail relevant to line items.
 * (a) and (b) are standard boilerplate for any SAK-EMKM-compliant micro
 * entity and are rendered fixed below; (c) is genuinely company- and
 * period-specific, so it's composed by the user and persisted in
 * financial_statement_notes (see schema.ts) rather than invented here.
 */
import { PDFDocument } from "pdf-lib";
import {
  PdfWriter,
  PAGE_WIDTH,
  MARGIN,
  CONTENT_WIDTH,
  INK,
  INDIGO,
  MUTED,
  RULE,
  formatCentsPlain,
  wrapText,
  decodeDataUrl,
} from "./document-pdf";
import type { ReportAccountRow } from "@/app/dashboard/accounting/reports-view";

export type SakEmkmPdfInput = {
  fiscalYear: string;
  company: {
    name: string;
    address: string | null;
    phone: string | null;
    contactEmail: string | null;
    logoDataUrl: string | null;
    npwp: string | null;
  };
  assetRows: ReportAccountRow[];
  liabilityRows: ReportAccountRow[];
  equityRows: ReportAccountRow[];
  revenueRows: ReportAccountRow[];
  expenseRows: ReportAccountRow[];
  netIncomeCents: number;
  /** User-composed Catatan atas Laporan Keuangan detail (task #131's notes composer), may be empty. */
  notesText: string;
};

function accountList(w: PdfWriter, rows: ReportAccountRow[], indent = MARGIN + 4) {
  const rightX = PAGE_WIDTH - MARGIN;
  for (const row of rows) {
    w.ensureSpace(14);
    w.text(`${row.code}  ${row.nameId}`, indent, 9.5);
    w.textRight(formatCentsPlain(row.amountCents, "IDR"), rightX, 9.5);
    w.down(14);
  }
}

function sectionTotal(w: PdfWriter, label: string, cents: number) {
  const rightX = PAGE_WIDTH - MARGIN;
  w.ensureSpace(20);
  w.line(MARGIN, rightX, RULE);
  w.down(4);
  w.text(label, MARGIN, 10, { bold: true, color: INDIGO });
  w.textRight(formatCentsPlain(cents, "IDR"), rightX, 10, { bold: true, color: INDIGO });
  w.down(20);
}

async function drawLetterhead(doc: PDFDocument, w: PdfWriter, company: SakEmkmPdfInput["company"], title: string, subtitle: string) {
  // Logo embed mirrors document-pdf.ts's invoice/bill/expense-claim
  // header exactly (same try/catch-and-fall-back-to-text-only shape),
  // so a SAK EMKM statement carries the same letterhead as every other
  // document this company issues.
  if (company.logoDataUrl) {
    const decoded = decodeDataUrl(company.logoDataUrl);
    if (decoded) {
      try {
        const img = decoded.mime.includes("png") ? await doc.embedPng(decoded.bytes) : await doc.embedJpg(decoded.bytes);
        const maxW = 100;
        const maxH = 40;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        w.page.drawImage(img, { x: PAGE_WIDTH - MARGIN - drawW, y: w.y - drawH, width: drawW, height: drawH });
      } catch {
        // Corrupt/unsupported image data — fall back to text-only header.
      }
    }
  }

  w.text(company.name, MARGIN, 15, { bold: true, color: INDIGO });
  w.down(18);
  const companyDetailLines = [company.address, [company.phone, company.contactEmail].filter(Boolean).join(" · ")].filter(
    (s): s is string => !!s && s.length > 0,
  );
  for (const line of companyDetailLines) {
    for (const wrapped of wrapText(line, w.regular, 9, 300)) {
      w.text(wrapped, MARGIN, 9, { color: MUTED });
      w.down(12);
    }
  }
  if (company.npwp) {
    w.text(`NPWP: ${company.npwp}`, MARGIN, 9, { color: MUTED });
    w.down(12);
  }
  w.down(6);
  w.ensureSpace(50);
  w.text(title, MARGIN, 16, { bold: true, color: INDIGO });
  w.down(18);
  w.text(subtitle, MARGIN, 10, { color: MUTED });
  w.down(16);
  w.line(MARGIN, PAGE_WIDTH - MARGIN, INDIGO, 1.5);
  w.down(18);
}

/** Renders the SAK EMKM three-statement PDF and returns the raw bytes. */
export async function buildSakEmkmPdf(input: SakEmkmPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Laporan Keuangan SAK EMKM ${input.fiscalYear} — ${input.company.name}`);
  doc.setProducer("Nalara Finansial");
  const w = await PdfWriter.create(doc);

  const periodLabel = `Untuk Tahun yang Berakhir pada 31 Desember ${input.fiscalYear} (Dalam Rupiah Penuh)`;

  // ---------- 1. Laporan Posisi Keuangan (Balance Sheet) ----------
  await drawLetterhead(doc, w, input.company, "LAPORAN POSISI KEUANGAN", periodLabel);

  const totalAssets = input.assetRows.reduce((s, r) => s + r.amountCents, 0);
  const totalLiabilities = input.liabilityRows.reduce((s, r) => s + r.amountCents, 0);
  const totalEquity = input.equityRows.reduce((s, r) => s + r.amountCents, 0) + input.netIncomeCents;

  w.text("ASET", MARGIN, 10, { bold: true });
  w.down(16);
  if (input.assetRows.length === 0) {
    w.text("- Tidak ada saldo -", MARGIN + 4, 9.5, { color: MUTED });
    w.down(14);
  } else {
    accountList(w, input.assetRows);
  }
  sectionTotal(w, "TOTAL ASET", totalAssets);

  w.ensureSpace(20);
  w.text("LIABILITAS", MARGIN, 10, { bold: true });
  w.down(16);
  if (input.liabilityRows.length === 0) {
    w.text("- Tidak ada saldo -", MARGIN + 4, 9.5, { color: MUTED });
    w.down(14);
  } else {
    accountList(w, input.liabilityRows);
  }
  sectionTotal(w, "TOTAL LIABILITAS", totalLiabilities);

  w.ensureSpace(20);
  w.text("EKUITAS", MARGIN, 10, { bold: true });
  w.down(16);
  accountList(w, input.equityRows);
  w.ensureSpace(14);
  w.text("Laba (Rugi) Tahun Berjalan", MARGIN + 4, 9.5);
  w.textRight(formatCentsPlain(input.netIncomeCents, "IDR"), PAGE_WIDTH - MARGIN, 9.5);
  w.down(14);
  sectionTotal(w, "TOTAL EKUITAS", totalEquity);

  w.ensureSpace(24);
  sectionTotal(w, "TOTAL LIABILITAS DAN EKUITAS", totalLiabilities + totalEquity);

  const balanced = totalAssets === totalLiabilities + totalEquity;
  w.ensureSpace(16);
  w.text(
    balanced ? "Aset = Liabilitas + Ekuitas (seimbang)." : "Peringatan: Aset tidak sama dengan Liabilitas + Ekuitas — periksa jurnal entri.",
    MARGIN,
    8.5,
    { color: balanced ? MUTED : INK },
  );

  // ---------- 2. Laporan Laba Rugi (Income Statement) ----------
  doc.addPage([PAGE_WIDTH, w.page.getSize().height]);
  w.page = doc.getPages()[doc.getPageCount() - 1];
  w.y = w.page.getSize().height - MARGIN;
  await drawLetterhead(doc, w, input.company, "LAPORAN LABA RUGI", periodLabel);

  const totalRevenue = input.revenueRows.reduce((s, r) => s + r.amountCents, 0);
  const totalExpense = input.expenseRows.reduce((s, r) => s + r.amountCents, 0);

  w.text("PENDAPATAN", MARGIN, 10, { bold: true });
  w.down(16);
  if (input.revenueRows.length === 0) {
    w.text("- Tidak ada saldo -", MARGIN + 4, 9.5, { color: MUTED });
    w.down(14);
  } else {
    accountList(w, input.revenueRows);
  }
  sectionTotal(w, "TOTAL PENDAPATAN", totalRevenue);

  w.ensureSpace(20);
  w.text("BEBAN", MARGIN, 10, { bold: true });
  w.down(16);
  if (input.expenseRows.length === 0) {
    w.text("- Tidak ada saldo -", MARGIN + 4, 9.5, { color: MUTED });
    w.down(14);
  } else {
    accountList(w, input.expenseRows);
  }
  sectionTotal(w, "TOTAL BEBAN", totalExpense);

  w.ensureSpace(24);
  sectionTotal(w, input.netIncomeCents >= 0 ? "LABA BERSIH" : "RUGI BERSIH", input.netIncomeCents);

  // ---------- 3. Catatan atas Laporan Keuangan (Notes) ----------
  doc.addPage([PAGE_WIDTH, w.page.getSize().height]);
  w.page = doc.getPages()[doc.getPageCount() - 1];
  w.y = w.page.getSize().height - MARGIN;
  await drawLetterhead(doc, w, input.company, "CATATAN ATAS LAPORAN KEUANGAN", periodLabel);

  function noteHeading(n: string) {
    w.ensureSpace(24);
    w.text(n, MARGIN, 10, { bold: true, color: INDIGO });
    w.down(16);
  }
  function noteBody(text: string) {
    for (const line of text.split(/\n+/)) {
      for (const wrapped of wrapText(line.trim(), w.regular, 9.5, CONTENT_WIDTH)) {
        w.ensureSpace(14);
        w.text(wrapped, MARGIN, 9.5);
        w.down(14);
      }
      w.down(2);
    }
    w.down(6);
  }

  noteHeading("1. UMUM");
  noteBody(
    `${input.company.name} menyusun laporan keuangan ini untuk tahun buku yang berakhir pada 31 Desember ${input.fiscalYear}. Laporan keuangan ini disusun sesuai dengan Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah (SAK EMKM) yang diterbitkan oleh Ikatan Akuntan Indonesia (IAI), dan disajikan dalam mata uang Rupiah (Rp).`,
  );

  noteHeading("2. IKHTISAR KEBIJAKAN AKUNTANSI SIGNIFIKAN");
  noteBody(
    "Laporan keuangan disusun berdasarkan konsep biaya historis (historical cost), menggunakan dasar akrual (accrual basis), kecuali untuk laporan arus kas. Aset dan liabilitas disajikan berdasarkan urutan likuiditas. Pendapatan diakui pada saat diperoleh dan beban diakui pada saat terjadi, sesuai dengan periode terjadinya. Entitas tidak melakukan penyajian kembali dampak perubahan harga terhadap informasi yang dilaporkan.",
  );

  noteHeading("3. RINCIAN DAN PENJELASAN TAMBAHAN");
  noteBody(
    input.notesText.trim().length > 0
      ? input.notesText.trim()
      : "Tidak ada catatan tambahan yang dicatat untuk periode ini.",
  );

  // ---------- Footer on every page ----------
  const generatedOn = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(`Generated by Nalara Finansial on ${generatedOn}`, { x: MARGIN, y: 24, size: 7, font: w.regular, color: MUTED });
    const label = `Page ${i + 1} of ${pages.length}`;
    const width = w.regular.widthOfTextAtSize(label, 7);
    p.drawText(label, { x: PAGE_WIDTH - MARGIN - width, y: 24, size: 7, font: w.regular, color: MUTED });
  });

  return doc.save();
}
