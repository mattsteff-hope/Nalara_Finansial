"use client";

import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { useLanguage } from "@nalara/i18n";
import type { FeatureKey } from "@/lib/billing/plans";

/**
 * Plan gate shown by server pages when the company's effective entitlement
 * does not include the requested Growth module. The hard authorization
 * boundary is still server-side; this is only the explanatory surface.
 */
export function FeatureUnavailable({ feature }: { feature: FeatureKey }) {
  const { t } = useLanguage();
  const featureLabel = t(`billing.feature.${feature}`);

  return (
    <Card className="border-dashed">
      <CardHeader>
        <span className="mb-1 flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <LockKeyhole className="size-4" aria-hidden />
        </span>
        <CardTitle>{t("billing.gate.title", { feature: featureLabel })}</CardTitle>
        <CardDescription>{t("billing.gate.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link
          href="/dashboard/billing"
          className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          {t("billing.gate.cta")}
        </Link>
      </CardContent>
    </Card>
  );
}
