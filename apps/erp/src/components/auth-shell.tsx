"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { TrendingUp } from "lucide-react";
import { useLanguage } from "@nalara/i18n";
import { CompassLogo } from "@/components/compass-mark";
import { LanguageSwitch } from "@/components/language-switch";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Shared frame for every ERP auth screen (login, signup, password reset,
 * invite). It is the System layer, not the editorial Signal layer: Sora
 * and IBM Plex Sans only, Option 24 light/dark tokens only, no Signal
 * Red/Cobalt/Instrument Serif.
 *
 * The left panel reuses the *dark* Option 24 palette in place (Abyssal
 * Pine → Deep Forest Slate → Canopy Charcoal) and shows a small, literal
 * ledger preview rather than an abstract illustration. The right side
 * follows the current appearance setting so auth can switch light/dark
 * too.
 */

const DARK_PANEL_TOKENS = {
  "--background": "#0B1411",
  "--foreground": "#EDF3F0",
  "--card": "#121F1B",
  "--card-foreground": "#EDF3F0",
  "--border": "#22362F",
  "--muted": "#192B25",
  "--muted-foreground": "#8FA39B",
  "--primary": "#2AA382",
  "--primary-foreground": "#0B1411",
  "--ring": "#2AA382",
} as CSSProperties;

const LIGHT_PREVIEW_TOKENS = {
  "--background": "#F3F7F4",
  "--foreground": "#101C18",
  "--card": "#FFFFFF",
  "--card-foreground": "#101C18",
  "--border": "#D4E0D9",
  "--muted": "#E7EFEA",
  "--muted-foreground": "#4A5D56",
  "--primary": "#165B49",
  "--primary-foreground": "#F3F7F4",
  "--secondary": "#C88A2E",
  "--status-positive-bg": "#E6F4EE",
  "--status-positive-fg": "#15694B",
  "--status-warning-bg": "#FEF5E7",
  "--status-warning-fg": "#9A5B13",
} as CSSProperties;

function LedgerPreviewCard() {
  const { t } = useLanguage();
  const rows = [
    { label: "Toko Sumber Makmur", meta: "INV-2026-0412", amount: "Rp 4.850.000", status: "paid" as const },
    { label: "Warung Bunda Asri", meta: "INV-2026-0413", amount: "Rp 2.120.000", status: "pending" as const },
    { label: "CV Mitra Jaya", meta: "INV-2026-0409", amount: "Rp 7.300.000", status: "paid" as const },
  ];

  return (
    <div
      className="w-full max-w-[380px] rounded-lg border border-border bg-card p-5 text-card-foreground shadow-[0_24px_60px_-30px_rgba(0,0,0,0.65)]"
      style={LIGHT_PREVIEW_TOKENS}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            {t("auth.panel.thisMonth")}
          </p>
          <p className="font-heading mt-1 text-[20px] font-bold leading-none tabular-nums">Rp 48.930.000</p>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-status-positive-bg px-2.5 py-1 text-[11px] font-medium text-status-positive-fg">
          <TrendingUp className="size-3" strokeWidth={2.4} aria-hidden />
          12,4%
        </div>
      </div>

      <div className="mt-4 flex h-9 items-end gap-1" aria-hidden>
        {[38, 52, 44, 61, 58, 70, 66, 78, 72, 84, 80, 92].map((height, index) => (
          <div
            key={index}
            className={`flex-1 rounded-[2px] ${index === 11 ? "bg-secondary" : "bg-border"}`}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
        {rows.map((row) => (
          <div key={row.meta} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-medium">{row.label}</p>
              <p className="text-[11px] text-muted-foreground">
                {t("auth.panel.invoice")} · {row.meta}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-[12px] font-medium tabular-nums">{row.amount}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  row.status === "paid"
                    ? "bg-status-positive-bg text-status-positive-fg"
                    : "bg-status-warning-bg text-status-warning-fg"
                }`}
              >
                {row.status === "paid" ? t("auth.panel.paid") : t("auth.panel.pending")}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
  contentClassName = "max-w-[420px]",
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  contentClassName?: string;
}) {
  const { t } = useLanguage();

  return (
    <main className="flex min-h-screen bg-background text-foreground">
      {/* Brand panel — always dark Option 24 tokens, independent of the
          current light/dark setting. */}
      <aside
        className="relative hidden w-[46%] shrink-0 flex-col justify-between overflow-hidden px-12 py-10 text-foreground lg:flex xl:px-16"
        style={DARK_PANEL_TOKENS}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-background"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-48 -top-36 size-[620px] rounded-full border-[90px] border-primary/10"
        />

        {/* The ring echo repeats the mark's open-top rule: a partial arc, never closed. */}
        <svg
          aria-hidden
          className="pointer-events-none absolute -right-40 top-8 size-[560px] opacity-[0.08]"
          viewBox="0 0 100 100"
        >
          <path
            d="M 64.08,25.98 A 32,32 0 1 1 35.92,25.98"
            fill="none"
            stroke="currentColor"
            strokeWidth={5}
            strokeLinecap="round"
            className="text-primary"
          />
        </svg>

        <div className="relative z-10">
          <CompassLogo variant="reversed" size={34} />
        </div>

        <div className="relative z-10 flex flex-col gap-9">
          <div className="max-w-sm">
            <h2 className="font-heading text-[30px] font-bold leading-[1.12] tracking-[-0.01em] xl:text-[36px]">
              {t("auth.panel.headline")}
            </h2>
            <p className="mt-4 text-[14px] leading-[1.7] text-muted-foreground">{t("auth.panel.body")}</p>
          </div>
          <LedgerPreviewCard />
        </div>

        <p className="relative z-10 text-[11px] text-muted-foreground">
          © {new Date().getFullYear()} Nalara Finansial · The Ledger Edition
        </p>
      </aside>

      <section className="relative flex min-w-0 flex-1 flex-col px-5 py-6 sm:px-8 lg:px-14 lg:py-10">
        <div className="flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <CompassLogo variant="primary" size={30} />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitch />
            <ThemeToggle />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className={`w-full ${contentClassName}`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-secondary">{eyebrow}</p>
            <h1 className="font-heading mt-2 text-[30px] font-bold leading-[1.15] tracking-[-0.01em]">{title}</h1>
            {subtitle && <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">{subtitle}</p>}
            <div className="auth-surface mt-8">{children}</div>
            <p className="mt-5 text-center text-xs text-muted-foreground">
              <Link
                href="/pricing"
                className="font-medium underline decoration-border underline-offset-2 transition-colors hover:text-primary"
              >
                {t("auth.viewPricing")}
              </Link>
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-[11px] text-muted-foreground lg:hidden">
          © {new Date().getFullYear()} Nalara Finansial · The Ledger Edition
        </div>
      </section>
    </main>
  );
}
