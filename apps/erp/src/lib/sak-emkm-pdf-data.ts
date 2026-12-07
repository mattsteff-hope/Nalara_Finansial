/**
 * Assembles one SAK EMKM statement PDF's input (task #131) — the
 * company letterhead block (reused from document-pdf-data.ts), the
 * FY-scoped Balance Sheet/P&L figures (reused from
 * financial-statements.ts), and the persisted Notes text — kept in one
 * place so the download route and any future call site never drift.
 */
import { eq, and } from "drizzle-orm";
import { db } from "@nalara/db";
import { financialStatementNotes } from "@nalara/db/schema";
import { loadCompanyBlock } from "./document-pdf-data";
import { loadFinancialStatements } from "./financial-statements";
import type { SakEmkmPdfInput } from "./sak-emkm-pdf";

export async function loadSakEmkmNotesText(companyId: number, fiscalYear: string): Promise<string> {
  const [row] = await db
    .select()
    .from(financialStatementNotes)
    .where(and(eq(financialStatementNotes.companyId, companyId), eq(financialStatementNotes.fiscalYear, fiscalYear)))
    .limit(1);
  return row?.notesText ?? "";
}

export async function loadSakEmkmPdfData(companyId: number, fiscalYear: string): Promise<SakEmkmPdfInput> {
  const [company, statements, notesText] = await Promise.all([
    loadCompanyBlock(companyId),
    loadFinancialStatements(companyId, fiscalYear),
    loadSakEmkmNotesText(companyId, fiscalYear),
  ]);

  return {
    fiscalYear,
    company,
    assetRows: statements.assetRows,
    liabilityRows: statements.liabilityRows,
    equityRows: statements.equityRows,
    revenueRows: statements.revenueRows,
    expenseRows: statements.expenseRows,
    netIncomeCents: statements.netIncomeCents,
    notesText,
  };
}
