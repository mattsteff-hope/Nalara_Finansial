"use client";

import { useLanguage } from "@nalara/i18n";

/**
 * App-wide floating language toggle for apps/pos, adapted from the ERP
 * app's component of the same name (apps/erp/src/components/language-
 * toggle-button.tsx). The ERP version hides itself on "/" because that
 * route is the ported English-only marketing homepage — apps/pos has no
 * such route: "/" IS the POS terminal itself (see src/app/page.tsx), so
 * this version always shows the toggle, on every route including "/".
 */
export function LanguageToggleButton() {
  const { lang, setLang, t } = useLanguage();
  const target = lang === "en" ? "id" : "en";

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
