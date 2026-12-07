import type { Metadata } from "next";
import { Sora, IBM_Plex_Sans } from "next/font/google";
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
  title: "Nalara Finansial",
  description: "Reasoned finance for the businesses that run Indonesia.",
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
