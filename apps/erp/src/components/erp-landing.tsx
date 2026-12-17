"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Boxes,
  FolderKanban,
  Landmark,
  Layers,
  LayoutDashboard,
  Menu,
  Monitor,
  Package,
  Receipt,
  ShoppingCart,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useLanguage } from "@nalara/i18n";
import { CompassLogo, CompassMark } from "@/components/compass-mark";
import { LanguageSwitch } from "@/components/language-switch";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  ERP_LANDING_COPY,
  type ErpCoaKey,
  type ErpFeatureKey,
  type ErpLandingCopy,
  type ErpModuleKey,
} from "./erp-landing-copy";

const FEATURE_ICONS: Record<ErpFeatureKey, LucideIcon> = {
  ledger: BookOpen,
  sales: Receipt,
  inventory: Boxes,
  tax: Landmark,
  budget: Wallet,
  desktop: Monitor,
};

const MODULE_ICONS: Record<ErpModuleKey, LucideIcon> = {
  sales: ShoppingCart,
  purchases: Receipt,
  accounting: BookOpen,
  reports: BarChart3,
  inventory: Package,
  payroll: Users,
  tax: Landmark,
  budgeting: Wallet,
  sync: Layers,
};

const PREVIEW_NAV_ICONS: LucideIcon[] = [LayoutDashboard, BookOpen, Wallet, FolderKanban];

const COA_ORDER: ErpCoaKey[] = ["umum", "jasa", "dagang", "manufaktur", "koperasi"];

/**
 * ERP-owned landing page for erp.nalarafinansial.com.
 *
 * The apex site is the Signal-layer story (cobalt, paper, Instrument
 * Serif). This page is the product itself: Option 24, Fern Mist, Spruce
 * Jade, Sora + IBM Plex Sans, and a literal preview of the workspace.
 * It is served only through the ERP host rewrite; the apex landing stays
 * untouched.
 */
export function ErpLanding() {
  const { lang } = useLanguage();
  const copy = ERP_LANDING_COPY[lang];
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center" aria-label="Nalara ERP">
            <CompassLogo size={30} />
          </Link>

          <nav aria-label={copy.nav.aria} className="ml-6 hidden items-center gap-1 lg:flex">
            {copy.nav.links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-md px-3 py-2 text-[13px] font-medium text-muted-foreground transition-colors duration-[120ms] hover:bg-muted hover:text-foreground"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <LanguageSwitch className="hidden md:inline-flex" />
            <ThemeToggle />
            <Link
              href="/login"
              className="hidden items-center px-3 py-2 text-[13px] font-medium text-foreground transition-colors hover:text-primary md:inline-flex"
            >
              {copy.nav.login}
            </Link>
            <Link
              href="/signup"
              className="hidden h-9 items-center justify-center rounded-md bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary-hover sm:inline-flex"
            >
              {copy.nav.signup}
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? "erp-mobile-menu" : undefined}
              aria-label={menuOpen ? copy.nav.close : copy.nav.menu}
              className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
            >
              {menuOpen ? <X className="size-4" aria-hidden /> : <Menu className="size-4" aria-hidden />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div
            id="erp-mobile-menu"
            className="absolute inset-x-0 top-full z-40 border-b border-border bg-background px-4 pb-5 pt-3 shadow-lg lg:hidden"
          >
            <nav aria-label={copy.nav.aria} className="flex flex-col">
              {copy.nav.links.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-md px-3 py-2.5 text-[14px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <LanguageSwitch />
              <div className="ml-auto flex items-center gap-2">
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-md px-3 text-[13px] font-medium text-foreground hover:bg-muted"
                >
                  {copy.nav.login}
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:bg-primary-hover"
                >
                  {copy.nav.signup}
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <main>
        <Hero copy={copy} />
        <Stats copy={copy} />
        <Features copy={copy} />
        <Workflow copy={copy} />
        <Modules copy={copy} />
        <Accounts copy={copy} />
        <CompanyBridge copy={copy} />
        <FinalCta copy={copy} />
      </main>

      <Footer copy={copy} />
    </div>
  );
}

function Hero({ copy }: { copy: ErpLandingCopy }) {
  return (
    <section className="relative overflow-hidden border-b border-border bg-background">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <svg
          className="absolute -right-48 -top-24 size-[680px] text-primary opacity-[0.07]"
          viewBox="0 0 100 100"
        >
          <path
            d="M 64.08,25.98 A 32,32 0 1 1 35.92,25.98"
            fill="none"
            stroke="currentColor"
            strokeWidth={4.5}
            strokeLinecap="round"
          />
          <path
            d="M 50,16 C 59,32 67,48 67,60 C 67,71 59.5,78 50,78 C 40.5,78 33,71 33,60 C 33,48 41,32 50,16 Z"
            fill="currentColor"
          />
        </svg>
        <div className="absolute inset-x-0 top-0 h-px bg-border" />
      </div>

      <div className="relative mx-auto grid max-w-[1200px] gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:gap-14 lg:px-8 lg:py-24">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">{copy.hero.eyebrow}</p>
          <h1 className="font-heading mt-4 text-balance text-[40px] font-bold leading-[1.04] tracking-[-0.03em] sm:text-[52px] xl:text-[60px]">
            {copy.hero.titleLead}{" "}
            <span className="text-primary">{copy.hero.titleAccent}</span>
          </h1>
          <p className="mt-6 max-w-xl text-[15px] leading-[1.75] text-muted-foreground sm:text-[16px]">
            {copy.hero.body}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/signup"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-[120ms] hover:bg-primary-hover"
            >
              {copy.hero.primaryCta}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              href="/login"
              className="inline-flex h-11 items-center justify-center rounded-md border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors duration-[120ms] hover:bg-muted"
            >
              {copy.hero.secondaryCta}
            </Link>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{copy.hero.note}</p>
        </div>

        <div className="min-w-0">
          <ProductPreview copy={copy.preview} />
        </div>
      </div>
    </section>
  );
}

function ProductPreview({ copy }: { copy: ErpLandingCopy["preview"] }) {
  return (
    <figure
      aria-label={copy.alt}
      className="rounded-xl border border-border bg-card p-1.5 shadow-[0_28px_70px_-38px_rgba(16,28,24,0.42)]"
    >
      <div className="overflow-hidden rounded-[10px] border border-border bg-background" aria-hidden>
        <div className="flex items-center gap-1.5 border-b border-border px-3 py-2">
          <span className="size-2 rounded-full bg-border" />
          <span className="size-2 rounded-full bg-border" />
          <span className="size-2 rounded-full bg-border" />
          <span className="ml-2 truncate text-[9px] text-muted-foreground">erp.nalarafinansial.com</span>
        </div>

        <div className="grid sm:grid-cols-[126px_minmax(0,1fr)]">
          <aside className="hidden flex-col border-r border-border bg-background px-2.5 py-3 sm:flex">
            <div className="flex items-center gap-1.5 px-1">
              <CompassMark size={16} />
              <span className="font-heading text-[11px] font-bold tracking-[-0.01em]">Nalara</span>
            </div>
            <div className="mt-4 flex flex-col gap-0.5">
              {copy.nav.map((label, index) => {
                const Icon = PREVIEW_NAV_ICONS[index] ?? LayoutDashboard;
                const active = index === 0;
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-1.5 rounded px-2 py-1.5 text-[9px] ${
                      active ? "bg-muted font-medium text-primary" : "text-muted-foreground"
                    }`}
                  >
                    <Icon className="size-3" aria-hidden />
                    <span className="truncate">{label}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-auto rounded border border-border bg-card p-2">
              <p className="truncate text-[8px] font-medium text-foreground">{copy.company}</p>
              <p className="mt-0.5 text-[7px] text-muted-foreground">ERP</p>
            </div>
          </aside>

          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
              <p className="truncate text-[9px] text-muted-foreground">
                {copy.company} <span className="mx-1 text-border">/</span>
                <span className="font-medium text-foreground">{copy.section}</span>
              </p>
              <span className="size-4 rounded-full bg-primary text-[7px] font-semibold leading-4 text-center text-primary-foreground">
                R
              </span>
            </div>

            <div className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-heading text-[14px] font-semibold leading-tight">{copy.greeting}</p>
                  <p className="mt-0.5 text-[9px] text-muted-foreground">{copy.subtitle}</p>
                </div>
                <span className="rounded border border-border bg-card px-1.5 py-0.5 text-[8px] text-muted-foreground">
                  {copy.period}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {copy.cards.map((card, index) => (
                  <div
                    key={card.label}
                    className={`rounded-md border border-border bg-card p-2 ${
                      index === 2 ? "col-span-2 sm:col-span-1" : ""
                    }`}
                  >
                    <p className="text-[7.5px] text-muted-foreground">{card.label}</p>
                    <p className="mt-1 text-[10px] font-semibold tabular-nums">{card.value}</p>
                    <p
                      className={`mt-0.5 text-[7.5px] ${
                        card.tone === "positive" ? "text-status-positive-fg" : "text-status-warning-fg"
                      }`}
                    >
                      {card.detail}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-1.5 rounded-md border border-border bg-card p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[8.5px] font-medium">{copy.chartTitle}</p>
                  <div className="flex items-center gap-2 text-[7px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <span className="size-1.5 rounded-full bg-primary" />
                      {copy.legendActual}
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="size-1.5 rounded-full bg-secondary" />
                      {copy.legendForecast}
                    </span>
                  </div>
                </div>
                <div className="mt-2 flex gap-2">
                  <div className="flex h-[72px] flex-col justify-between pb-0.5 text-right text-[6.5px] text-muted-foreground">
                    {copy.chartY.map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <svg viewBox="0 0 280 80" className="h-[72px] w-full" preserveAspectRatio="none">
                      {[0, 20, 40, 60, 80].map((y) => (
                        <line
                          key={y}
                          x1="0"
                          y1={y}
                          x2="280"
                          y2={y}
                          stroke="var(--border)"
                          strokeWidth="0.7"
                        />
                      ))}
                      <path
                        d="M0 64 C22 60 30 50 48 52 C66 54 75 38 94 40 C113 42 122 52 140 44 C158 36 170 22 188 28 C207 34 217 30 234 18 C250 7 264 10 280 4 L280 80 L0 80 Z"
                        fill="var(--primary)"
                        opacity="0.08"
                      />
                      <path
                        d="M0 64 C22 60 30 50 48 52 C66 54 75 38 94 40 C113 42 122 52 140 44 C158 36 170 22 188 28 C207 34 217 30 234 18 C250 7 264 10 280 4"
                        fill="none"
                        stroke="var(--primary)"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M0 68 C22 66 34 58 48 58 C66 58 78 44 94 46 C113 48 124 56 140 48 C158 40 170 28 188 32 C207 38 220 36 234 24 C250 13 264 16 280 10"
                        fill="none"
                        stroke="var(--secondary)"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="mt-1 flex justify-between text-[6.5px] text-muted-foreground">
                      {copy.chartX.map((label) => (
                        <span key={label}>{label}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-1.5 hidden rounded-md border border-border bg-card md:block">
                <div className="flex items-center justify-between border-b border-border px-2.5 py-1.5">
                  <p className="text-[8.5px] font-medium">{copy.tableTitle}</p>
                </div>
                <div className="overflow-hidden">
                  <div className="grid grid-cols-[1.25fr_1.5fr_0.75fr] gap-2 bg-muted px-2.5 py-1 text-[6.5px] text-muted-foreground">
                    {copy.tableColumns.slice(0, 3).map((column) => (
                      <span key={column}>{column}</span>
                    ))}
                  </div>
                  {copy.rows.map((row) => (
                    <div
                      key={row.code}
                      className="grid grid-cols-[1.25fr_1.5fr_0.75fr] items-center gap-2 border-t border-border px-2.5 py-1.5 text-[7px]"
                    >
                      <span className="truncate font-medium">{row.code}</span>
                      <span className="truncate text-muted-foreground">{row.description}</span>
                      <span className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <span className="tabular-nums">{row.amount}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[6.5px] ${
                            row.tone === "warning"
                              ? "bg-status-warning-bg text-status-warning-fg"
                              : "bg-status-positive-bg text-status-positive-fg"
                          }`}
                        >
                          {row.status}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="sr-only">{copy.alt}</figcaption>
    </figure>
  );
}

function Stats({ copy }: { copy: ErpLandingCopy }) {
  return (
    <section className="border-b border-border bg-card">
      <div className="mx-auto grid max-w-[1200px] grid-cols-2 gap-x-6 gap-y-6 px-4 py-8 sm:px-6 md:grid-cols-4 lg:px-8">
        {copy.stats.map((stat) => (
          <div key={stat.label}>
            <p className="font-heading text-[26px] font-bold leading-none tracking-[-0.02em] tabular-nums">
              {stat.value}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function SectionIntro({
  label,
  heading,
  body,
  className,
}: {
  label: string;
  heading: string;
  body: string;
  className?: string;
}) {
  return (
    <div className={`max-w-2xl ${className ?? ""}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">{label}</p>
      <h2 className="font-heading mt-3 text-balance text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[34px]">
        {heading}
      </h2>
      <p className="mt-3 text-[15px] leading-[1.8] text-muted-foreground">{body}</p>
    </div>
  );
}

function Features({ copy }: { copy: ErpLandingCopy }) {
  return (
    <section id="features" className="border-b border-border bg-background scroll-mt-20">
      <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <SectionIntro {...copy.features} />
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {copy.features.items.map((item) => {
            const Icon = FEATURE_ICONS[item.key];
            return (
              <article key={item.key} className="flex flex-col rounded-lg border border-border bg-card p-5">
                <span className="flex size-9 items-center justify-center rounded-md bg-muted text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <h3 className="font-heading mt-5 text-[16px] font-semibold leading-snug">{item.title}</h3>
                <p className="mt-2 flex-1 text-[13.5px] leading-[1.7] text-muted-foreground">{item.body}</p>
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Workflow({ copy }: { copy: ErpLandingCopy }) {
  return (
    <section id="workflow" className="border-b border-border bg-muted scroll-mt-20">
      <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <SectionIntro {...copy.workflow} />
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {copy.workflow.steps.map((step) => (
            <li key={step.number} className="rounded-lg border border-border bg-card p-5">
              <span className="font-heading text-[28px] font-bold leading-none tracking-[-0.02em] text-primary/45">
                {step.number}
              </span>
              <h3 className="font-heading mt-5 text-[17px] font-semibold">{step.title}</h3>
              <p className="mt-2 text-[13.5px] leading-[1.7] text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Modules({ copy }: { copy: ErpLandingCopy }) {
  return (
    <section id="modules" className="border-b border-border bg-background scroll-mt-20">
      <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <SectionIntro {...copy.modules} />
        <div className="mt-10 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {copy.modules.items.map((item) => {
            const Icon = MODULE_ICONS[item.key];
            return (
              <div key={item.key} className="flex gap-3 bg-card p-5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="font-heading text-[15px] font-semibold">{item.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-[1.65] text-muted-foreground">{item.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Accounts({ copy }: { copy: ErpLandingCopy }) {
  const sorted = [...copy.accounts.items].sort((a, b) => COA_ORDER.indexOf(a.key) - COA_ORDER.indexOf(b.key));
  return (
    <section id="accounts" className="border-b border-border bg-muted scroll-mt-20">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8 lg:py-24">
        <SectionIntro {...copy.accounts} />
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          {sorted.map((item, index) => (
            <div key={item.key} className="flex items-start gap-4 border-b border-border p-4 last:border-b-0">
              <span className="font-heading mt-0.5 w-6 shrink-0 text-[12px] font-semibold tabular-nums text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0">
                <h3 className="font-heading text-[15px] font-semibold">{item.title}</h3>
                <p className="mt-1 text-[13px] leading-[1.65] text-muted-foreground">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function CompanyBridge({ copy }: { copy: ErpLandingCopy }) {
  return (
    <section className="border-b border-border bg-background">
      <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-6 sm:p-8 lg:p-10">
          <svg
            className="pointer-events-none absolute -bottom-32 -right-24 size-[360px] text-primary opacity-[0.06]"
            viewBox="0 0 100 100"
            aria-hidden
          >
            <path
              d="M 64.08,25.98 A 32,32 0 1 1 35.92,25.98"
              fill="none"
              stroke="currentColor"
              strokeWidth={5}
              strokeLinecap="round"
            />
          </svg>
          <div className="relative max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">{copy.company.label}</p>
            <h2 className="font-heading mt-3 text-balance text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[31px]">
              {copy.company.heading}
            </h2>
            <p className="mt-3 text-[15px] leading-[1.8] text-muted-foreground">{copy.company.body}</p>
            <a
              href={copy.company.href}
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:text-primary-hover"
            >
              {copy.company.cta}
              <ArrowUpRight className="size-4" aria-hidden />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function FinalCta({ copy }: { copy: ErpLandingCopy }) {
  return (
    <section className="bg-primary text-primary-foreground">
      <div className="mx-auto flex max-w-[1200px] flex-col items-start gap-8 px-4 py-16 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <h2 className="font-heading text-balance text-[30px] font-semibold leading-[1.12] tracking-[-0.02em] sm:text-[38px]">
            {copy.cta.heading}
          </h2>
          <p className="mt-3 text-[15px] leading-[1.7] text-primary-foreground/80">{copy.cta.body}</p>
          <p className="mt-3 text-xs text-primary-foreground/65">{copy.cta.note}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <Link
            href="/signup"
            className="inline-flex h-11 items-center justify-center rounded-md bg-background px-5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            {copy.cta.primary}
          </Link>
          <Link
            href="/login"
            className="inline-flex h-11 items-center justify-center rounded-md border border-primary-foreground/35 px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-foreground/10"
          >
            {copy.cta.secondary}
          </Link>
        </div>
      </div>
    </section>
  );
}

function Footer({ copy }: { copy: ErpLandingCopy }) {
  return (
    <footer className="bg-background">
      <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-10 lg:flex-row lg:justify-between">
          <div className="max-w-sm">
            <CompassLogo size={30} />
            <p className="mt-4 text-[13px] leading-[1.75] text-muted-foreground">{copy.footer.tagline}</p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {copy.footer.columns.map((column) => (
              <div key={column.title}>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {column.title}
                </p>
                <ul className="mt-3 flex flex-col gap-2">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      {link.href.startsWith("http") ? (
                        <a
                          href={link.href}
                          className="text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <Link
                          href={link.href}
                          className="text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-10 flex flex-col justify-between gap-2 border-t border-border pt-5 text-[11px] text-muted-foreground sm:flex-row">
          <p>{copy.footer.rights}</p>
          <p>{copy.footer.builtIn}</p>
        </div>
      </div>
    </footer>
  );
}
