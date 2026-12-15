"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useLanguage } from "@nalara/i18n";
import { CompassLogo, CompassMark } from "@/components/compass-mark";
import { loginAction } from "./actions";

/**
 * ERP login — System layer (Brand Book Vol. 02, "The Ledger Edition,"
 * §08 Option 24 / §10 Desktop UI). Deliberately quieter than the
 * marketing site or POS's "Composed Paper" concept: no Instrument
 * Serif, no Signal Red/Cobalt, no illustration — the book's own
 * Desktop UI spread (p.16) shows the product surface as clean
 * functional chrome, nothing decorative beyond the mark itself. Same
 * server action and field names as before; only the skin changed.
 */
function LanguageSwitch() {
  const { lang, setLang } = useLanguage();
  return (
    <div
      className="inline-flex items-center rounded-full border border-[#D4E0D9] bg-white p-0.5"
      role="group"
      aria-label="Language"
    >
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-colors ${
          lang === "en" ? "bg-[#165B49] text-[#F3F7F4]" : "text-[#4A5D56] hover:text-[#101C18]"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang("id")}
        aria-pressed={lang === "id"}
        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-colors ${
          lang === "id" ? "bg-[#165B49] text-[#F3F7F4]" : "text-[#4A5D56] hover:text-[#101C18]"
        }`}
      >
        ID
      </button>
    </div>
  );
}

export default function LoginPage() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(loginAction, undefined);

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F3F7F4] px-4 py-16">
      {/* Quiet brand signal: one large, mostly-offscreen ring echoing the
          Compass Mark — not an illustration, just enough texture that
          the surface isn't bare. Never closes at the top, same as the
          real mark. */}
      <svg
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-40 h-[560px] w-[560px] opacity-[0.05] sm:-right-24 sm:-top-24"
        viewBox="0 0 100 100"
      >
        <path d="M 64.08,25.98 A 32,32 0 1 1 35.92,25.98" fill="none" stroke="#165B49" strokeWidth={6} strokeLinecap="round" />
      </svg>
      <svg
        aria-hidden
        className="pointer-events-none absolute -bottom-32 -left-32 h-[380px] w-[380px] opacity-[0.045]"
        viewBox="0 0 100 100"
      >
        <path d="M 64.08,25.98 A 32,32 0 1 1 35.92,25.98" fill="none" stroke="#C88A2E" strokeWidth={8} strokeLinecap="round" />
      </svg>

      <div className="relative z-10 w-full max-w-[400px]">
        <div className="mb-8 flex items-center justify-between">
          <CompassLogo variant="primary" />
          <LanguageSwitch />
        </div>

        <div className="rounded-2xl border border-[#D4E0D9] bg-white p-8 shadow-[0_1px_2px_rgba(16,28,24,0.04),0_16px_40px_-16px_rgba(16,28,24,0.12)] sm:p-9">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C88A2E]">
            {t("erpLogin.eyebrow")}
          </p>
          <h1 className="font-heading text-[28px] font-bold leading-tight text-[#101C18]">{t("erpLogin.headline")}</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[#4A5D56]">{t("erpLogin.subtitle")}</p>

          <form action={formAction} className="mt-7 flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#4A5D56]">
                {t("erpLogin.email")}
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                className="h-11 rounded-md border border-[#D4E0D9] bg-[#F3F7F4] px-3 text-[15px] text-[#101C18] outline-none transition-colors placeholder:text-[#8FA39B] focus:border-[#165B49] focus:bg-white focus:ring-2 focus:ring-[#165B49]/15"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#4A5D56]">
                  {t("erpLogin.password")}
                </label>
                <Link href="/forgot-password" className="text-[12px] font-medium text-[#4A5D56] underline decoration-[#D4E0D9] underline-offset-2 transition-colors hover:text-[#C88A2E] hover:decoration-[#C88A2E]">
                  {t("erpLogin.forgotPassword")}
                </Link>
              </div>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                className="h-11 rounded-md border border-[#D4E0D9] bg-[#F3F7F4] px-3 text-[15px] text-[#101C18] outline-none transition-colors focus:border-[#165B49] focus:bg-white focus:ring-2 focus:ring-[#165B49]/15"
              />
            </div>

            {state?.error && (
              <p role="alert" className="rounded-md bg-[#FDF2F2] px-3 py-2 text-[13px] text-[#9E2A2B]">
                {state.error}
              </p>
            )}

            <button
              type="submit"
              disabled={pending}
              className="mt-1 h-11 rounded-md bg-[#165B49] text-[14px] font-semibold text-[#F3F7F4] transition-colors hover:bg-[#0F4335] disabled:cursor-default disabled:opacity-60"
            >
              {pending ? t("erpLogin.submitting") : t("erpLogin.submit")}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-[#D4E0D9] pt-5 text-[13px]">
            <span className="text-[#4A5D56]">{t("erpLogin.newHere")}</span>
            <Link href="/signup" className="font-semibold text-[#165B49] underline decoration-[#165B49]/35 underline-offset-2 transition-colors hover:text-[#C88A2E] hover:decoration-[#C88A2E]">
              {t("erpLogin.createAccount")}
            </Link>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-[#8FA39B]">
          <CompassMark size={12} variant="primary" />
          <span>© {new Date().getFullYear()} Nalara Finansial</span>
        </div>
      </div>
    </main>
  );
}
