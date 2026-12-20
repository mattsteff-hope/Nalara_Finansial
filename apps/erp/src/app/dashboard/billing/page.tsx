import { and, eq } from "drizzle-orm";
import { Check, Clock3, X } from "lucide-react";
import { db } from "@nalara/db";
import { billingCheckoutSessions } from "@nalara/db/schema";
import { ROLES, requireSession } from "@nalara/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { getServerI18n } from "@/lib/lang-server";
import { getCompanyEntitlements } from "@/lib/billing/server";
import { FEATURE_KEYS, PLAN_CATALOG, isFeatureShipped } from "@/lib/billing/plans";
import { FAIR_USE_METRICS, fairUseLimitsForPlan } from "@/lib/billing/fair-use";
import { getFairUseUsage } from "@/lib/billing/fair-use-server";
import { formatIdrCents } from "@/lib/billing/price-format";
import { getConfiguredBillingCheckoutProvider } from "@/lib/billing/checkout-provider-config";
import { cancelMockCheckoutAction, completeMockCheckoutAction, startBillingCheckoutAction } from "./actions";

/**
 * Commercial plan state (Workstream B2/B4). When a checkout adapter is
 * configured, eligible Client Admins can select a plan and continue to the
 * hosted checkout. The only adapter today is a dev-only local mock; production
 * without an adapter remains read-only.
 */
export default async function BillingPage({
  searchParams,
}: {
  searchParams?: Promise<{
    checkout?: string | string[];
    checkoutError?: string | string[];
    mockCheckout?: string | string[];
  }>;
}) {
  const session = await requireSession();
  const { companyId } = session.user;
  const { t, lang } = await getServerI18n();
  const query = (await searchParams) ?? {};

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
  const checkoutProvider = getConfiguredBillingCheckoutProvider();
  const isClientAdmin = session.user.role === ROLES.CLIENT_ADMIN;
  const canShowPlanPicker =
    checkoutProvider !== null &&
    isClientAdmin &&
    entitlements.plan.code !== "legacy" &&
    entitlements.effectiveStatus !== "active";
  const checkoutPlans = (["starter", "growth"] as const).map((code) => ({
    code,
    name: t(`billing.plan.${code}`),
    price: formatIdrCents(PLAN_CATALOG[code].monthlyPriceCents ?? 0, lang),
  }));

  const rawMockCheckout = typeof query.mockCheckout === "string" ? query.mockCheckout : null;
  const mockCheckoutId = rawMockCheckout === null ? null : Number(rawMockCheckout);
  let mockCheckout: {
    id: number;
    planCode: string;
    amountCents: number;
    status: string;
  } | null = null;
  if (
    checkoutProvider?.name === "mock" &&
    isClientAdmin &&
    mockCheckoutId !== null &&
    Number.isSafeInteger(mockCheckoutId) &&
    mockCheckoutId > 0
  ) {
    const [row] = await db
      .select({
        id: billingCheckoutSessions.id,
        planCode: billingCheckoutSessions.planCode,
        amountCents: billingCheckoutSessions.amountCents,
        status: billingCheckoutSessions.status,
      })
      .from(billingCheckoutSessions)
      .where(
        and(
          eq(billingCheckoutSessions.id, mockCheckoutId),
          eq(billingCheckoutSessions.companyId, companyId),
          eq(billingCheckoutSessions.provider, "mock"),
        ),
      )
      .limit(1);
    mockCheckout = row ?? null;
  }
  const checkoutStatus = typeof query.checkout === "string" ? query.checkout : null;
  const checkoutError = typeof query.checkoutError === "string" ? query.checkoutError : null;
  const showCheckoutBanner = checkoutProvider !== null;
  const checkoutErrorMessage =
    checkoutError === null
      ? null
      : checkoutError === "forbidden"
        ? t("billing.checkout.adminOnly")
        : t("billing.checkout.error");

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader titleKey="billing.title" descriptionKey="billing.description" />

      {showCheckoutBanner && checkoutStatus === "success" ? (
        <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-foreground">
          {t("billing.checkout.success")}
        </p>
      ) : null}
      {showCheckoutBanner && checkoutStatus === "cancelled" ? (
        <p className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
          {t("billing.checkout.cancelled")}
        </p>
      ) : null}
      {showCheckoutBanner && checkoutErrorMessage ? (
        <p role="alert" className="rounded-lg bg-status-critical-bg p-3 text-sm text-status-critical-fg">
          {checkoutErrorMessage}
        </p>
      ) : null}

      {mockCheckout && mockCheckout.status === "open" ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>{t("billing.checkout.mockTitle")}</CardTitle>
            <CardDescription>
              {t("billing.checkout.mockDescription", {
                plan: t(`billing.plan.${mockCheckout.planCode}`),
              })}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-muted/20 p-3 text-sm">
              <span className="text-muted-foreground">{t("billing.checkout.amount")}</span>
              <span className="font-heading text-xl font-semibold tabular-nums">
                {formatIdrCents(mockCheckout.amountCents, lang)}
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              <form action={completeMockCheckoutAction}>
                <input type="hidden" name="checkoutId" value={mockCheckout.id} />
                <button
                  type="submit"
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  {t("billing.checkout.simulated")}
                </button>
              </form>
              <form action={cancelMockCheckoutAction}>
                <input type="hidden" name="checkoutId" value={mockCheckout.id} />
                <button
                  type="submit"
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium transition-colors hover:bg-muted"
                >
                  {t("billing.checkout.cancel")}
                </button>
              </form>
            </div>
          </CardContent>
        </Card>
      ) : null}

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

          {canShowPlanPicker ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("billing.checkout.title")}</CardTitle>
                <CardDescription>{t("billing.checkout.description")}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {checkoutPlans.map((plan) => (
                    <form
                      key={plan.code}
                      action={startBillingCheckoutAction}
                      className="flex flex-col rounded-xl border border-border bg-background p-4"
                    >
                      <input type="hidden" name="planCode" value={plan.code} />
                      <h3 className="font-heading text-lg font-semibold">{plan.name}</h3>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {t("billing.pricePerMonth", { price: plan.price })} ·{" "}
                        {t("billing.priceExcludingTax")}
                      </p>
                      <button
                        type="submit"
                        className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                      >
                        {t("billing.checkout.choosePlan", { plan: plan.name })}
                      </button>
                    </form>
                  ))}
                </div>
                {checkoutProvider?.name === "mock" ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t("billing.checkout.testMode")}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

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

          {checkoutProvider === null ? (
            <p className="text-sm text-muted-foreground">{t("billing.upgradePending")}</p>
          ) : !isClientAdmin && entitlements.plan.code !== "legacy" && entitlements.effectiveStatus !== "active" ? (
            <p className="text-sm text-muted-foreground">{t("billing.checkout.adminOnly")}</p>
          ) : null}
        </>
      )}
    </main>
  );
}
