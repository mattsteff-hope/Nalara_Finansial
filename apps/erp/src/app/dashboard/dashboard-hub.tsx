"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowUpRight,
  BookOpen,
  Clock3,
  FileText,
  LayoutDashboard,
  PiggyBank,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  Store,
  TrendingUp,
} from "lucide-react";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { SideDrawer } from "@/components/side-drawer";
import { RecentDrafts } from "@/components/recent-drafts";

export type HubStat =
  | { kind: "availableFy"; year: string; amount: string }
  | { kind: "count"; countKey: "journalEntry" | "posOrder" | "teammate" | "clientCompany"; count: number };

export type HubFeature = {
  href: string;
  key: "companyBudget" | "accounting" | "pos" | "settings" | "platformAdmin";
  stat: HubStat;
  /** POS is a sibling app and opens in a new tab. */
  external?: boolean;
};

export type DeskLine = {
  code: string;
  nameEn: string;
  nameId: string;
  debitCents: number;
  creditCents: number;
  memo: string | null;
};

export type DeskJournal = {
  id: number;
  entryDate: string;
  memo: string;
  source: string;
  status: string;
  totalCents: number;
  lines: DeskLine[];
};

export type DeskData = {
  todayIso: string;
  todayDay: string;
  todayYear: string;
  fiscalYear: string;
  netIncomeCents: number;
  revenueCents: number;
  expenseCents: number;
  totalBudgetCents: number;
  spentYtdCents: number;
  availableCents: number;
  openInvoiceCount: number;
  overdueInvoiceCount: number;
  journalEntryCount: number;
  thisMonthJournalCount: number;
  monthlyActivity: { month: string; count: number }[];
  recentEntries: DeskJournal[];
  setupDone: number;
  setupTotal: number;
};

const FEATURE_ICONS: Record<HubFeature["key"], LucideIcon> = {
  companyBudget: PiggyBank,
  accounting: BookOpen,
  pos: Store,
  settings: Settings,
  platformAdmin: ShieldCheck,
};

const SOURCE_KEYS: Record<string, string> = {
  manual: "je.source.manual",
  "quick-spend": "je.source.quickSpend",
  reversal: "je.source.reversal",
};

function localeFor(lang: string) {
  return lang === "id" ? "id-ID" : "en-US";
}

function formatEntryDate(value: string, lang: string) {
  return new Intl.DateTimeFormat(localeFor(lang), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function formatShortMonth(month: string, lang: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(localeFor(lang), { month: "short" }).format(new Date(year, (monthNumber ?? 1) - 1, 1));
}

/**
 * The Signature Nalara operational overview.
 *
 * The desk is deliberately arranged around attention rather than a flat grid
 * of modules: a welcome tile, four at-a-glance numbers, a six-month posting
 * rhythm, a small "what needs a look" list, recent journals and workspace
 * shortcuts. Journal rows open a contextual side sheet so the dashboard
 * never has to become a crowded table.
 */
export function DashboardHub({
  userName,
  companyName,
  role,
  features,
  desk,
  children,
}: {
  userName: string;
  companyName: string | null;
  role: string;
  features: HubFeature[];
  desk: DeskData;
  /** Rendered between the hero and the bento — the setup checklist's slot. */
  children?: ReactNode;
}) {
  const { t, tCount, roleLabel, lang } = useLanguage();
  const [selectedJournal, setSelectedJournal] = useState<DeskJournal | null>(null);

  const todayDate = new Date(`${desk.todayIso}T00:00:00`);
  const todayLabel = new Intl.DateTimeFormat(localeFor(lang), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(todayDate);
  const todayMonth = new Intl.DateTimeFormat(localeFor(lang), { month: "short" }).format(todayDate);
  const companyLine = companyName ? `${companyName} · ${roleLabel(role)}` : roleLabel(role);
  const spendPercent =
    desk.totalBudgetCents > 0 ? Math.min(100, Math.max(0, Math.round((desk.spentYtdCents / desk.totalBudgetCents) * 100))) : null;
  const maxJournalCount = Math.max(1, ...desk.monthlyActivity.map((month) => month.count));
  const sixMonthTotal = desk.monthlyActivity.reduce((sum, month) => sum + month.count, 0);

  function statText(stat: HubStat): string {
    if (stat.kind === "availableFy") return t("hub.stat.availableFy", { year: stat.year, amount: stat.amount });
    return tCount(`hub.stat.${stat.countKey}`, stat.count);
  }

  const attention = [
    ...(desk.overdueInvoiceCount > 0
      ? [
          {
            key: "overdue",
            title: t("desk.attention.overdue", { count: desk.overdueInvoiceCount }),
            hint: t("desk.attention.overdueHint"),
            href: "/dashboard/accounting",
            tone: "warning" as const,
          },
        ]
      : []),
    ...(desk.openInvoiceCount > 0
      ? [
          {
            key: "openInvoices",
            title: t("desk.attention.openInvoices", { count: desk.openInvoiceCount }),
            hint: t("desk.attention.openInvoicesHint"),
            href: "/dashboard/accounting",
            tone: "neutral" as const,
          },
        ]
      : []),
    ...(desk.setupTotal > 0 && desk.setupDone < desk.setupTotal
      ? [
          {
            key: "setup",
            title: t("desk.attention.setup", { done: desk.setupDone, total: desk.setupTotal }),
            hint: t("desk.attention.setupHint"),
            href: "/dashboard/settings",
            tone: "neutral" as const,
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="flex flex-col gap-5">
        <section className="desk-card desk-hero desk-reveal p-5 sm:p-8">
          <div className="flex flex-col gap-8 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-2xl">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
                <span className="mr-2 inline-flex items-center gap-1.5 align-middle" aria-hidden>
                  <span className="size-2 rounded-full bg-primary" />
                  <span className="size-2 rounded-[2px] bg-secondary" />
                  <span className="h-0 w-0 border-x-[4px] border-x-transparent border-b-[7px] border-b-[#c8a45c]" />
                </span>
                {t("desk.eyebrow")} <span className="text-muted-foreground">/</span>{" "}
                <span className="normal-case tracking-normal text-muted-foreground">{companyLine}</span>
              </p>
              <h1 className="mt-3 max-w-xl font-heading text-4xl font-medium leading-[1.01] tracking-[-0.035em] sm:text-5xl">
                <span className="block">{t("desk.greetingLead")}</span>
                <em className="font-normal not-italic text-primary">{userName}.</em>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                {t("desk.heroDescription")}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link
                  href="/dashboard/accounting"
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-[0_18px_30px_-20px_var(--primary)] transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-primary-hover"
                >
                  <Plus className="size-4" aria-hidden />
                  {t("desk.quickJournal")}
                </Link>
                <Link
                  href="/dashboard/accounting#invoices"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-border/80 bg-background/45 px-4 text-sm font-medium text-foreground backdrop-blur-sm transition-colors hover:bg-muted"
                >
                  <ReceiptText className="size-4 text-primary" aria-hidden />
                  {t("desk.quickInvoice")}
                </Link>
                <Link
                  href="/dashboard/annual-budget"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-border/80 bg-background/45 px-4 text-sm font-medium text-foreground backdrop-blur-sm transition-colors hover:bg-muted"
                >
                  <PiggyBank className="size-4 text-primary" aria-hidden />
                  {t("desk.quickBudget")}
                </Link>
              </div>
            </div>

            <div className="flex shrink-0 items-stretch gap-4">
              <div className="flex min-w-[92px] flex-col items-center justify-center rounded-[1.2rem] border border-border/70 bg-background/55 px-4 py-3 text-center backdrop-blur-sm">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {todayMonth}
                </p>
                <p className="mt-0.5 font-heading text-4xl leading-none tracking-[-0.04em]">{desk.todayDay}</p>
                <p className="mt-1 text-[10px] tabular-nums text-muted-foreground">{desk.todayYear}</p>
              </div>
              <div className="hidden max-w-[230px] flex-col justify-center sm:flex">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {t("desk.today")}
                </p>
                <p className="mt-1 text-sm font-medium leading-snug">{todayLabel}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {t("desk.todaySummary", {
                    open: desk.openInvoiceCount,
                    overdue: desk.overdueInvoiceCount,
                  })}
                </p>
              </div>
            </div>
          </div>
        </section>

        <RecentDrafts />

        {children}

        <div className="desk-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="desk-card desk-card-interactive flex min-h-[166px] flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                {t("desk.kpi.netIncome", { year: desk.fiscalYear })}
              </p>
              <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                <TrendingUp className="size-4" aria-hidden />
              </span>
            </div>
            <p className="font-heading text-2xl font-semibold tracking-[-0.03em] tabular-nums">
              {formatCents(desk.netIncomeCents)}
            </p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {t("desk.kpi.revenue", { amount: formatCents(desk.revenueCents) })} ·{" "}
              {t("desk.kpi.expense", { amount: formatCents(desk.expenseCents) })}
            </p>
          </article>

          <article className="desk-card desk-card-interactive flex min-h-[166px] flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                {t("desk.kpi.remainingBudget")}
              </p>
              <span className="flex size-8 items-center justify-center rounded-full bg-secondary/15 text-secondary">
                <PiggyBank className="size-4" aria-hidden />
              </span>
            </div>
            <p className="font-heading text-2xl font-semibold tracking-[-0.03em] tabular-nums">
              {formatCents(desk.availableCents)}
            </p>
            {spendPercent !== null ? (
              <div className="flex flex-col gap-1.5">
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
                    style={{ width: `${spendPercent}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {t("desk.kpi.spent", {
                    percent: spendPercent,
                    total: formatCents(desk.totalBudgetCents),
                  })}
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">{t("desk.kpi.noBudget")}</p>
            )}
          </article>

          <article className="desk-card desk-card-interactive flex min-h-[166px] flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                {t("desk.kpi.openInvoices")}
              </p>
              <span
                className={`flex size-8 items-center justify-center rounded-full ${
                  desk.overdueInvoiceCount > 0 ? "bg-status-warning-bg text-status-warning-fg" : "bg-primary/10 text-primary"
                }`}
              >
                <ReceiptText className="size-4" aria-hidden />
              </span>
            </div>
            <p className="font-heading text-3xl font-semibold tracking-[-0.04em] tabular-nums">{desk.openInvoiceCount}</p>
            <p
              className={`text-[11px] ${
                desk.overdueInvoiceCount > 0 ? "font-medium text-status-warning-fg" : "text-muted-foreground"
              }`}
            >
              {desk.overdueInvoiceCount > 0
                ? t("desk.kpi.overdue", { count: desk.overdueInvoiceCount })
                : t("desk.kpi.allPaid")}
            </p>
          </article>

          <article className="desk-card desk-card-interactive flex min-h-[166px] flex-col justify-between p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                {t("desk.kpi.journalPosted")}
              </p>
              <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                <BookOpen className="size-4" aria-hidden />
              </span>
            </div>
            <p className="font-heading text-3xl font-semibold tracking-[-0.04em] tabular-nums">{desk.journalEntryCount}</p>
            <p className="text-[11px] text-muted-foreground">
              {t("desk.kpi.thisMonth", { count: desk.thisMonthJournalCount })}
            </p>
          </article>
        </div>

        <div className="grid gap-4 xl:grid-cols-12">
          <section className="desk-card p-5 sm:p-6 xl:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">{t("desk.rhythm.title")}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("desk.rhythm.description")}</p>
              </div>
              <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-medium text-muted-foreground">
                {t("desk.rhythm.total", { count: sixMonthTotal })}
              </span>
            </div>
            {sixMonthTotal > 0 ? (
              <div
                className="mt-6 flex h-40 items-stretch gap-2 sm:gap-4"
                role="img"
                aria-label={desk.monthlyActivity
                  .map((month) => `${formatShortMonth(month.month, lang)}: ${month.count}`)
                  .join(", ")}
              >
                {desk.monthlyActivity.map((month, index) => {
                  const heightPercent = month.count > 0 ? Math.max(10, Math.round((month.count / maxJournalCount) * 100)) : 4;
                  return (
                    <div key={month.month} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                      <span className="text-[10px] tabular-nums text-muted-foreground">{month.count}</span>
                      <div className="flex h-28 w-full items-end justify-center">
                        <div
                          className="desk-bar desk-chart-bar w-full max-w-9 rounded-t-[10px]"
                          style={{ height: `${heightPercent}%`, animationDelay: `${index * 60}ms` }}
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground">{formatShortMonth(month.month, lang)}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5 flex h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-muted/20 text-center">
                <BookOpen className="size-5 text-primary/70" aria-hidden />
                <p className="mt-2 max-w-[250px] text-sm text-muted-foreground">{t("desk.rhythm.empty")}</p>
              </div>
            )}
          </section>

          <section className="desk-card p-5 sm:p-6 xl:col-span-5">
            <div>
              <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">{t("desk.attention.title")}</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("desk.attention.description")}</p>
            </div>
            {attention.length === 0 ? (
              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-status-positive-fg/20 bg-status-positive-bg/70 p-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card/60 text-status-positive-fg">
                  <Clock3 className="size-4" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-medium text-status-positive-fg">{t("desk.attention.allClear")}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t("desk.attention.allClearHint")}</p>
                </div>
              </div>
            ) : (
              <ul className="mt-4 flex flex-col gap-2">
                {attention.map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      className="group flex items-start gap-3 rounded-2xl border border-border/60 p-3 transition-colors hover:border-primary/30 hover:bg-muted/40"
                    >
                      <span
                        className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${
                          item.tone === "warning"
                            ? "bg-status-warning-bg text-status-warning-fg"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {item.tone === "warning" ? (
                          <ReceiptText className="size-4" aria-hidden />
                        ) : item.key === "setup" ? (
                          <Settings className="size-4" aria-hidden />
                        ) : (
                          <FileText className="size-4" aria-hidden />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{item.title}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{item.hint}</span>
                      </span>
                      <ArrowUpRight
                        className="mt-1 size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="grid gap-4 xl:grid-cols-12">
          <section className="desk-card p-5 sm:p-6 xl:col-span-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">{t("desk.recent.title")}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("desk.recent.description")}</p>
              </div>
              <Link
                href="/dashboard/accounting"
                className="shrink-0 text-xs font-medium text-primary underline-offset-4 transition-colors hover:underline"
              >
                {t("desk.recent.viewAll")}
              </Link>
            </div>
            {desk.recentEntries.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-border/80 p-5 text-center">
                <p className="text-sm text-muted-foreground">{t("desk.recent.empty")}</p>
                <Link href="/dashboard/accounting" className="mt-2 inline-flex text-xs font-medium text-primary hover:underline">
                  {t("desk.quickJournal")}
                </Link>
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-1">
                {desk.recentEntries.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedJournal(entry)}
                    className="group flex w-full items-center gap-3 rounded-2xl px-2.5 py-3 text-left transition-colors hover:bg-muted/50"
                  >
                    <span className="flex size-10 shrink-0 flex-col items-center justify-center rounded-xl bg-muted/70 text-center">
                      <span className="font-heading text-base font-semibold leading-none">{Number(entry.entryDate.slice(-2))}</span>
                      <span className="mt-0.5 text-[9px] uppercase tracking-wide text-muted-foreground">
                        {formatShortMonth(entry.entryDate.slice(0, 7), lang)}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{entry.memo}</span>
                      <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                        {SOURCE_KEYS[entry.source] ? t(SOURCE_KEYS[entry.source]) : entry.source} ·{" "}
                        {t("desk.recent.lines", { count: entry.lines.length })} · #{entry.id}
                      </span>
                    </span>
                    <span className="hidden text-right sm:block">
                      <span className="block text-sm font-medium tabular-nums">{formatCents(entry.totalCents)}</span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">{formatEntryDate(entry.entryDate, lang)}</span>
                    </span>
                    <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="desk-card p-5 sm:p-6 xl:col-span-5">
            <div>
              <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">{t("desk.workspace.title")}</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("desk.workspace.description")}</p>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {features.map((feature) => {
                const Icon = FEATURE_ICONS[feature.key] ?? LayoutDashboard;
                const className =
                  "group flex min-h-[108px] flex-col justify-between rounded-2xl border border-border/65 bg-background/35 p-3 transition-[border-color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-muted/40";
                const body = (
                  <>
                    <span className="flex items-center justify-between text-primary">
                      <span className="flex size-8 items-center justify-center rounded-full bg-primary/10">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <ArrowUpRight className="size-3.5 opacity-50 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-sm font-medium leading-tight">{t(`hub.${feature.key}.title`)}</span>
                      <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">{statText(feature.stat)}</span>
                    </span>
                  </>
                );
                return feature.external ? (
                  <a
                    key={feature.href}
                    href={feature.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={className}
                  >
                    {body}
                  </a>
                ) : (
                  <Link key={feature.href} href={feature.href} className={className}>
                    {body}
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      <SideDrawer
        open={selectedJournal !== null}
        onClose={() => setSelectedJournal(null)}
        eyebrow={selectedJournal ? t("desk.drawer.eyebrow", { id: selectedJournal.id }) : undefined}
        title={selectedJournal?.memo ?? ""}
        description={
          selectedJournal
            ? `${formatEntryDate(selectedJournal.entryDate, lang)} · ${formatCents(selectedJournal.totalCents)}`
            : undefined
        }
        closeLabel={t("journalList.close")}
        footer={
          <Link
            href="/dashboard/accounting"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            {t("desk.recent.viewAll")}
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        }
      >
        {selectedJournal && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-muted-foreground">
                {SOURCE_KEYS[selectedJournal.source] ? t(SOURCE_KEYS[selectedJournal.source]) : selectedJournal.source}
              </span>
              <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-muted-foreground">
                {t("desk.recent.lines", { count: selectedJournal.lines.length })}
              </span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-border/70">
              <div className="grid grid-cols-[minmax(0,1fr)_90px_90px] gap-2 bg-muted/50 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                <span>{t("je.account")}</span>
                <span className="text-right">{t("je.debit")}</span>
                <span className="text-right">{t("je.credit")}</span>
              </div>
              {selectedJournal.lines.map((line, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[minmax(0,1fr)_90px_90px] gap-2 border-t border-border/50 px-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      <span className="mr-1.5 text-xs tabular-nums text-muted-foreground">{line.code}</span>
                      {lang === "id" ? line.nameId : line.nameEn}
                    </p>
                    {line.memo && <p className="mt-0.5 truncate text-[11px] italic text-muted-foreground">{line.memo}</p>}
                  </div>
                  <span className="text-right tabular-nums">
                    {line.debitCents > 0 ? formatCents(line.debitCents) : "—"}
                  </span>
                  <span className="text-right tabular-nums">
                    {line.creditCents > 0 ? formatCents(line.creditCents) : "—"}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{t("desk.drawer.hint")}</p>
          </div>
        )}
      </SideDrawer>
    </>
  );
}
