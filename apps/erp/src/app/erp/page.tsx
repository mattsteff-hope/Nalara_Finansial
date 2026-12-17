import type { Metadata } from "next";
import { ErpLanding } from "@/components/erp-landing";
import { ERP_LANDING_COPY } from "@/components/erp-landing-copy";

/**
 * Product landing for erp.nalarafinansial.com.
 *
 * The ERP host root is rewritten here in next.config.ts. The apex site
 * (nalarafinansial.com) keeps its existing landing page at "/". This
 * page is deliberately System layer, product-led and ERP-only, and is
 * static so it can be cached like the apex page.
 */
export const metadata: Metadata = {
  metadataBase: new URL("https://erp.nalarafinansial.com"),
  title: ERP_LANDING_COPY.id.seo.title,
  description: ERP_LANDING_COPY.id.seo.description,
  keywords: [
    "Nalara ERP",
    "ERP Indonesia",
    "ERP web",
    "aplikasi akuntansi UMKM",
    "buku besar berpasangan",
    "manajemen stok",
    "pajak UMKM",
    "PPh Final UMKM",
    "Coretax",
    "software akuntansi Indonesia",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: ERP_LANDING_COPY.id.seo.title,
    description: ERP_LANDING_COPY.id.seo.description,
    url: "/",
    siteName: "Nalara ERP",
    locale: "id_ID",
    alternateLocale: ["en_US"],
    type: "website",
  },
};

export default function ErpLandingPage() {
  return <ErpLanding />;
}
