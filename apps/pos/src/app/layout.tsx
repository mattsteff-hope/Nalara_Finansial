import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";
import { LanguageProvider } from "@nalara/i18n";
import { ServiceWorkerRegister } from "./offline-support";

// Root layout for apps/pos — the Nalara POS identity (Brand Book Edition 01):
// Fraunces for display, Manrope for the interface.
//
// Fonts are self-hosted (apps/pos/src/app/fonts) rather than fetched with
// next/font/google: the Google Fonts download inside `next build` is flaky on
// this machine (Turbopack "Can't resolve next/font/google" build errors) and
// self-hosted files keep builds deterministic and the runtime self-contained.
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("nalara-theme");if(t==="dark"){document.documentElement.classList.add("dark");}else if(!t&&location.pathname.indexOf("/kitchen")===0){document.documentElement.classList.add("dark");localStorage.setItem("nalara-theme","dark");}}catch(e){}})();`;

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

export const metadata: Metadata = {
  title: "Nalara POS",
  description: "Sistem operasi hospitality untuk restoran, kafe, dan bar yang dikelola pemiliknya.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/brand/favicon-32.png", apple: "/brand/app-icon.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${fraunces.variable} ${manrope.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Script id="nalara-theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <LanguageProvider>
          {children}
        </LanguageProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
