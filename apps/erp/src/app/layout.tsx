import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";
import { LanguageProvider } from "@nalara/i18n";
import { LanguageToggleButton } from "@/components/language-toggle-button";

// Anti-FOUC dark-mode init (Phase 6). Runs before hydration via Next's
// "beforeInteractive" strategy so the very first paint already has the
// right class — no light-then-dark flash. Defaults to light (the brand
// book's Fern Mist-first surface) unless the user has explicitly
// toggled dark mode before; deliberately ignores prefers-color-scheme
// so a new visitor always sees Nalara's actual brand surface first.
const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("nalara-theme")==="dark"){document.documentElement.classList.add("dark");}}catch(e){}})();`;

// Brand Book Vol. 02 ("The Ledger Edition") typography, §09 Typography.
// Self-hosted (apps/erp/src/app/fonts) so `next build` never depends on
// the Google Fonts download, which is flaky on this machine.
const sora = localFont({
  src: [
    { path: "./fonts/sora-latin-600.woff2", weight: "600" },
    { path: "./fonts/sora-latin-700.woff2", weight: "700" },
  ],
  variable: "--font-sora",
  display: "swap",
});

const plexSans = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-latin-400.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-sans-latin-500.woff2", weight: "500" },
  ],
  variable: "--font-plex-sans",
  display: "swap",
});

// Editorial display face — §09: "Covers, long-form stories and campaign
// lines. Literature, not interface... Never in product UI." Loaded here
// (not per-page) so it's available wherever the Signal-layer marketing
// page needs it, but the var is never referenced by anything under
// /dashboard or /login — see globals.css's --font-serif-display comment.
const instrumentSerif = localFont({
  src: [
    { path: "./fonts/instrument-serif-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Nalara Finansial",
  description: "Reasoned finance for the businesses that run Indonesia.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sora.variable} ${plexSans.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Script id="nalara-theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <LanguageProvider>
          {children}
          <LanguageToggleButton />
        </LanguageProvider>
      </body>
    </html>
  );
}
