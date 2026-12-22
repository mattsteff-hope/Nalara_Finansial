"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { useLanguage } from "@nalara/i18n";

export type HubStat =
  | { kind: "availableFy"; year: string; amount: string }
  | { kind: "count"; countKey: "journalEntry" | "posOrder" | "teammate" | "clientCompany"; count: number };

export type HubFeature = {
  href: string;
  key: "companyBudget" | "accounting" | "pos" | "settings" | "platformAdmin";
  stat: HubStat;
};

/**
 * Client half of the dashboard hub (Phase 23 i18n pass) — the parent
 * page.tsx is an async Server Component and can't call useLanguage()
 * itself, so it fetches the data and hands off structured (not
 * pre-formatted) feature/stat descriptors here for translation and
 * rendering. Also where the "smoother UI" pass (Phase 23 request #2)
 * lands: a light staggered fade-in for the welcome banner and cards,
 * plus a lift-on-hover already present on the cards.
 */
export function DashboardHub({
  email,
  companyName,
  role,
  features,
  children,
}: {
  email: string;
  companyName: string | null;
  role: string;
  features: HubFeature[];
  /** Rendered between the welcome banner and the "what would you like to work on" header — the setup checklist's slot. */
  children?: ReactNode;
}) {
  const { t, tCount, roleLabel } = useLanguage();
  const companyLine = companyName ? `${companyName} · ${roleLabel(role)}` : roleLabel(role);

  function statText(stat: HubStat): string {
    if (stat.kind === "availableFy") return t("hub.stat.availableFy", { year: stat.year, amount: stat.amount });
    return tCount(`hub.stat.${stat.countKey}`, stat.count);
  }

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="rounded-r-lg border-l-4 border-brand bg-card px-4 py-3 shadow-sm"
      >
        <p className="font-heading font-semibold">{t("hub.welcome", { email })}</p>
        <p className="text-sm text-muted-foreground">{companyLine}</p>
      </motion.div>

      {children}

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, delay: 0.05 }}>
        <h1 className="font-heading text-xl font-bold">{t("hub.whatToWorkOn")}</h1>
        <p className="text-sm text-muted-foreground">{t("hub.pickFeature")}</p>
      </motion.div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {features.map((feature, i) => (
          <motion.div
            key={feature.href}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.05 + i * 0.04 }}
          >
            <Link href={feature.href} className="group block h-full">
              <Card className="h-full transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-brand group-hover:shadow-md">
                <CardHeader>
                  <CardTitle>{t(`hub.${feature.key}.title`)}</CardTitle>
                  <CardDescription>{t(`hub.${feature.key}.desc`)}</CardDescription>
                </CardHeader>
                <CardContent>
                  <span className="text-sm font-medium text-brand">{statText(feature.stat)}</span>
                </CardContent>
              </Card>
            </Link>
          </motion.div>
        ))}
      </div>
    </>
  );
}
