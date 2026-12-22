import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import Link from "next/link";
import { db } from "@nalara/db";
import {
  bills,
  billPayments,
  chartOfAccounts,
  companies,
  creditNoteApplications,
  emergencyBudgetRequests,
  employees,
  expenseClaims,
  invoicePayments,
  invoices,
  journalEntries,
  journalEntryLines,
  customers,
  vendors,
} from "@nalara/db/schema";
import { requirePlatformAdmin } from "@nalara/auth";
import { formatCents } from "@nalara/accounting-core";

/**
 * One client company's support-case detail — only reachable after the
 * logged reason form on the Practice Overview (platform-admin-actions.ts
 * writes the audit_log row before redirecting here). This page itself
 * does no writes, so it stays safe to reload or reach again without
 * generating duplicate log entries.
 */
export default async function PlatformAdminCompanyDetailPage({ params }: { params: Promise<{ companyId: string }> }) {
  await requirePlatformAdmin();
  const { companyId: companyIdParam } = await params;
  const companyId = Number(companyIdParam);
  const today = new Date().toISOString().slice(0, 10);

  const [company] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
  if (!company) {
    return (
      <main className="flex flex-1 flex-col gap-6">
        <BackLink />
        <p className="rounded-lg border border-border p-8 text-center text-sm text-muted-foreground">Company not found.</p>
      </main>
    );
  }

  const customerRows = await db.select().from(customers).where(eq(customers.companyId, companyId));
  const vendorRows = await db.select().from(vendors).where(eq(vendors.companyId, companyId));
  const customerById = new Map(customerRows.map((c) => [c.id, c]));
  const vendorById = new Map(vendorRows.map((v) => [v.id, v]));

  const openInvoices = await db.select().from(invoices).where(and(eq(invoices.companyId, companyId), inArray(invoices.status, ["Unpaid", "PartiallyPaid"])));
  const openInvoiceIds = openInvoices.map((i) => i.id);
  const invoicePaymentsRaw = openInvoiceIds.length
    ? await db.select({ invoiceId: invoicePayments.invoiceId, amountCents: invoicePayments.amountCents }).from(invoicePayments).where(inArray(invoicePayments.invoiceId, openInvoiceIds))
    : [];
  const invoiceCreditsRaw = openInvoiceIds.length
    ? await db.select({ invoiceId: creditNoteApplications.invoiceId, amountCents: creditNoteApplications.amountCents }).from(creditNoteApplications).where(inArray(creditNoteApplications.invoiceId, openInvoiceIds))
    : [];
  const paidByInvoice = new Map<number, number>();
  for (const p of invoicePaymentsRaw) paidByInvoice.set(p.invoiceId, (paidByInvoice.get(p.invoiceId) ?? 0) + p.amountCents);
  for (const c of invoiceCreditsRaw) paidByInvoice.set(c.invoiceId, (paidByInvoice.get(c.invoiceId) ?? 0) + c.amountCents);
  const overdueInvoices = openInvoices
    .map((inv) => ({ ...inv, remaining: inv.totalCents - (paidByInvoice.get(inv.id) ?? 0) }))
    .filter((inv) => inv.remaining > 0 && inv.dueDate < today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const openBills = await db.select().from(bills).where(and(eq(bills.companyId, companyId), inArray(bills.status, ["Unpaid", "PartiallyPaid"])));
  const openBillIds = openBills.map((b) => b.id);
  const billPaymentsRaw = openBillIds.length
    ? await db.select({ billId: billPayments.billId, amountCents: billPayments.amountCents }).from(billPayments).where(inArray(billPayments.billId, openBillIds))
    : [];
  const paidByBill = new Map<number, number>();
  for (const p of billPaymentsRaw) paidByBill.set(p.billId, (paidByBill.get(p.billId) ?? 0) + p.amountCents);
  const overdueBills = openBills
    .map((bill) => ({ ...bill, remaining: bill.netPayableCents - (paidByBill.get(bill.id) ?? 0) }))
    .filter((bill) => bill.remaining > 0 && bill.dueDate < today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const unreconciledLines = await db
    .select({
      id: journalEntryLines.id,
      entryDate: journalEntries.entryDate,
      memo: journalEntryLines.memo,
      entryMemo: journalEntries.memo,
      debitCents: journalEntryLines.debitCents,
      creditCents: journalEntryLines.creditCents,
      accountCode: chartOfAccounts.code,
      accountName: chartOfAccounts.nameEn,
    })
    .from(journalEntryLines)
    .innerJoin(journalEntries, eq(journalEntryLines.journalEntryId, journalEntries.id))
    .innerJoin(chartOfAccounts, eq(journalEntryLines.coaAccountId, chartOfAccounts.id))
    .where(and(eq(journalEntries.companyId, companyId), eq(journalEntries.status, "Posted"), eq(chartOfAccounts.accountType, "Asset"), isNull(journalEntryLines.clearedAt)))
    .orderBy(journalEntries.entryDate)
    .limit(100);

  const submittedClaims = await db
    .select()
    .from(expenseClaims)
    .where(and(eq(expenseClaims.companyId, companyId), eq(expenseClaims.status, "Submitted")))
    .orderBy(desc(expenseClaims.claimDate));
  const employeeRows = await db.select().from(employees).where(eq(employees.companyId, companyId));
  const employeeById = new Map(employeeRows.map((e) => [e.id, e]));

  const pendingEmergencyRequests = await db
    .select()
    .from(emergencyBudgetRequests)
    .where(and(eq(emergencyBudgetRequests.companyId, companyId), eq(emergencyBudgetRequests.status, "Pending")))
    .orderBy(desc(emergencyBudgetRequests.createdAt));

  return (
    <main className="flex flex-1 flex-col gap-6">
      <BackLink />
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold">{company.name}</h1>
        <p className="text-sm text-muted-foreground">Support-case detail — this access has been logged to this company&apos;s Audit Trail.</p>
      </div>

      <Section title={`Overdue receivables (${overdueInvoices.length})`}>
        {overdueInvoices.length === 0 ? (
          <Empty />
        ) : (
          <SimpleTable
            headers={["Invoice #", "Customer", "Due date", "Remaining"]}
            rows={overdueInvoices.map((inv) => [
              inv.invoiceNumber,
              customerById.get(inv.customerId)?.name ?? "Unknown",
              inv.dueDate,
              formatCents(inv.remaining),
            ])}
          />
        )}
      </Section>

      <Section title={`Overdue payables (${overdueBills.length})`}>
        {overdueBills.length === 0 ? (
          <Empty />
        ) : (
          <SimpleTable
            headers={["Bill #", "Vendor", "Due date", "Remaining"]}
            rows={overdueBills.map((bill) => [
              bill.billNumber,
              vendorById.get(bill.vendorId)?.name ?? "Unknown",
              bill.dueDate,
              formatCents(bill.remaining),
            ])}
          />
        )}
      </Section>

      <Section title={`Unreconciled bank/cash lines (${unreconciledLines.length})`}>
        {unreconciledLines.length === 0 ? (
          <Empty />
        ) : (
          <SimpleTable
            headers={["Date", "Account", "Memo", "Amount"]}
            rows={unreconciledLines.map((l) => [
              l.entryDate,
              `${l.accountCode} ${l.accountName}`,
              l.memo || l.entryMemo,
              formatCents(l.debitCents > 0 ? l.debitCents : -l.creditCents),
            ])}
          />
        )}
      </Section>

      <Section title={`Open approvals (${submittedClaims.length + pendingEmergencyRequests.length})`}>
        {submittedClaims.length === 0 && pendingEmergencyRequests.length === 0 ? (
          <Empty />
        ) : (
          <SimpleTable
            headers={["Type", "Date", "Who / what", "Amount"]}
            rows={[
              ...submittedClaims.map((c) => ["Expense claim", c.claimDate, employeeById.get(c.employeeId)?.name ?? "Unknown employee", formatCents(c.totalCents)]),
              ...pendingEmergencyRequests.map((r) => ["Emergency budget request", r.createdAt.toISOString().slice(0, 10), r.reason, formatCents(r.amountCents)]),
            ]}
          />
        )}
      </Section>
    </main>
  );
}

function BackLink() {
  return (
    <Link href="/dashboard/platform-admin" className="text-sm text-muted-foreground hover:text-foreground">
      ← Back to Practice Overview
    </Link>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-heading font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Empty() {
  return <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">Nothing here.</p>;
}

function SimpleTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
            {headers.map((h) => (
              <th key={h} className="px-3 py-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-border last:border-none">
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
