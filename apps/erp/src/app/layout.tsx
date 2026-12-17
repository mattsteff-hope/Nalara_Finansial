import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";
import { LanguageProvider } from "@nalara/i18n";
import { LanguageToggleButton } from "@/components/language-toggle-button";

// Anti-FOUC dark-mode init (Phase 6). Runs before hydration via Next's
// "beforeInteractive" strategy so the very first paint already has the
// right class — no light-then-dark flash. Defaults to light (the Brand
// Bible's Cream-first surface) unless the user has explicitly toggled
// dark mode before; deliberately ignores prefers-color-scheme so a new
// visitor always sees Nalara's actual brand surface first.
const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("nalara-theme")==="dark"){document.documentElement.classList.add("dark");}}catch(e){}})();`;

// Brand Bible v2.0 typography: Sora (headline/wordmark) + IBM Plex Sans
// (body/UI/financial figures), see the project's brand_bible memory.
// Self-hosted (apps/erp/src/app/fonts) so `next build` never depends on the
// Google Fonts download, which is flaky on this machine.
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

// Brand Book Vol. 02, "The Ledger Edition", §09 Typography. The editorial
// display face carries the landing page's headlines only. It never reaches
// product UI, so the variable is scoped to the marketing surface there.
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
      lang="id"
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
