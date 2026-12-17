"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { DICT, type Lang } from "./messages";

export type { Lang };


type LanguageContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  /** Picks the `${key}.one` / `${key}.other` variant by count, then interpolates {count} plus any extra params. */
  tCount: (key: string, count: number, params?: Record<string, string | number>) => string;
  /** Translates a stored role string (e.g. "Client Admin") via the role.* dictionary keys, falling back to the raw value. */
  roleLabel: (role: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = "nalara-lang";

// Brand Book Vol. 02, "The Ledger Edition," Governance Sec. 06: "Bahasa
// Indonesia first. English is always one click away." Indonesian is
// the app-wide default; a visitor's own saved choice (via the EN/ID
// toggle) always wins once read from localStorage below.
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("id");

  // Read the saved preference after mount only, so the server-rendered
  // markup (always Indonesian, the default above) matches the client's
  // first render and React doesn't hydration-mismatch.
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      // Storage disabled (private browsing) — fall through to the cookie.
    }
    const cookieValue = document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${STORAGE_KEY}=`))
      ?.split("=")[1];
    const initial = stored === "en" || stored === "id" ? stored : cookieValue === "en" || cookieValue === "id" ? cookieValue : null;
    if (initial) {
      setLangState(initial);
      try {
        window.localStorage.setItem(STORAGE_KEY, initial);
      } catch {
        // The in-memory language still switches.
      }
      // Server actions and PDF routes read this cookie to keep generated
      // documents in the language the operator chose.
      document.cookie = `${STORAGE_KEY}=${initial}; path=/; max-age=31536000; SameSite=Lax`;
    }
  }, []);

  // Keep the document's language metadata in step with the visible copy.
  // The server renders the Indonesian default, so the root layout starts
  // with lang="id" and this effect corrects it after a saved choice loads.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function setLang(next: Lang) {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private browsing; the choice still applies to this page view.
    }
    document.cookie = `${STORAGE_KEY}=${next}; path=/; max-age=31536000; SameSite=Lax`;
  }

  function interpolate(template: string, params?: Record<string, string | number>): string {
    if (!params) return template;
    let out = template;
    for (const [k, v] of Object.entries(params)) {
      out = out.split(`{${k}}`).join(String(v));
    }
    return out;
  }

  function t(key: string, params?: Record<string, string | number>): string {
    const template = DICT[key]?.[lang] ?? key;
    return interpolate(template, params);
  }

  function tCount(key: string, count: number, params?: Record<string, string | number>): string {
    const variant = count === 1 ? `${key}.one` : `${key}.other`;
    const template = DICT[variant]?.[lang] ?? DICT[key]?.[lang] ?? variant;
    return interpolate(template, { count, ...params });
  }

  function roleLabel(role: string): string {
    return DICT[`role.${role}`]?.[lang] ?? role;
  }

  return <LanguageContext.Provider value={{ lang, setLang, t, tCount, roleLabel }}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within a LanguageProvider");
  return ctx;
}

/** Picks the display name for a bilingual Chart of Accounts row by the current language. */
export function accountDisplayName(account: { nameEn: string; nameId: string }, lang: Lang): string {
  return lang === "id" ? account.nameId : account.nameEn;
}
