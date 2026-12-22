import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";
import { LanguageProvider } from "@nalara/i18n";

// Anti-FOUC dark-mode init (Phase 6). Runs before hydration via Next's
// "beforeInteractive" strategy so the very first paint already has the
// right class — no light-then-dark flash. Defaults to light (the brand
// book's Fern Mist-first surface) unless the user has explicitly
// toggled dark mode before; deliberately ignores prefers-color-scheme
// so a new visitor always sees Nalara's actual brand surface first.
const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("nalara-theme")==="dark"){document.documentElement.classList.add("dark");}}catch(e){}})();`;

// Nalara Brand Book Edition 01 typography: Fraunces for display, Manrope
// for the interface. Self-hosted (apps/erp/src/app/fonts) so `next build`
// never depends on a flaky Google Fonts download at build time.
const fraunces = localFont({
  src: "./fonts/fraunces-latin-full-normal.woff2",
  variable: "--font-fraunces",
  display: "swap",
  weight: "100 900",
});

const manrope = localFont({
  src: "./fonts/manrope-latin-wght-normal.woff2",
  variable: "--font-manrope",
  display: "swap",
  weight: "200 800",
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
  description:
    "ERP web untuk UMKM Indonesia. Satu buku besar untuk penjualan, pembelian, stok, kas, dan akuntansi.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${fraunces.variable} ${manrope.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Script id="nalara-theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <LanguageProvider>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
