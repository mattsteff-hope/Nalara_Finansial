"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "nalara-theme";

/** Light/dark switch for the POS — persists in localStorage, applied by layout.tsx before paint. */
export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // storage can be unavailable in private mode; the class still applies for this session
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Mode terang" : "Mode gelap"}
      title={dark ? "Mode terang" : "Mode gelap"}
      className={
        className ??
        "grid size-9 place-items-center rounded-lg border border-black/10 bg-[#FFFDF8] text-sm transition-colors hover:bg-[#F7F1E7] dark:border-white/15 dark:bg-[#2A241D] dark:text-[#F5EEE3] dark:hover:bg-[#322A22]"
      }
    >
      {dark ? "☀" : "◐"}
    </button>
  );
}
