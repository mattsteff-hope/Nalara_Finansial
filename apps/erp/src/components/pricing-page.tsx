"use client";

import Link from "next/link";
import { ArrowRight, Check, Clock3, Minus } from "lucide-react";
import { useLanguage } from "@nalara/i18n";
import { CompassLogo } from "@/components/compass-mark";
import { LanguageSwitch } from "@/components/language-switch";
import { ThemeToggle } from "@/components/theme-toggle";
import { PLAN_CATALOG } from "@/lib/billing/plans";
import { formatIdrCents } from "@/lib/billing/price-format";
import { PRICING_COPY, type PricingCopy } from "./pricing-copy";

function PlanPrice({ cents, plan }: { cents: number | null; plan: Pick<PricingCopy["plans"], "perMonth" | "excludesPpn"> }) {
  const { lang } = useLanguage();
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-heading text-4xl font-bold tracking-[-0.02em]">
          {cents === null ? "-" : formatIdrCents(cents, lang)}
        </span>
        <span className="text-sm text-muted-foreground">{plan.perMonth}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{plan.excludesPpn}</p>
    </div>
  );
}

function PlanCard({
  name,
  copy,
  plan,
  growth,
}: {
  name: string;
  copy: PricingCopy;
  plan: (typeof PLAN_CATALOG)["starter"] | (typeof PLAN_CATALOG)["growth"];
  growth: boolean;
}) {
  return (
    <article
      className={`flex h-full flex-col rounded-2xl border bg-card p-6 shadow-sm ${
        growth ? "border-primary/45 shadow-primary/5" : "border-border"
      }`}
    >
      <header className="relative">
        {growth ? (
          <span className="mb-4 inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">
            {copy.plans.growthBadge}
          </span>
        ) : null}
        <h3 className="font-heading text-2xl font-bold tracking-[-0.01em]">{name}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {growth ? copy.plans.growthTagline : copy.plans.starterTagline}
        </p>
        <PlanPrice cents={plan.monthlyPriceCents} plan={copy.plans} />
      </header>

      {growth ? (
        <div className="mt-6 rounded-xl border border-border bg-muted/30 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            {copy.plans.fairUseTitle}
          </p>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm leading-relaxed">
            {copy.plans.fairUseItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-6 flex flex-col gap-2.5 text-sm">
        {growth ? (
          <>
            <p className="font-medium">{copy.plans.growthLead}</p>
            <ul className="flex flex-col gap-2.5">
              {copy.plans.growthFeatures.map((feature) => (
                <li key={feature} className="flex gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <ul className="flex flex-col gap-2.5">
              {copy.plans.starterFeatures.map((feature) => (
                <li key={feature} className="flex gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex gap-2.5 text-muted-foreground">
              <Minus className="mt-0.5 size-4 shrink-0" strokeWidth={2.2} aria-hidden />
              <span>{copy.plans.starterExcluded}</span>
            </p>
          </>
        )}
      </div>

      <div className="mt-auto pt-8">
        <Link
          href="/signup"
          className={`inline-flex h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-semibold transition-colors ${
            growth
              ? "bg-primary text-primary-foreground hover:bg-primary-hover"
              : "border border-border bg-background text-foreground hover:bg-muted"
          }`}
        >
          {copy.plans.cardCta}
        </Link>
      </div>
    </article>
  );
}

export function PricingPage() {
  const { lang } = useLanguage();
  const copy = PRICING_COPY[lang];
  const year = new Date().getFullYear();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link href="/" className="inline-flex items-center gap-2.5" aria-label="Nalara Finansial">
            <CompassLogo variant="primary" size={30} />
            <span className="font-heading hidden text-base font-bold tracking-[-0.01em] sm:inline">Nalara ERP</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitch />
            <ThemeToggle />
            <Link
              href="/login"
              className="hidden px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
            >
              {copy.nav.signIn}
            </Link>
            <Link
              href="/signup"
              className="inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              {copy.nav.startTrial}
            </Link>
          </div>
        </div>
      </header>

      <section className="border-b border-border bg-background">
        <div className="mx-auto max-w-5xl px-5 pb-14 pt-16 text-center sm:px-8 sm:pb-16 sm:pt-24">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{copy.hero.eyebrow}</p>
          <h1 className="font-heading mx-auto mt-4 max-w-4xl text-4xl font-bold leading-[1.08] tracking-[-0.02em] sm:text-5xl">
            {copy.hero.title}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground">{copy.hero.body}</p>
          <div className="mt-8 flex justify-center">
            <Link
              href="/signup"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              {copy.hero.cta}
              <ArrowRight className="size-4" strokeWidth={2.2} aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-5 pt-8 sm:px-8">
        <div className="flex gap-3 rounded-xl border border-border bg-muted/35 p-4 text-sm leading-relaxed text-muted-foreground">
          <Clock3 className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2} aria-hidden />
          <p>{copy.hero.billingNotice}</p>
        </div>
      </div>

      <section className="mx-auto max-w-5xl px-5 py-14 sm:px-8" aria-labelledby="pricing-plans-heading">
        <h2 id="pricing-plans-heading" className="font-heading text-3xl font-bold tracking-[-0.02em]">
          {copy.plans.heading}
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">{copy.plans.intro}</p>
        <div className="mt-9 grid gap-6 md:grid-cols-2">
          <PlanCard name="Starter" copy={copy} plan={PLAN_CATALOG.starter} growth={false} />
          <PlanCard name="Growth" copy={copy} plan={PLAN_CATALOG.growth} growth />
        </div>
        <p className="mt-5 text-center text-xs leading-relaxed text-muted-foreground">{copy.plans.plansNote}</p>
      </section>

      <section className="border-y border-border bg-muted/20 py-14" aria-labelledby="pricing-capability-heading">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <h2 id="pricing-capability-heading" className="font-heading text-3xl font-bold tracking-[-0.02em]">
            {copy.capability.heading}
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {copy.capability.intro}
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {copy.capability.groups.map((group) => (
              <div key={group.title} className="rounded-xl border border-border bg-background p-5">
                <h3 className="text-sm font-semibold">{group.title}</h3>
                <ul className="mt-3 flex flex-col gap-2.5 text-sm leading-relaxed text-muted-foreground">
                  {group.items.map((item) => (
                    <li key={item} className="flex gap-2.5">
                      <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-5 py-14 sm:px-8" aria-labelledby="pricing-faq-heading">
        <h2 id="pricing-faq-heading" className="font-heading text-3xl font-bold tracking-[-0.02em]">
          {copy.faq.heading}
        </h2>
        <div className="mt-8 divide-y divide-border rounded-2xl border border-border bg-card">
          {copy.faq.items.map((item) => (
            <details key={item.question} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium sm:text-base">
                <span>{item.question}</span>
                <span
                  aria-hidden
                  className="shrink-0 text-lg font-light text-muted-foreground transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="border-t border-border py-8">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-3 px-5 text-xs leading-relaxed text-muted-foreground sm:flex-row sm:items-center sm:px-8">
          <p>
            © {year} Nalara Finansial. {copy.footer.rights} {copy.footer.note}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/" className="transition-colors hover:text-foreground">
              Nalara ERP
            </Link>
            <Link href="/login" className="transition-colors hover:text-foreground">
              {copy.nav.signIn}
            </Link>
            <Link href="/signup" className="transition-colors hover:text-foreground">
              {copy.nav.startTrial}
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
