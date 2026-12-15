"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useLanguage } from "@nalara/i18n";
import { Lock, Mail, TrendingUp } from "lucide-react";
import { CompassLogo, CompassMark } from "@/components/compass-mark";
import { loginAction } from "./actions";

/**
 * ERP login — System layer (Brand Book Vol. 02, "The Ledger Edition,"
 * §08 Option 24 / §10 Desktop UI). No Instrument Serif, no Signal
 * Red/Cobalt, no glass — those are Signal-layer-only (§12 Governance:
 * "Never import them into the ERP"). The brand panel below instead
 * borrows the product's own *dark mode* tokens (Abyssal Pine / Deep
 * Forest Slate / Luminous Jade / Sunlit Ochre — same tokens as
 * globals.css's `.dark` palette, just inlined here since this page
 * doesn't toggle with the rest of the app) and shows a small, real
 * ledger-preview card, a literal nod to the book's own "Desktop UI"
 * spread (p.16) rather than an abstract illustration. Same server
 * action and field names as before; only the skin changed.
 */

function LanguageSwitch({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { lang, setLang } = useLanguage();
  const isDark = tone === "dark";
  return (
    <div
      className={`inline-flex items-center rounded-full border p-0.5 ${
        isDark ? "border-white/15 bg-white/5" : "border-[#D4E0D9] bg-white"
      }`}
      role="group"
      aria-label="Language"
    >
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-colors ${
          lang === "en"
            ? isDark
              ? "bg-[#2AA382] text-[#0B1411]"
              : "bg-[#165B49] text-[#F3F7F4]"
            : isDark
              ? "text-[#8FA39B] hover:text-[#EDF3F0]"
              : "text-[#4A5D56] hover:text-[#101C18]"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang("id")}
        aria-pressed={lang === "id"}
        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-colors ${
          lang === "id"
            ? isDark
              ? "bg-[#2AA382] text-[#0B1411]"
              : "bg-[#165B49] text-[#F3F7F4]"
            : isDark
              ? "text-[#8FA39B] hover:text-[#EDF3F0]"
              : "text-[#4A5D56] hover:text-[#101C18]"
        }`}
      >
        ID
      </button>
    </div>
  );
}

/* ── A small, real-looking ledger preview — the book's own "Desktop
   UI" idea (clean cards, tabular figures, semantic status pills)
   shrunk down into a single believable card rather than an abstract
   graphic. Every number here is representative, not live data. ── */
function LedgerPreviewCard() {
  const rows = [
    { label: "Toko Sumber Makmur", meta: "Invoice #2026-0412", amount: "Rp 4.850.000", status: "Paid" as const },
    { label: "Warung Bunda Asri", meta: "Invoice #2026-0413", amount: "Rp 2.120.000", status: "Pending" as const },
    { label: "CV Mitra Jaya", meta: "Invoice #2026-0409", amount: "Rp 7.300.000", status: "Paid" as const },
  ];
  const statusStyle: Record<string, { bg: string; fg: string }> = {
    Paid: { bg: "#E6F4EE", fg: "#15694B" },
    Pending: { bg: "#FEF5E7", fg: "#9A5B13" },
  };

  return (
    <div className="w-full max-w-[380px] rounded-2xl bg-white p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.5)]">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8FA39B]">This month</p>
          <p className="font-heading mt-0.5 text-[20px] font-bold tabular-nums text-[#101C18]">Rp 48.930.000</p>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-[#E6F4EE] px-2.5 py-1 text-[11px] font-semibold text-[#15694B]">
          <TrendingUp className="h-3 w-3" strokeWidth={2.5} />
          12.4%
        </div>
      </div>

      {/* tiny sparkline bar */}
      <div className="mt-4 flex h-10 items-end gap-1" aria-hidden>
        {[38, 52, 44, 61, 58, 70, 66, 78, 72, 84, 80, 92].map((h, i) => (
          <div
            key={i}
            className="flex-1 rounded-[2px]"
            style={{ height: `${h}%`, background: i === 11 ? "#C88A2E" : "#D4E0D9" }}
          />
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-3 border-t border-[#D4E0D9] pt-4">
        {rows.map((r) => (
          <div key={r.meta} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-medium text-[#101C18]">{r.label}</p>
              <p className="text-[11px] text-[#8FA39B]">{r.meta}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-[12.5px] font-semibold tabular-nums text-[#101C18]">{r.amount}</span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{ background: statusStyle[r.status].bg, color: statusStyle[r.status].fg }}
              >
                {r.status}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(loginAction, undefined);

  return (
    <main className="relative flex min-h-screen bg-[#F3F7F4]">
      {/* ── Left — brand panel (desktop only) ── */}
      <div
        className="relative hidden w-[46%] shrink-0 flex-col justify-between overflow-hidden px-12 py-12 lg:flex xl:px-16"
        style={{ background: "linear-gradient(160deg, #0B1411 0%, #121F1B 55%, #192B25 100%)" }}
      >
        {/* quiet ring echo, same rule as the mark: never closes at the top */}
        <svg
          aria-hidden
          className="pointer-events-none absolute -right-52 -top-40 h-[640px] w-[640px] opacity-[0.07]"
          viewBox="0 0 100 100"
        >
          <path d="M 64.08,25.98 A 32,32 0 1 1 35.92,25.98" fill="none" stroke="#2AA382" strokeWidth={5} strokeLinecap="round" />
        </svg>

        <div className="relative z-10 flex items-center justify-between">
          <CompassLogo variant="reversed" />
        </div>

        <div className="relative z-10 flex flex-col gap-10">
          <div className="max-w-sm">
            <h2 className="font-heading text-[30px] font-bold leading-[1.15] text-[#EDF3F0] xl:text-[34px]">
              See exactly where your business stands.
            </h2>
            <p className="mt-3 text-[14.5px] leading-[1.7] text-[#8FA39B]">
              One ledger, every reconciliation, every forecast — in the same view you&rsquo;re about to sign back
              into.
            </p>
          </div>

          <LedgerPreviewCard />
        </div>

        <p className="relative z-10 text-[12px] text-[#4A5D56]">
          © {new Date().getFullYear()} Nalara Finansial
        </p>
      </div>

      {/* ── Right — the actual form ── */}
      <div className="relative flex w-full flex-1 flex-col overflow-hidden px-4 py-10 sm:px-8 lg:px-16 lg:py-14">
        <svg
          aria-hidden
          className="pointer-events-none absolute -bottom-28 -right-28 h-[340px] w-[340px] opacity-[0.045] lg:hidden"
          viewBox="0 0 100 100"
        >
          <path d="M 64.08,25.98 A 32,32 0 1 1 35.92,25.98" fill="none" stroke="#165B49" strokeWidth={7} strokeLinecap="round" />
        </svg>

        <div className="relative z-10 flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <CompassLogo variant="primary" />
          </div>
          <LanguageSwitch tone="light" />
        </div>

        <div className="relative z-10 flex flex-1 items-center justify-center">
          <div className="w-full max-w-[380px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C88A2E]">
              {t("erpLogin.eyebrow")}
            </p>
            <h1 className="font-heading mt-1.5 text-[30px] font-bold leading-tight text-[#101C18]">
              {t("erpLogin.headline")}
            </h1>
            <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#4A5D56]">{t("erpLogin.subtitle")}</p>

            <form action={formAction} className="mt-8 flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="email" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#4A5D56]">
                  {t("erpLogin.email")}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8FA39B]" strokeWidth={1.8} />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    className="h-11 w-full rounded-lg border border-[#D4E0D9] bg-white pl-9 pr-3 text-[15px] text-[#101C18] outline-none transition-all placeholder:text-[#8FA39B] focus:border-[#165B49] focus:ring-4 focus:ring-[#165B49]/10"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#4A5D56]">
                    {t("erpLogin.password")}
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-[12px] font-medium text-[#4A5D56] underline decoration-[#D4E0D9] underline-offset-2 transition-colors hover:text-[#165B49] hover:decoration-[#165B49]/40"
                  >
                    {t("erpLogin.forgotPassword")}
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8FA39B]" strokeWidth={1.8} />
                  <input
                    id="password"
                    name="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    className="h-11 w-full rounded-lg border border-[#D4E0D9] bg-white pl-9 pr-3 text-[15px] text-[#101C18] outline-none transition-all focus:border-[#165B49] focus:ring-4 focus:ring-[#165B49]/10"
                  />
                </div>
              </div>

              {state?.error && (
                <p role="alert" className="rounded-lg bg-[#FDF2F2] px-3.5 py-2.5 text-[13px] text-[#9E2A2B]">
                  {state.error}
                </p>
              )}

              <button
                type="submit"
                disabled={pending}
                className="mt-1 h-11 rounded-lg bg-[#165B49] text-[14px] font-semibold text-[#F3F7F4] shadow-[0_1px_2px_rgba(16,28,24,0.08),0_8px_20px_-8px_rgba(22,91,73,0.45)] transition-all hover:bg-[#0F4335] hover:shadow-[0_1px_2px_rgba(16,28,24,0.08),0_10px_24px_-8px_rgba(22,91,73,0.55)] disabled:cursor-default disabled:opacity-60 disabled:shadow-none"
              >
                {pending ? t("erpLogin.submitting") : t("erpLogin.submit")}
              </button>
            </form>

            <div className="mt-7 flex items-center justify-center gap-1.5 border-t border-[#D4E0D9] pt-6 text-[13px]">
              <span className="text-[#4A5D56]">{t("erpLogin.newHere")}</span>
              <Link
                href="/signup"
                className="font-semibold text-[#165B49] underline decoration-[#165B49]/35 underline-offset-2 transition-colors hover:text-[#0F4335]"
              >
                {t("erpLogin.createAccount")}
              </Link>
            </div>

            <div className="mt-8 flex items-center justify-center gap-2 text-[11px] text-[#8FA39B] lg:hidden">
              <CompassMark size={12} variant="primary" />
              <span>© {new Date().getFullYear()} Nalara Finansial</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
