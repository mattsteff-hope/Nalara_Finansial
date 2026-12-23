import Link from "next/link";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@nalara/db";
import {
  bills,
  billPayments,
  chartOfAccounts,
  companies,
  creditNoteApplications,
  emergencyBudgetRequests,
  expenseClaims,
  invoicePayments,
  invoices,
  journalEntries,
  journalEntryLines,
  auditLog,
} from "@nalara/db/schema";
import { requirePlatformAdmin } from "@nalara/auth";
import { formatCents } from "@nalara/accounting-core";
import { Card, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { getServerI18n } from "@/lib/lang-server";
import { AccessRequestForm } from "./access-request-form";

/**
 * Multi-company practice view (Tier 3) — "Xero HQ for Nalara": every
 * client company's health at a glance for the Nalara Platform Admin
 * role, with fast switching between them. Only aggregate totals/counts
 * are shown here (no line items, no individual customer/vendor names) —
 * opening a specific company's line-item detail requires a logged
 * support-case reason, see platform-admin-actions.ts and
 * [companyId]/page.tsx.
 */
export default async function PlatformAdminPage() {
  await requirePlatformAdmin();
  const { t, lang } = await getServerI18n();

  const today = new Date().toISOString().slice(0, 10);

  const allCompanies = await db.select().from(companies).orderBy(companies.name);
  const companyIds = allCompanies.map((c) => c.id);
  if (companyIds.length === 0) {
    return (
      <main className="flex flex-1 flex-col gap-6">
        <Header supportLabel={t("support.admin.openInbox")} />
        <p className="rounded-lg border border-border p-8 text-center text-sm text-muted-foreground">
          {t("projectAdmin.platformAdmin.noCompanies")}
        </p>
      </main>
    );
  }

  // ---------- Overdue Accounts Receivable ----------
  const openInvoices = await db
    .select({ id: invoices.id, companyId: invoices.companyId, dueDate: invoices.dueDate, totalCents: invoices.totalCents })
    .from(invoices)
    .where(and(inArray(invoices.companyId, companyIds), inArray(invoices.status, ["Unpaid", "PartiallyPaid"])));
  const openInvoiceIds = openInvoices.map((i) => i.id);
  const invoicePaymentsRaw = openInvoiceIds.length
    ? await db.select({ invoiceId: invoicePayments.invoiceId, amountCents: invoicePayments.amountCents }).from(invoicePayments).where(inArray(invoicePayments.invoiceId, openInvoiceIds))
    : [];
  const invoiceCreditsRaw = openInvoiceIds.length
    ? await db
        .select({ invoiceId: creditNoteApplications.invoiceId, amountCents: creditNoteApplications.amountCents })
        .from(creditNoteApplications)
        .where(inArray(creditNoteApplications.invoiceId, openInvoiceIds))
    : [];
  const paidByInvoice = new Map<number, number>();
  for (const p of invoicePaymentsRaw) paidByInvoice.set(p.invoiceId, (paidByInvoice.get(p.invoiceId) ?? 0) + p.amountCents);
  for (const c of invoiceCreditsRaw) paidByInvoice.set(c.invoiceId, (paidByInvoice.get(c.invoiceId) ?? 0) + c.amountCents);

  const overdueARByCompany = new Map<number, { cents: number; count: number }>();
  for (const inv of openInvoices) {
    const remaining = inv.totalCents - (paidByInvoice.get(inv.id) ?? 0);
    if (remaining <= 0 || inv.dueDate >= today) continue;
    const cur = overdueARByCompany.get(inv.companyId) ?? { cents: 0, count: 0 };
    cur.cents += remaining;
    cur.count += 1;
    overdueARByCompany.set(inv.companyId, cur);
  }

  // ---------- Overdue Accounts Payable ----------
  const openBills = await db
    .select({ id: bills.id, companyId: bills.companyId, dueDate: bills.dueDate, netPayableCents: bills.netPayableCents })
    .from(bills)
    .where(and(inArray(bills.companyId, companyIds), inArray(bills.status, ["Unpaid", "PartiallyPaid"])));
  const openBillIds = openBills.map((b) => b.id);
  const billPaymentsRaw = openBillIds.length
    ? await db.select({ billId: billPayments.billId, amountCents: billPayments.amountCents }).from(billPayments).where(inArray(billPayments.billId, openBillIds))
    : [];
  const paidByBill = new Map<number, number>();
  for (const p of billPaymentsRaw) paidByBill.set(p.billId, (paidByBill.get(p.billId) ?? 0) + p.amountCents);

  const overdueAPByCompany = new Map<number, { cents: number; count: number }>();
  for (const bill of openBills) {
    const remaining = bill.netPayableCents - (paidByBill.get(bill.id) ?? 0);
    if (remaining <= 0 || bill.dueDate >= today) continue;
    const cur = overdueAPByCompany.get(bill.companyId) ?? { cents: 0, count: 0 };
    cur.cents += remaining;
    cur.count += 1;
    overdueAPByCompany.set(bill.companyId, cur);
  }

  // ---------- Unreconciled cash (uncleared lines on Asset accounts) ----------
  const unreconciledRaw = await db
    .select({ companyId: journalEntries.companyId, id: journalEntryLines.id })
    .from(journalEntryLines)
    .innerJoin(journalEntries, eq(journalEntryLines.journalEntryId, journalEntries.id))
    .innerJoin(chartOfAccounts, eq(journalEntryLines.coaAccountId, chartOfAccounts.id))
    .where(
      and(
        inArray(journalEntries.companyId, companyIds),
        eq(journalEntries.status, "Posted"),
        eq(chartOfAccounts.accountType, "Asset"),
        isNull(journalEntryLines.clearedAt),
      ),
    );
  const unreconciledByCompany = new Map<number, number>();
  for (const r of unreconciledRaw) unreconciledByCompany.set(r.companyId, (unreconciledByCompany.get(r.companyId) ?? 0) + 1);

  // ---------- Open approvals (submitted expense claims + pending emergency budget requests) ----------
  const submittedClaims = await db
    .select({ companyId: expenseClaims.companyId })
    .from(expenseClaims)
    .where(and(inArray(expenseClaims.companyId, companyIds), eq(expenseClaims.status, "Submitted")));
  const pendingEmergencyRequests = await db
    .select({ companyId: emergencyBudgetRequests.companyId })
    .from(emergencyBudgetRequests)
    .where(and(inArray(emergencyBudgetRequests.companyId, companyIds), eq(emergencyBudgetRequests.status, "Pending")));
  const openApprovalsByCompany = new Map<number, number>();
  for (const r of submittedClaims) openApprovalsByCompany.set(r.companyId, (openApprovalsByCompany.get(r.companyId) ?? 0) + 1);
  for (const r of pendingEmergencyRequests) openApprovalsByCompany.set(r.companyId, (openApprovalsByCompany.get(r.companyId) ?? 0) + 1);

  // ---------- Last activity (most recent audit_log row per company) ----------
  const lastActivityRaw = await db
    .select({ companyId: auditLog.companyId, createdAt: auditLog.createdAt })
    .from(auditLog)
    .where(inArray(auditLog.companyId, companyIds))
    .orderBy(desc(auditLog.createdAt));
  const lastActivityByCompany = new Map<number, Date>();
  for (const r of lastActivityRaw) {
    if (!lastActivityByCompany.has(r.companyId)) lastActivityByCompany.set(r.companyId, r.createdAt);
  }

  const rows = allCompanies.map((c) => ({
    id: c.id,
    name: c.name,
    overdueARCents: overdueARByCompany.get(c.id)?.cents ?? 0,
    overdueARCount: overdueARByCompany.get(c.id)?.count ?? 0,
    overdueAPCents: overdueAPByCompany.get(c.id)?.cents ?? 0,
    overdueAPCount: overdueAPByCompany.get(c.id)?.count ?? 0,
    unreconciledCount: unreconciledByCompany.get(c.id) ?? 0,
    openApprovalsCount: openApprovalsByCompany.get(c.id) ?? 0,
    lastActivityAt: lastActivityByCompany.get(c.id) ?? null,
  }));

  const totals = rows.reduce(
    (acc, r) => ({
      overdueARCents: acc.overdueARCents + r.overdueARCents,
      overdueAPCents: acc.overdueAPCents + r.overdueAPCents,
      unreconciledCount: acc.unreconciledCount + r.unreconciledCount,
      openApprovalsCount: acc.openApprovalsCount + r.openApprovalsCount,
    }),
    { overdueARCents: 0, overdueAPCents: 0, unreconciledCount: 0, openApprovalsCount: 0 },
  );

  return (
    <main className="flex flex-1 flex-col gap-6">
      <Header supportLabel={t("support.admin.openInbox")} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>{t("projectAdmin.platformAdmin.companies")}</CardDescription>
            <CardTitle className="text-2xl">{rows.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t("projectAdmin.platformAdmin.totalOverdueAR")}</CardDescription>
            <CardTitle className="text-2xl">{formatCents(totals.overdueARCents)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t("projectAdmin.platformAdmin.totalOverdueAP")}</CardDescription>
            <CardTitle className="text-2xl">{formatCents(totals.overdueAPCents)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t("projectAdmin.platformAdmin.openApprovals")}</CardDescription>
            <CardTitle className="text-2xl">{totals.openApprovalsCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
              <th className="px-3 py-2">{t("projectAdmin.platformAdmin.company")}</th>
              <th className="px-3 py-2 text-right">{t("projectAdmin.platformAdmin.overdueAR")}</th>
              <th className="px-3 py-2 text-right">{t("projectAdmin.platformAdmin.overdueAP")}</th>
              <th className="px-3 py-2 text-right">{t("projectAdmin.platformAdmin.unreconciledLines")}</th>
              <th className="px-3 py-2 text-right">{t("projectAdmin.platformAdmin.openApprovals")}</th>
              <th className="px-3 py-2">{t("projectAdmin.platformAdmin.lastActivity")}</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-none align-top transition-colors hover:bg-muted/40">
                <td className="px-3 py-2 font-medium">{r.name}</td>
                <td className="px-3 py-2 text-right">
                  {r.overdueARCount > 0 ? (
                    <span className="text-destructive">
                      {formatCents(r.overdueARCents)} ({r.overdueARCount})
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right">
                  {r.overdueAPCount > 0 ? (
                    <span className="text-destructive">
                      {formatCents(r.overdueAPCents)} ({r.overdueAPCount})
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right">
                  {r.unreconciledCount > 0 ? <span className="text-status-warning-fg">{r.unreconciledCount}</span> : <span className="text-muted-foreground">—</span>}
                </td>
                <td className="px-3 py-2 text-right">
                  {r.openApprovalsCount > 0 ? <span className="text-status-warning-fg">{r.openApprovalsCount}</span> : <span className="text-muted-foreground">—</span>}
                </td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {r.lastActivityAt
                    ? new Date(r.lastActivityAt).toLocaleString(lang === "id" ? "id-ID" : "en-US")
                    : t("projectAdmin.platformAdmin.noActivity")}
                </td>
                <td className="px-3 py-2">
                  <AccessRequestForm companyId={r.id} companyName={r.name} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function Header({ supportLabel }: { supportLabel: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <DashboardPageHeader titleKey="page.platformAdmin.title" descriptionKey="page.platformAdmin.description" />
      <Link
        href="/dashboard/platform-admin/support"
        className="inline-flex h-9 shrink-0 items-center rounded-full border border-border/80 bg-background/45 px-3 text-xs font-medium text-primary transition-colors hover:bg-muted"
      >
        {supportLabel}
      </Link>
    </div>
  );
}
