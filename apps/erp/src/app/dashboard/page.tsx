import { and, desc, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { chartOfAccounts, companies, companyBudgetLines, companyWideSummary, invoices, journalEntries, posOrders, users } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import type { AccountType } from "@nalara/accounting-core";
import { accountBalances, signedBalanceCents } from "@nalara/accounting-core";
import { formatCents } from "@nalara/accounting-core";
import { DashboardHub, type HubFeature } from "./dashboard-hub";
import { SetupChecklist, type SetupStep } from "./setup-checklist";
import { posAppUrl } from "@/lib/app-urls";

/**
 * Post-login hub (Phase 9, "after login, users face several options
 * consisting of the available features we have — every feature should
 * have one distinct page of their own"). Replaces the old single-page
 * dashboard that jammed Company Budget Level's forms, an archived
 * per-project section, and Teammates all onto one page. Each feature
 * below now owns its own route:
 *   - Company Budget Level      -> /dashboard/annual-budget
 *   - Accounting                -> /dashboard/accounting
 *   - Point of Sale              -> /dashboard/pos
 *   - Teammates & Settings      -> /dashboard/settings
 * This page is just the entry point: a welcome banner plus one card per
 * feature, each with a one-line description and a light stat teaser so
 * clients can see at a glance which option they need — same free-tier
 * stack, no new services, nothing about the underlying features changed.
 *
 * Phase 23 (user request, verbatim): "Comprehensive Company-Wide Roll up
 * & Per-Project Budgeting (Taken out from the list)" — both cards
 * removed from this hub below. The routes themselves
 * (/dashboard/company-wide, /dashboard/projects) and all of their data
 * are untouched — existing projects and roll-up figures aren't deleted,
 * they're just no longer surfaced as a front-door option. Revert by
 * re-adding the two feature entries below if the user wants them back.
 */
export default async function DashboardPage() {
  const session = await requireSession();
  const { companyId, role } = session.user;
  const currentFiscalYear = String(new Date().getFullYear());

  const company = companyId
    ? (await db.select().from(companies).where(eq(companies.id, companyId)).limit(1))[0]
    : null;

  const summary = companyId
    ? (
        await db
          .select()
          .from(companyWideSummary)
          .where(eq(companyWideSummary.companyId, companyId))
          .orderBy(desc(companyWideSummary.fiscalYear))
          .limit(1)
      )[0]
    : undefined;

  const totalBudgetCents = summary?.totalBudgetCents ?? 0;
  const emergencyAdditionsCents = summary?.emergencyAdditionsYtdCents ?? 0;

  // Spent YTD, straight from the general ledger (Phase 10) — same
  // computation as Company Budget Level's ceiling section, see
  // src/app/dashboard/annual-budget/page.tsx.
  const fiscalYearForSpend = summary?.fiscalYear ?? currentFiscalYear;
  const annualLines = companyId
    ? await db
        .select({ coaAccountId: companyBudgetLines.coaAccountId, accountType: chartOfAccounts.accountType })
        .from(companyBudgetLines)
        .innerJoin(chartOfAccounts, eq(companyBudgetLines.coaAccountId, chartOfAccounts.id))
        .where(and(eq(companyBudgetLines.companyId, companyId), eq(companyBudgetLines.fiscalYear, fiscalYearForSpend)))
    : [];
  const annualLineAccountIds = annualLines.map((l) => l.coaAccountId);
  const annualBalances =
    companyId && annualLineAccountIds.length
      ? await accountBalances(db, {
          companyId,
          accountIds: annualLineAccountIds,
          fromDate: `${fiscalYearForSpend}-01-01`,
          toDate: `${fiscalYearForSpend}-12-31`,
        })
      : new Map<number, { debitCents: number; creditCents: number }>();
  const spentYtdCents = annualLines.reduce((sum, l) => {
    const bal = annualBalances.get(l.coaAccountId);
    return sum + (bal ? signedBalanceCents(l.accountType as AccountType, bal.debitCents, bal.creditCents) : 0);
  }, 0);
  const availableCents = totalBudgetCents + emergencyAdditionsCents - spentYtdCents;

  const teammateCount = companyId
    ? (await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId))).length
    : 0;

  // ---------- Task #129: first-run setup checklist ----------
  // Every step is derived from data that already exists elsewhere in
  // this query — no separate "onboarding progress" row to keep in sync
  // with reality. See setup-checklist.tsx.
  const coaAccountCount = companyId
    ? (await db.select({ id: chartOfAccounts.id }).from(chartOfAccounts).where(eq(chartOfAccounts.companyId, companyId))).length
    : 0;
  const invoiceCount = companyId
    ? (await db.select({ id: invoices.id }).from(invoices).where(eq(invoices.companyId, companyId))).length
    : 0;
  const setupSteps: SetupStep[] = [
    {
      key: "profile",
      label: "Add your company address",
      description: "Shown on every invoice and bill PDF you send out.",
      href: "/dashboard/settings",
      complete: !!company?.address,
    },
    {
      key: "coa",
      label: "Your Chart of Accounts is ready",
      description: "Seeded automatically for you — review or customize it anytime.",
      href: "/dashboard/accounting",
      complete: coaAccountCount > 0,
    },
    {
      key: "teammate",
      label: "Invite your team",
      description: "Bring in an Accountant, Bookkeeper, or Viewer to work alongside you.",
      href: "/dashboard/settings",
      complete: teammateCount > 1,
    },
    {
      key: "invoice",
      label: "Issue your first invoice",
      description: "See the whole flow — from customer to PDF to payment — end to end.",
      href: "/dashboard/accounting",
      complete: invoiceCount > 0,
    },
  ];

  const journalEntryCount = companyId
    ? (
        await db
          .select({ id: journalEntries.id })
          .from(journalEntries)
          .where(and(eq(journalEntries.companyId, companyId), eq(journalEntries.status, "Posted")))
      ).length
    : 0;

  const posOrderCount = companyId
    ? (await db.select({ id: posOrders.id }).from(posOrders).where(and(eq(posOrders.companyId, companyId), eq(posOrders.status, "Completed")))).length
    : 0;

  const features: HubFeature[] = [
    {
      href: "/dashboard/annual-budget",
      key: "companyBudget",
      stat: { kind: "availableFy", year: summary?.fiscalYear ?? currentFiscalYear, amount: formatCents(availableCents) },
    },
    {
      href: "/dashboard/accounting",
      key: "accounting",
      stat: { kind: "count", countKey: "journalEntry", count: journalEntryCount },
    },
    {
      href: posAppUrl("/"),
      key: "pos",
      external: true,
      stat: { kind: "count", countKey: "posOrder", count: posOrderCount },
    },
    {
      href: "/dashboard/settings",
      key: "settings",
      stat: { kind: "count", countKey: "teammate", count: teammateCount },
    },
  ];

  if (role === "Nalara Platform Admin") {
    const clientCompanyCount = (await db.select({ id: companies.id }).from(companies)).length;
    features.unshift({
      href: "/dashboard/platform-admin",
      key: "platformAdmin",
      stat: { kind: "count", countKey: "clientCompany", count: clientCompanyCount },
    });
  }

  const firstName = session.user.name?.trim().split(/\s+/)[0] || session.user.email?.split("@")[0] || "Nalara";

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardHub
        userName={firstName}
        companyName={company?.name ?? null}
        role={role}
        features={features}
      >
        {companyId && <SetupChecklist companyId={companyId} steps={setupSteps} />}
      </DashboardHub>
    </main>
  );
}
