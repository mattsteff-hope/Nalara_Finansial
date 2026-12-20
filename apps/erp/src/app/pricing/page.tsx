import type { Metadata } from "next";
import { PricingPage } from "@/components/pricing-page";

export const metadata: Metadata = {
  title: "Nalara ERP pricing | Nalara Finansial",
  description:
    "Nalara ERP pricing for Indonesian SMEs: Starter Rp99,000 and Growth Rp249,000 per company per month, excluding PPN. Every new company starts a 14-day Growth trial with no card required.",
};

export default function PricingRoute() {
  return <PricingPage />;
}
