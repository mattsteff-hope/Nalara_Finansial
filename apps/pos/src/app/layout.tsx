import type { Metadata } from "next";
import { Sora, IBM_Plex_Sans } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { LanguageProvider } from "@nalara/i18n";
import { LanguageToggleButton } from "@/components/language-toggle-button";

// Root layout for apps/pos — adapted from apps/erp/src/app/layout.tsx
// (Phase 25, the ERP/POS app split). Same font pair, same anti-FOUC
// dark-mode init script and shared design tokens (globals.css is
// copied from the ERP app verbatim, see that file's header comment),
// so a POS till looks and feels like the same Nalara Finansial product
// even though it ships as its own deployed app.
const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("nalara-theme")==="dark"){document.documentElement.classList.add("dark");}}catch(e){}})();`;

const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Nalara POS",
  description: "Fast, reasoned point-of-sale for the hotels, restaurants and cafés that run Indonesia.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sora.variable} ${plexSans.variable} h-full antialiased`}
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
