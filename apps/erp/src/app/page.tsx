import "./marketing.css";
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
  title: "Nalara Finansial | ERP web untuk UMKM Indonesia",
  description:
    "Nalara Finansial adalah ERP web yang mengutamakan desktop untuk UMKM Indonesia. Satu buku besar berpasangan menghubungkan penjualan, pembelian, stok, kas, dan akuntansi, dengan lima modul industri.",
  keywords: [
    "Nalara Finansial",
    "UMKM",
    "Indonesia",
    "ERP Indonesia",
    "ERP web",
    "buku besar",
    "akuntansi UMKM",
    "ERP",
    "cash flow",
    "small business",
    "bookkeeping",
    "F&B",
    "horeca",
    "retail",
    "garment",
    "automotive",
  ],
  authors: [{ name: "Nalara Finansial" }],
  openGraph: {
    title: "Nalara Finansial | ERP web untuk UMKM Indonesia",
    description:
      "Satu buku besar berpasangan untuk penjualan, pembelian, stok, kas, dan akuntansi. Lima modul industri untuk UMKM Indonesia.",
    siteName: "Nalara Finansial",
    locale: "id_ID",
    alternateLocale: ["en_US"],
    type: "website",
  },
};

export default function Home() {
  return <MarketingHome />;
}
