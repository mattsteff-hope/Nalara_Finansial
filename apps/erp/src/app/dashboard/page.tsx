import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@nalara/db";
import {
  chartOfAccounts,
  companies,
  companyBudgetLines,
  companyWideSummary,
  invoices,
  journalEntries,
  journalEntryLines,
  posOrders,
  users,
} from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import type { AccountType } from "@nalara/accounting-core";
import { accountBalances, signedBalanceCents } from "@nalara/accounting-core";
import { formatCents } from "@nalara/accounting-core";
import { DashboardHub, type DeskData, type DeskJournal, type HubFeature } from "./dashboard-hub";
import { SetupChecklist, type SetupStep } from "./setup-checklist";
import { posAppUrl } from "@/lib/app-urls";
import { getServerI18n } from "@/lib/lang-server";
import { loadFinancialStatements } from "@/lib/financial-statements";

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
  const { t } = await getServerI18n();
  const now = new Date();
  const jakartaDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [jakartaYear, jakartaMonth, jakartaDay] = jakartaDate.split("-").map(Number);
  const currentFiscalYear = String(jakartaYear);
  const monthlyActivity = Array.from({ length: 6 }, (_, index) => {
    const month = new Date(Date.UTC(jakartaYear, jakartaMonth - 1 - (5 - index), 1));
    return { month: month.toISOString().slice(0, 7), count: 0 };
  });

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
  const statements = companyId ? await loadFinancialStatements(companyId, fiscalYearForSpend) : null;
  const revenueCents = statements?.revenueRows.reduce((sum, row) => sum + row.amountCents, 0) ?? 0;
  const expenseCents = statements?.expenseRows.reduce((sum, row) => sum + row.amountCents, 0) ?? 0;
  const netIncomeCents = statements?.netIncomeCents ?? 0;

  const teammateCount = companyId
    ? (await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId))).length
    : 0;

  // ---------- Task #129: first-run setup checklist ----------
  // Every step is derived from data that already exists elsewhere in
  // this query — no separate "onboarding progress" row to keep in sync
  // with reality. See setup-checklist.tsx.
  const coaAccounts = companyId
    ? await db
        .select({ id: chartOfAccounts.id, code: chartOfAccounts.code, nameEn: chartOfAccounts.nameEn, nameId: chartOfAccounts.nameId })
        .from(chartOfAccounts)
        .where(eq(chartOfAccounts.companyId, companyId))
    : [];
  const coaAccountCount = coaAccounts.length;
  const invoiceCount = companyId
    ? (await db.select({ id: invoices.id }).from(invoices).where(eq(invoices.companyId, companyId))).length
    : 0;
  const setupSteps: SetupStep[] = [
    {
      key: "profile",
      label: t("setup.step.profile.label"),
      description: t("setup.step.profile.desc"),
      href: "/dashboard/settings",
      complete: !!company?.address,
    },
    {
      key: "coa",
      label: t("setup.step.coa.label"),
      description: t("setup.step.coa.desc"),
      href: "/dashboard/accounting",
      complete: coaAccountCount > 0,
    },
    {
      key: "teammate",
      label: t("setup.step.teammate.label"),
      description: t("setup.step.teammate.desc"),
      href: "/dashboard/settings",
      complete: teammateCount > 1,
    },
    {
      key: "invoice",
      label: t("setup.step.invoice.label"),
      description: t("setup.step.invoice.desc"),
      href: "/dashboard/accounting#invoices",
      complete: invoiceCount > 0,
    },
  ];
  const setupDone = setupSteps.filter((step) => step.complete).length;

  const postedJournalEntries = companyId
    ? await db
        .select({ id: journalEntries.id, entryDate: journalEntries.entryDate })
        .from(journalEntries)
        .where(and(eq(journalEntries.companyId, companyId), eq(journalEntries.status, "Posted")))
    : [];
  const journalEntryCount = postedJournalEntries.length;
  for (const entry of postedJournalEntries) {
    const month = monthlyActivity.find((item) => item.month === String(entry.entryDate).slice(0, 7));
    if (month) month.count += 1;
  }
  const thisMonthJournalCount = postedJournalEntries.filter(
    (entry) => String(entry.entryDate).slice(0, 7) === monthlyActivity[monthlyActivity.length - 1]?.month,
  ).length;

  const openInvoiceRows = companyId
    ? await db
        .select({ dueDate: invoices.dueDate })
        .from(invoices)
        .where(and(eq(invoices.companyId, companyId), inArray(invoices.status, ["Unpaid", "PartiallyPaid"])))
    : [];
  const openInvoiceCount = openInvoiceRows.length;
  const overdueInvoiceCount = openInvoiceRows.filter((invoice) => invoice.dueDate < jakartaDate).length;

  const recentRaw = companyId
    ? await db
        .select({
          id: journalEntries.id,
          entryDate: journalEntries.entryDate,
          memo: journalEntries.memo,
          source: journalEntries.source,
          status: journalEntries.status,
        })
        .from(journalEntries)
        .where(and(eq(journalEntries.companyId, companyId), eq(journalEntries.status, "Posted")))
        .orderBy(desc(journalEntries.entryDate), desc(journalEntries.id))
        .limit(4)
    : [];
  const recentEntryIds = recentRaw.map((entry) => entry.id);
  const recentLines = recentEntryIds.length
    ? await db
        .select({
          journalEntryId: journalEntryLines.journalEntryId,
          coaAccountId: journalEntryLines.coaAccountId,
          debitCents: journalEntryLines.debitCents,
          creditCents: journalEntryLines.creditCents,
          memo: journalEntryLines.memo,
        })
        .from(journalEntryLines)
        .where(inArray(journalEntryLines.journalEntryId, recentEntryIds))
        .orderBy(journalEntryLines.sortOrder)
    : [];
  const coaAccountById = new Map(coaAccounts.map((account) => [account.id, account]));
  const recentEntries: DeskJournal[] = recentRaw.map((entry) => {
    const lines = recentLines
      .filter((line) => line.journalEntryId === entry.id)
      .map((line) => {
        const account = coaAccountById.get(line.coaAccountId);
        return {
          code: account?.code ?? "?",
          nameEn: account?.nameEn ?? "Unknown account",
          nameId: account?.nameId ?? "Akun tidak dikenal",
          debitCents: line.debitCents,
          creditCents: line.creditCents,
          memo: line.memo,
        };
      });
    return {
      ...entry,
      lines,
      totalCents: lines.reduce((sum, line) => sum + line.debitCents, 0),
    };
  });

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
  const desk: DeskData = {
    todayIso: jakartaDate,
    todayDay: String(jakartaDay),
    todayYear: String(jakartaYear),
    fiscalYear: fiscalYearForSpend,
    netIncomeCents,
    revenueCents,
    expenseCents,
    totalBudgetCents,
    spentYtdCents,
    availableCents,
    openInvoiceCount,
    overdueInvoiceCount,
    journalEntryCount,
    thisMonthJournalCount,
    monthlyActivity,
    recentEntries,
    setupDone,
    setupTotal: setupSteps.length,
  };

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardHub
        userName={firstName}
        companyName={company?.name ?? null}
        role={role}
        features={features}
        desk={desk}
      >
        {companyId && <SetupChecklist companyId={companyId} steps={setupSteps} />}
      </DashboardHub>
    </main>
  );
}
