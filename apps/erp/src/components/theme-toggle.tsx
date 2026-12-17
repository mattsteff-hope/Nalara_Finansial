"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useLanguage } from "@nalara/i18n";

const STORAGE_KEY = "nalara-theme";

/**
 * Quiet appearance control for the app shell. Brand Book Vol. 02 §11:
 * respond 120ms, no bounce, no decoration for its own sake. The previous
 * spring-driven sun/moon toy (with stars and overshoot) is gone; this is
 * a single 32px control that reads the same anti-FOUC state the root
 * layout applies before first paint.
 */
export function ThemeToggle() {
  const { t } = useLanguage();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    // The pre-hydration script has already set the class; mirror it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Storage can be unavailable in private browsing; the current page
      // still switches appearance.
    }
  }

  const label = isDark ? t("shell.topbar.switchToLight") : t("shell.topbar.switchToDark");

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      aria-pressed={isDark}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-[120ms] ease-out hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      {isDark ? <Moon className="size-4" aria-hidden /> : <Sun className="size-4" aria-hidden />}
    </button>
  );
}
