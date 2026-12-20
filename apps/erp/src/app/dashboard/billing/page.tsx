import { Check, Clock3, X } from "lucide-react";
import { requireSession } from "@nalara/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { getServerI18n } from "@/lib/lang-server";
import { getCompanyEntitlements } from "@/lib/billing/server";
import { FEATURE_KEYS, isFeatureShipped } from "@/lib/billing/plans";
import { FAIR_USE_METRICS, fairUseLimitsForPlan } from "@/lib/billing/fair-use";
import { getFairUseUsage } from "@/lib/billing/fair-use-server";
import { formatIdrCents } from "@/lib/billing/price-format";

/**
 * Read-only commercial state (Workstream B2/B4). The billing provider and
 * self-serve checkout are Workstream B3, so this screen intentionally shows
 * only the current plan/trial and entitlement state.
 */
export default async function BillingPage() {
  const session = await requireSession();
  const { companyId } = session.user;
  const { t, lang } = await getServerI18n();

  if (!companyId) {
    return (
      <main className="flex flex-1 flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t("settingsAuth.error.notLinked")}</p>
      </main>
    );
  }

  const entitlements = await getCompanyEntitlements(companyId);
  const dateFormatter = new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
  });
  const periodLine =
    entitlements.effectiveStatus === "trialing" && entitlements.trialEndsAt
      ? t("billing.trialEnds", { date: dateFormatter.format(entitlements.trialEndsAt) })
      : entitlements.currentPeriodEnd
        ? t("billing.periodEnds", { date: dateFormatter.format(entitlements.currentPeriodEnd) })
        : null;
  const statusKey = `billing.status.${entitlements.effectiveStatus}`;
  const monthlyPriceLine =
    entitlements.plan.monthlyPriceCents === null
      ? null
      : `${t("billing.pricePerMonth", {
          price: formatIdrCents(entitlements.plan.monthlyPriceCents, lang),
        })} · ${t("billing.priceExcludingTax")}`;
  const fairUseLimits = fairUseLimitsForPlan(entitlements.plan.code);
  const fairUseMetrics = fairUseLimits
    ? FAIR_USE_METRICS.filter(
        (metric) =>
          (entitlements.plan.code === "growth" || entitlements.features.includes(metric.feature)) &&
          isFeatureShipped(metric.feature),
      )
    : [];
  const fairUseUsage =
    fairUseLimits && fairUseMetrics.length > 0 ? await getFairUseUsage(companyId) : null;

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader titleKey="billing.title" descriptionKey="billing.description" />

      {!entitlements.hasSubscription ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("billing.noSubscription")}</CardTitle>
            <CardDescription>{t("billing.noSubscriptionBody")}</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t("billing.currentPlan")}</CardTitle>
              <CardDescription>{t("billing.description")}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">{t("billing.currentPlan")}</p>
                  <p className="mt-1 font-heading text-lg font-semibold">
                    {t(`billing.plan.${entitlements.plan.code}`)}
                  </p>
                  {monthlyPriceLine ? (
                    <p className="mt-1 text-sm text-muted-foreground">{monthlyPriceLine}</p>
                  ) : null}
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">{t("billing.statusLabel")}</p>
                  <p className="mt-1 font-heading text-lg font-semibold">{t(statusKey)}</p>
                </div>
                {periodLine ? (
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{t("billing.nextDate")}</p>
                    <p className="mt-1 text-sm font-medium">{periodLine}</p>
                  </div>
                ) : null}
              </div>
              {entitlements.plan.code === "legacy" ? (
                <p className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                  {t("billing.legacyNote")}
                </p>
              ) : null}
              {entitlements.trialActive ? (
                <p className="text-sm text-muted-foreground">{t("billing.trialNote")}</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("billing.includedFeatures")}</CardTitle>
              <CardDescription>{t("billing.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {FEATURE_KEYS.map((feature) => {
                  const included = entitlements.features.includes(feature);
                  const shipped = isFeatureShipped(feature);
                  return (
                    <li key={feature} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                      {included && shipped ? (
                        <Check className="size-4 text-primary" aria-hidden />
                      ) : included ? (
                        <Clock3 className="size-4 text-muted-foreground" aria-hidden />
                      ) : (
                        <X className="size-4 text-muted-foreground" aria-hidden />
                      )}
                      <span className="flex-1">{t(`billing.feature.${feature}`)}</span>
                      <span className="text-xs text-muted-foreground">
                        {included
                          ? shipped
                            ? t("billing.included")
                            : t("billing.inDevelopment")
                          : t("billing.notIncluded")}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>

          {fairUseLimits && fairUseUsage && fairUseMetrics.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("billing.limits.title")}</CardTitle>
                <CardDescription>{t("billing.limits.description")}</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {fairUseMetrics.map((metric) => (
                    <li key={metric.key} className="rounded-lg border border-border px-3 py-2 text-sm">
                      <p className="text-muted-foreground">{t(metric.labelKey)}</p>
                      <p className="mt-1 font-medium tabular-nums">
                        {t("billing.limits.usage", {
                          used: fairUseUsage[metric.key],
                          limit: fairUseLimits[metric.key],
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <p className="text-sm text-muted-foreground">{t("billing.upgradePending")}</p>
        </>
      )}
    </main>
  );
}
