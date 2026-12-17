"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { BookOpen, ExternalLink, LayoutDashboard, PiggyBank, Settings, ShieldCheck, Store } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { useLanguage } from "@nalara/i18n";
import { PageHeader } from "@/components/page-header";

export type HubStat =
  | { kind: "availableFy"; year: string; amount: string }
  | { kind: "count"; countKey: "journalEntry" | "posOrder" | "teammate" | "clientCompany"; count: number };

export type HubFeature = {
  href: string;
  key: "companyBudget" | "accounting" | "pos" | "settings" | "platformAdmin";
  stat: HubStat;
  /** POS is a sibling app and opens in a new tab. */
  external?: boolean;
};

const FEATURE_ICONS: Record<HubFeature["key"], LucideIcon> = {
  companyBudget: PiggyBank,
  accounting: BookOpen,
  pos: Store,
  settings: Settings,
  platformAdmin: ShieldCheck,
};

/**
 * Client half of the dashboard hub — the parent page.tsx is an async
 * Server Component, so it fetches the data and hands off structured
 * feature/stat descriptors here for translation and rendering.
 */
export function DashboardHub({
  userName,
  companyName,
  role,
  features,
  children,
}: {
  userName: string;
  companyName: string | null;
  role: string;
  features: HubFeature[];
  /** Rendered between the header and the feature grid — the setup checklist's slot. */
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
      <PageHeader
        eyebrow={companyLine}
        title={t("hub.welcomeName", { name: userName })}
        description={t("hub.todaySubtitle")}
      />

      {children}

      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-base font-semibold text-foreground">{t("hub.whatToWorkOn")}</h2>
        <p className="text-xs text-muted-foreground">{t("hub.pickFeature")}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {features.map((feature) => {
          const Icon = FEATURE_ICONS[feature.key] ?? LayoutDashboard;
          const body = (
            <Card className="h-full border-border bg-card transition-[border-color,box-shadow,transform] duration-[240ms] ease-out group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-sm">
              <CardHeader className="flex-row items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <CardTitle>{t(`hub.${feature.key}.title`)}</CardTitle>
                  <CardDescription className="mt-1.5">{t(`hub.${feature.key}.desc`)}</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-primary">{statText(feature.stat)}</span>
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  {t("hub.open")}
                  {feature.external ? (
                    <ExternalLink className="size-3" aria-hidden />
                  ) : (
                    <span aria-hidden>→</span>
                  )}
                </span>
              </CardContent>
            </Card>
          );

          return feature.external ? (
            <a
              key={feature.href}
              href={feature.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group block h-full"
            >
              {body}
            </a>
          ) : (
            <Link key={feature.href} href={feature.href} className="group block h-full">
              {body}
            </Link>
          );
        })}
      </div>
    </>
  );
}
