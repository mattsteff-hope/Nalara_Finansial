/**
 * Fetches and normalizes one invoice/bill/expense-claim into the shape
 * document-pdf.ts renders, for both the PDF download route and the
 * "email PDF" server action (task #128) — kept in one place so the two
 * never drift apart.
 *
 * Every loader takes `companyId` and returns null if the document
 * either doesn't exist or belongs to a different company — the same
 * tenant-isolation shape as every other accounting query in this app,
 * just centralized here instead of inline in a page.
 */
import { asc, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import {
  bills,
  billLines,
  companies,
  companyTaxSettings,
  customers,
  employees,
  expenseClaimLines,
  expenseClaims,
  invoiceLines,
  invoices,
  vendors,
} from "@nalara/db/schema";
import type { DocumentPdfInput } from "./document-pdf";

// Exported for src/lib/sak-emkm-pdf-data.ts (task #131) to reuse — same
// company/NPWP block every generated document (invoice/bill/expense
// claim, and now the SAK EMKM statements) shows in its letterhead.
export async function loadCompanyBlock(companyId: number): Promise<DocumentPdfInput["company"]> {
  const [company] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
  const [tax] = await db.select().from(companyTaxSettings).where(eq(companyTaxSettings.companyId, companyId)).limit(1);
  return {
    name: company?.name ?? "Unknown company",
    address: company?.address ?? null,
    phone: company?.phone ?? null,
    contactEmail: company?.contactEmail ?? null,
    logoDataUrl: company?.logoDataUrl ?? null,
    npwp: tax?.npwp ?? null,
  };
}

export type DocumentPdfSource = { input: DocumentPdfInput; suggestedFileName: string; recipientEmail: string | null; recipientLabel: string };

export async function loadInvoicePdfData(invoiceId: number, companyId: number): Promise<DocumentPdfSource | null> {
  const [invoice] = await db.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
  if (!invoice || invoice.companyId !== companyId) return null;
  const [customer] = await db.select().from(customers).where(eq(customers.id, invoice.customerId)).limit(1);
  const lines = await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId)).orderBy(asc(invoiceLines.sortOrder));

  const input: DocumentPdfInput = {
    kind: "invoice",
    docLabel: "INVOICE",
    docNumber: invoice.invoiceNumber,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    company: await loadCompanyBlock(companyId),
    party: { role: "Bill to", name: customer?.name ?? "Unknown customer", npwp: customer?.npwp ?? null },
    lines: lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents })),
    subtotalCents: invoice.subtotalCents,
    ppnCents: invoice.ppnCents,
    totalCents: invoice.totalCents,
    currency: invoice.currency,
    foreignTotalCents: invoice.foreignTotalCents,
    memo: invoice.memo,
    stampDutyStamped: invoice.stampDutyStamped,
  };
  return {
    input,
    suggestedFileName: `Invoice-${invoice.invoiceNumber}.pdf`,
    recipientEmail: customer?.email ?? null,
    recipientLabel: customer?.name ?? "customer",
  };
}

export async function loadBillPdfData(billId: number, companyId: number): Promise<DocumentPdfSource | null> {
  const [bill] = await db.select().from(bills).where(eq(bills.id, billId)).limit(1);
  if (!bill || bill.companyId !== companyId) return null;
  const [vendor] = await db.select().from(vendors).where(eq(vendors.id, bill.vendorId)).limit(1);
  const lines = await db.select().from(billLines).where(eq(billLines.billId, billId)).orderBy(asc(billLines.sortOrder));

  const input: DocumentPdfInput = {
    kind: "bill",
    docLabel: "BILL",
    docNumber: bill.billNumber,
    issueDate: bill.billDate,
    dueDate: bill.dueDate,
    company: await loadCompanyBlock(companyId),
    party: { role: "Vendor", name: vendor?.name ?? "Unknown vendor" },
    lines: lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents })),
    subtotalCents: bill.subtotalCents,
    ppnCents: bill.ppnCents,
    pph23Cents: bill.pph23Applicable ? bill.pph23Cents : 0,
    netPayableCents: bill.netPayableCents,
    totalCents: bill.totalCents,
    currency: bill.currency,
    foreignTotalCents: bill.foreignTotalCents,
    memo: bill.memo,
    stampDutyStamped: bill.stampDutyStamped,
  };
  return {
    input,
    suggestedFileName: `Bill-${bill.billNumber}.pdf`,
    recipientEmail: vendor?.email ?? null,
    recipientLabel: vendor?.name ?? "vendor",
  };
}

export async function loadExpenseClaimPdfData(claimId: number, companyId: number): Promise<DocumentPdfSource | null> {
  const [claim] = await db.select().from(expenseClaims).where(eq(expenseClaims.id, claimId)).limit(1);
  if (!claim || claim.companyId !== companyId) return null;
  const [employee] = await db.select().from(employees).where(eq(employees.id, claim.employeeId)).limit(1);
  const lines = await db.select().from(expenseClaimLines).where(eq(expenseClaimLines.expenseClaimId, claimId)).orderBy(asc(expenseClaimLines.sortOrder));

  const input: DocumentPdfInput = {
    kind: "expense_claim",
    docLabel: "EXPENSE CLAIM",
    docNumber: claim.claimNumber,
    issueDate: claim.claimDate,
    dueDate: null,
    company: await loadCompanyBlock(companyId),
    party: { role: "Employee", name: employee?.name ?? "Unknown employee" },
    lines: lines.map((l) => ({ description: l.description, quantity: null, unitPriceCents: null, amountCents: l.amountCents })),
    subtotalCents: claim.totalCents,
    ppnCents: 0,
    totalCents: claim.totalCents,
    currency: "IDR",
    foreignTotalCents: null,
    memo: claim.memo,
  };
  return {
    input,
    suggestedFileName: `ExpenseClaim-${claim.claimNumber}.pdf`,
    recipientEmail: employee?.email ?? null,
    recipientLabel: employee?.name ?? "employee",
  };
}

export type DocumentKind = "invoice" | "bill" | "expense-claim";

export async function loadDocumentPdfData(kind: DocumentKind, id: number, companyId: number): Promise<DocumentPdfSource | null> {
  if (kind === "invoice") return loadInvoicePdfData(id, companyId);
  if (kind === "bill") return loadBillPdfData(id, companyId);
  return loadExpenseClaimPdfData(id, companyId);
}
