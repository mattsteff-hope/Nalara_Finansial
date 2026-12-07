"use client";

import { usePathname } from "next/navigation";
import { useLanguage } from "@nalara/i18n";

/**
 * App-wide floating language toggle, per the 2026-08-17 update. Shows the
 * language you'd switch TO (a "ID" pill switches you into Indonesian,
 * then reads "EN" to switch back), fixed to the bottom-right corner on
 * every page since it lives in the root layout.
 *
 * Phase 8 ("same site, different path"): hidden on the public marketing
 * homepage ("/"). That page's copy is the ported corporate site content,
 * always English and not wired into useLanguage()/t(), so showing a
 * toggle there would visibly do nothing — confusing rather than useful.
 * It still appears everywhere under /dashboard, /login, /signup, etc.
 */
export function LanguageToggleButton() {
  const pathname = usePathname();
  const { lang, setLang, t } = useLanguage();
  const target = lang === "en" ? "id" : "en";

  if (pathname === "/") {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => setLang(target)}
      title={t("lang.toggle.tooltip")}
      aria-label={t("lang.toggle.tooltip")}
      className="fixed bottom-5 right-5 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-brand font-heading text-sm font-semibold text-brand-foreground shadow-lg transition-transform hover:scale-105 active:scale-95"
    >
      {target.toUpperCase()}
    </button>
  );
}
