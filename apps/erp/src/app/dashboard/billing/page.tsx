import { and, desc, eq } from "drizzle-orm";
import { Check, Clock3, X } from "lucide-react";
import { db } from "@nalara/db";
import { billingManualRequests, companies } from "@nalara/db/schema";
import { ROLES, requireSession } from "@nalara/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { getServerI18n } from "@/lib/lang-server";
import { getCompanyEntitlements } from "@/lib/billing/server";
import { FEATURE_KEYS, PLAN_CATALOG, isFeatureShipped } from "@/lib/billing/plans";
import { FAIR_USE_METRICS, fairUseLimitsForPlan } from "@/lib/billing/fair-use";
import { getFairUseUsage } from "@/lib/billing/fair-use-server";
import { formatIdrCents } from "@/lib/billing/price-format";
import { canUserReviewManualBilling } from "@/lib/billing/manual-billing";
import {
  approveManualBillingRequestAction,
  rejectManualBillingRequestAction,
  submitManualBillingRequestAction,
  withdrawManualBillingRequestAction,
} from "./actions";

/**
 * Commercial plan state (Workstream B2/B4). Paid activation is currently
 * handled by a manual request/review queue: a Client Admin submits a request
 * for a public plan and an explicitly flagged billing reviewer checks payment
 * and approves or rejects it. No automated provider is wired in this release.
 */
export default async function BillingPage({
  searchParams,
}: {
  searchParams?: Promise<{
    billingRequest?: string | string[];
    billingReview?: string | string[];
    billingError?: string | string[];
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

  const isClientAdmin = session.user.role === ROLES.CLIENT_ADMIN;
  const isReviewer = await canUserReviewManualBilling(session.user.id);

  const [pendingRequest] = await db
    .select({
      id: billingManualRequests.id,
      planCode: billingManualRequests.planCode,
      amountCents: billingManualRequests.amountCents,
      paymentReference: billingManualRequests.paymentReference,
      createdAt: billingManualRequests.createdAt,
      status: billingManualRequests.status,
    })
    .from(billingManualRequests)
    .where(and(eq(billingManualRequests.companyId, companyId), eq(billingManualRequests.status, "pending")))
    .limit(1);

  const pendingReviewRequests = isReviewer
    ? await db
        .select({
          id: billingManualRequests.id,
          companyId: billingManualRequests.companyId,
          companyName: companies.name,
          planCode: billingManualRequests.planCode,
          amountCents: billingManualRequests.amountCents,
          paymentReference: billingManualRequests.paymentReference,
          createdAt: billingManualRequests.createdAt,
        })
        .from(billingManualRequests)
        .innerJoin(companies, eq(billingManualRequests.companyId, companies.id))
        .where(eq(billingManualRequests.status, "pending"))
        .orderBy(desc(billingManualRequests.createdAt))
        .limit(100)
    : [];

  const planRank: Record<string, number> = { starter: 0, growth: 1 };
  const availablePlanCodes = (["starter", "growth"] as const).filter((code) => {
    if (entitlements.plan.code === "legacy") return false;
    if (entitlements.effectiveStatus === "active") {
      return planRank[code] > (planRank[entitlements.plan.code] ?? 0);
    }
    return true;
  });
  const offerPlanPicker =
    isClientAdmin && pendingRequest === undefined && availablePlanCodes.length > 0;
  const manualPlans = availablePlanCodes.map((code) => ({
    code,
    name: t(`billing.plan.${code}`),
    price: formatIdrCents(PLAN_CATALOG[code].monthlyPriceCents ?? 0, lang),
  }));

  const billingRequest = typeof query.billingRequest === "string" ? query.billingRequest : null;
  const billingReview = typeof query.billingReview === "string" ? query.billingReview : null;
  const billingError = typeof query.billingError === "string" ? query.billingError : null;
  const billingErrorMessage =
    billingError === null
      ? null
      : billingError === "pending_exists"
        ? t("billing.manual.error.pendingExists")
        : billingError === "forbidden"
          ? t("billing.manual.error.forbidden")
          : billingError === "invalid_reference"
            ? t("billing.manual.error.invalidReference")
            : billingError === "invalid_note"
              ? t("billing.manual.error.invalidNote")
              : t("billing.manual.error.generic");

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader titleKey="billing.title" descriptionKey="billing.description" />

      {billingRequest === "submitted" ? (
        <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-foreground">
          {t("billing.manual.submitted")}
        </p>
      ) : null}
      {billingRequest === "withdrawn" ? (
        <p className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
          {t("billing.manual.withdrawn")}
        </p>
      ) : null}
      {isReviewer && billingReview === "approved" ? (
        <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-foreground">
          {t("billing.manual.reviewApproved")}
        </p>
      ) : null}
      {isReviewer && billingReview === "rejected" ? (
        <p className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
          {t("billing.manual.reviewRejected")}
        </p>
      ) : null}
      {billingErrorMessage ? (
        <p role="alert" className="rounded-lg bg-status-critical-bg p-3 text-sm text-status-critical-fg">
          {billingErrorMessage}
        </p>
      ) : null}

      {isReviewer ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>{t("billing.manual.reviewTitle")}</CardTitle>
            <CardDescription>{t("billing.manual.reviewDescription")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {pendingReviewRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("billing.manual.noPending")}</p>
            ) : (
              pendingReviewRequests.map((request) => (
                <div key={request.id} className="rounded-xl border border-border bg-background p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{request.companyName}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {t("billing.manual.reviewRequest", {
                          id: request.id,
                          plan: t(`billing.plan.${request.planCode}`),
                          date: dateFormatter.format(request.createdAt),
                        })}
                      </p>
                    </div>
                    <p className="font-heading text-lg font-semibold tabular-nums">
                      {formatIdrCents(request.amountCents, lang)}
                    </p>
                  </div>
                  {request.paymentReference ? (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {t("billing.manual.paymentReferenceLabel")}: {request.paymentReference}
                    </p>
                  ) : null}
                  <form action={approveManualBillingRequestAction} className="mt-4 flex flex-col gap-3">
                    <input type="hidden" name="requestId" value={request.id} />
                    <label className="flex flex-col gap-1.5 text-sm">
                      <span className="text-muted-foreground">{t("billing.manual.decisionNote")}</span>
                      <input
                        type="text"
                        name="decisionNote"
                        maxLength={500}
                        placeholder={t("billing.manual.decisionNotePlaceholder")}
                        className="h-9 rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                      >
                        {t("billing.manual.approve")}
                      </button>
                      <button
                        type="submit"
                        formAction={rejectManualBillingRequestAction}
                        className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-background px-3.5 text-sm font-medium transition-colors hover:bg-muted"
                      >
                        {t("billing.manual.reject")}
                      </button>
                    </div>
                  </form>
                </div>
              ))
            )}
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

          {pendingRequest ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("billing.manual.pendingTitle")}</CardTitle>
                <CardDescription>{t("billing.manual.pendingDescription")}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="grid gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-muted-foreground">{t("billing.manual.planLabel")}</p>
                    <p className="mt-1 font-medium">{t(`billing.plan.${pendingRequest.planCode}`)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{t("billing.manual.amount")}</p>
                    <p className="mt-1 font-medium tabular-nums">{formatIdrCents(pendingRequest.amountCents, lang)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{t("billing.manual.submittedLabel")}</p>
                    <p className="mt-1 font-medium">{dateFormatter.format(pendingRequest.createdAt)}</p>
                  </div>
                </div>
                {pendingRequest.paymentReference ? (
                  <p className="text-sm text-muted-foreground">
                    {t("billing.manual.paymentReferenceLabel")}: {pendingRequest.paymentReference}
                  </p>
                ) : null}
                {isClientAdmin ? (
                  <form action={withdrawManualBillingRequestAction}>
                    <input type="hidden" name="requestId" value={pendingRequest.id} />
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-background px-3.5 text-sm font-medium transition-colors hover:bg-muted"
                    >
                      {t("billing.manual.withdraw")}
                    </button>
                  </form>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {offerPlanPicker ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("billing.manual.planTitle")}</CardTitle>
                <CardDescription>{t("billing.manual.planDescription")}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {manualPlans.map((plan) => (
                    <form
                      key={plan.code}
                      action={submitManualBillingRequestAction}
                      className="flex flex-col rounded-xl border border-border bg-background p-4"
                    >
                      <input type="hidden" name="planCode" value={plan.code} />
                      <h3 className="font-heading text-lg font-semibold">{plan.name}</h3>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {t("billing.pricePerMonth", { price: plan.price })} ·{" "}
                        {t("billing.priceExcludingTax")}
                      </p>
                      <label className="mt-4 flex flex-col gap-1.5 text-sm">
                        <span className="text-muted-foreground">{t("billing.manual.paymentReferenceLabel")}</span>
                        <input
                          type="text"
                          name="paymentReference"
                          maxLength={200}
                          placeholder={t("billing.manual.paymentReferencePlaceholder")}
                          className="h-9 rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <button
                        type="submit"
                        className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                      >
                        {t("billing.manual.requestPlan", { plan: plan.name })}
                      </button>
                    </form>
                  ))}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t("billing.manual.planNote")}
                </p>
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

          {!isClientAdmin && entitlements.plan.code !== "legacy" ? (
            <p className="text-sm text-muted-foreground">{t("billing.manual.adminOnly")}</p>
          ) : null}
        </>
      )}
    </main>
  );
}
