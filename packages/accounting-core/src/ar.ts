import { eq, inArray, sql } from "drizzle-orm";
import type { db as dbInstance } from "@nalara/db";
import { creditNoteApplications, invoicePayments } from "@nalara/db/schema";
import type { Tx } from "./budgeting";

/**
 * Shared Accounts Receivable balance math (Phase 17: Credit Notes). An
 * invoice's remaining balance is no longer just totalCents minus cash
 * payments — a credit note allocated against it (creditNoteApplications,
 * see credit-notes-actions.ts) reduces what the customer still owes the
 * same way a cash payment would, with no separate journal entry (the
 * credit note already posted Dr Revenue / Cr Accounts Receivable when it
 * was issued). Every place that computes an invoice's paid/remaining
 * amount or Paid/PartiallyPaid status — recordInvoicePaymentAction,
 * allocateCreditNoteAction, the accounting page's invoice list, and the
 * Cash Flow forecast — reads through this one helper so they can't drift
 * apart.
 */
type ReadableDb = Tx | typeof dbInstance;

export async function invoiceCreditedCentsMap(tx: ReadableDb, invoiceIds: number[]): Promise<Map<number, number>> {
  if (invoiceIds.length === 0) return new Map();
  const rows = await tx
    .select({ invoiceId: creditNoteApplications.invoiceId, total: sql<string>`COALESCE(SUM(${creditNoteApplications.amountCents}), 0)` })
    .from(creditNoteApplications)
    .where(inArray(creditNoteApplications.invoiceId, invoiceIds))
    .groupBy(creditNoteApplications.invoiceId);
  return new Map(rows.map((r) => [r.invoiceId, Number(r.total)]));
}

export async function invoicePaidCents(tx: ReadableDb, invoiceId: number): Promise<number> {
  const [{ paid }] = await tx
    .select({ paid: sql<string>`COALESCE(SUM(${invoicePayments.amountCents}), 0)` })
    .from(invoicePayments)
    .where(eq(invoicePayments.invoiceId, invoiceId));
  const [{ credited }] = await tx
    .select({ credited: sql<string>`COALESCE(SUM(${creditNoteApplications.amountCents}), 0)` })
    .from(creditNoteApplications)
    .where(eq(creditNoteApplications.invoiceId, invoiceId));
  return Number(paid) + Number(credited);
}
