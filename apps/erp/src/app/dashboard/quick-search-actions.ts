"use server";

import { and, desc, eq, ilike, or } from "drizzle-orm";
import { requireSession } from "@nalara/auth";
import { db } from "@nalara/db";
import { customers, invoices } from "@nalara/db/schema";

export type QuickSearchInvoice = {
  id: number;
  invoiceNumber: string;
  customerName: string;
  totalCents: number;
  status: string;
  dueDate: string;
};

export type QuickSearchCustomer = {
  id: number;
  name: string;
  email: string | null;
};

export type QuickSearchResults = {
  invoices: QuickSearchInvoice[];
  customers: QuickSearchCustomer[];
};

function emptyResults(): QuickSearchResults {
  return { invoices: [], customers: [] };
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Small, read-only search used by the Ctrl/Cmd+K command palette.
 * Runs on the server so the palette does not need the whole invoice/customer
 * lists in the shell bundle. Always scoped to the authenticated user's company.
 */
export async function searchPaletteRecords(rawQuery: string): Promise<QuickSearchResults> {
  const query = String(rawQuery ?? "").trim().slice(0, 80);
  if (query.length < 2) return emptyResults();

  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) return emptyResults();

  const pattern = `%${escapeLike(query)}%`;
  try {
    const [invoiceRows, customerRows] = await Promise.all([
      db
        .select({
          id: invoices.id,
          invoiceNumber: invoices.invoiceNumber,
          customerName: customers.name,
          totalCents: invoices.totalCents,
          status: invoices.status,
          dueDate: invoices.dueDate,
        })
        .from(invoices)
        .innerJoin(customers, eq(invoices.customerId, customers.id))
        .where(
          and(
            eq(invoices.companyId, companyId),
            eq(customers.companyId, companyId),
            or(ilike(invoices.invoiceNumber, pattern), ilike(customers.name, pattern)),
          ),
        )
        .orderBy(desc(invoices.issueDate), desc(invoices.id))
        .limit(5),
      db
        .select({ id: customers.id, name: customers.name, email: customers.email })
        .from(customers)
        .where(
          and(
            eq(customers.companyId, companyId),
            eq(customers.isActive, true),
            or(
              ilike(customers.name, pattern),
              ilike(customers.email, pattern),
              ilike(customers.phone, pattern),
            ),
          ),
        )
        .orderBy(customers.name)
        .limit(5),
    ]);
    return { invoices: invoiceRows, customers: customerRows };
  } catch {
    return emptyResults();
  }
}
