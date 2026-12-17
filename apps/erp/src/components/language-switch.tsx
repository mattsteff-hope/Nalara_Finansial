"use client";

import { useLanguage } from "@nalara/i18n";
import { cn } from "@nalara/ui/utils";
import { useRouter } from "next/navigation";

/**
 * Compact one-click language control (Brand Book Vol. 02 §06: "Bahasa
 * Indonesia first. English is always one click away."). It lives in the
 * app shell and on every auth screen, replacing the old floating bubble
 * that overlapped content.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const { lang, setLang, t } = useLanguage();
  const router = useRouter();

  const options = [
    { value: "id" as const, label: "ID", title: "Bahasa Indonesia" },
    { value: "en" as const, label: "EN", title: "English" },
  ];

  return (
    <div
      role="group"
      aria-label={t("lang.switch.aria")}
      className={cn("inline-flex items-center rounded-md border border-border bg-card p-0.5", className)}
    >
      {options.map((option) => {
        const active = lang === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => {
              if (option.value === lang) return;
              setLang(option.value);
              // Server Components and Server Actions read the language
              // cookie. Refresh so the server-rendered parts of the
              // current route switch together with the client chrome.
              router.refresh();
            }}
            aria-pressed={active}
            title={option.title}
            className={cn(
              "h-7 rounded-[5px] px-2 text-[11px] font-semibold tracking-[0.04em] transition-colors duration-[120ms] ease-out",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
