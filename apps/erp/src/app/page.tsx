import type { Metadata } from "next";
import { MarketingHome } from "@/components/marketing-home";

/**
 * Public marketing homepage (Phase 8, "same site, different path").
 *
 * Ported from the corporate site repo (github.com/mattsteff-hope/
 * NalaraFinansial_ERP) so nalarafinansial.com's marketing page and the
 * member dashboard (/dashboard/...) now live in one deployed codebase,
 * sharing the same domain. This file stays a Server Component (so the
 * rich SEO metadata below can export correctly) and just renders the
 * interactive content from <MarketingHome />; see that file for the
 * ported page itself and /login, /signup for what "Log In" / "Get
 * Started" now actually do (the corporate site's versions were a
 * cosmetic, non-functional modal).
 */
export const metadata: Metadata = {
  title: "Nalara Finansial — Reasoned Finance for the Businesses That Run Indonesia",
  description:
    "Nalara Finansial brings clarity, discipline, and protection to Indonesian UMKM through enterprise-grade financial tools — built on integrity, delivered with excellence, and guided by prudence.",
  keywords: [
    "Nalara Finansial",
    "UMKM",
    "Indonesia",
    "financial tools",
    "ERP",
    "cash flow",
    "small business",
    "bookkeeping",
  ],
  authors: [{ name: "Nalara Finansial" }],
  openGraph: {
    title: "Nalara Finansial — Reasoned Finance for Indonesia",
    description: "Enterprise-grade financial clarity for every Indonesian small business.",
    siteName: "Nalara Finansial",
    type: "website",
  },
};

export default function Home() {
  return <MarketingHome />;
}
