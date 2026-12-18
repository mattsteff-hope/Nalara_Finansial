"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { SUBSCRIPTION_STATUSES } from "@/lib/billing/entitlements";
import { FEATURE_KEYS, PLAN_CODES } from "@/lib/billing/plans";
import {
  setCompanyFeatureOverrideAction,
  updateCompanySubscriptionAction,
  type FeatureOverrideAdminState,
  type SubscriptionAdminState,
} from "../billing-actions";

type SubscriptionSnapshot = {
  planCode: string;
  status: string;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
} | null;

type OverrideSnapshot = {
  id: number;
  featureKey: string;
  enabled: boolean;
  reason: string;
  expiresAt: string | null;
  updatedAt: string;
};

/**
 * Platform-admin-only commercial controls. The page authorizes the platform
 * admin before rendering this panel; every server action independently checks
 * the same role and writes an application audit row in the same transaction
 * as the subscription/override change.
 */
export function BillingAdminPanel({
  companyId,
  subscription,
  overrides,
}: {
  companyId: number;
  subscription: SubscriptionSnapshot;
  overrides: OverrideSnapshot[];
}) {
  const { t, lang } = useLanguage();
  const [subscriptionState, subscriptionAction, subscriptionPending] = useActionState<
    SubscriptionAdminState,
    FormData
  >(updateCompanySubscriptionAction, undefined);
  const [overrideState, overrideAction, overridePending] = useActionState<
    FeatureOverrideAdminState,
    FormData
  >(setCompanyFeatureOverrideAction, undefined);
  const dateFormatter = new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", { dateStyle: "medium" });

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        {subscription ? (
          <>
            {t("billing.currentPlan")}: <strong>{t(`billing.plan.${subscription.planCode}`)}</strong>
            {" · "}
            {t("billing.statusLabel")}: <strong>{t(`billing.status.${subscription.status}`)}</strong>
          </>
        ) : (
          t("billing.noSubscription")
        )}
      </p>

      <form action={subscriptionAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
        <input type="hidden" name="companyId" value={companyId} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="billing-admin-plan">{t("billing.admin.plan")}</Label>
            <Select id="billing-admin-plan" name="planCode" defaultValue={subscription?.planCode ?? "starter"}>
              {PLAN_CODES.map((code) => (
                <option key={code} value={code}>
                  {t(`billing.plan.${code}`)}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="billing-admin-status">{t("billing.admin.status")}</Label>
            <Select id="billing-admin-status" name="status" defaultValue={subscription?.status ?? "active"}>
              {SUBSCRIPTION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`billing.status.${status}`)}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="billing-admin-trial-end">{t("billing.admin.trialEnd")}</Label>
            <Input
              id="billing-admin-trial-end"
              name="trialEndsAt"
              type="date"
              defaultValue={subscription?.trialEndsAt?.slice(0, 10) ?? ""}
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="billing-admin-subscription-reason">{t("billing.admin.reason")}</Label>
          <Input
            id="billing-admin-subscription-reason"
            name="reason"
            placeholder={t("billing.admin.reasonPlaceholder")}
            minLength={5}
            maxLength={500}
            required
          />
        </div>
        {subscriptionState?.error && (
          <p role="alert" className="text-sm text-destructive">
            {subscriptionState.error}
          </p>
        )}
        <Button type="submit" disabled={subscriptionPending} className="self-start">
          {subscriptionPending ? t("settingsAuth.saving") : t("billing.admin.save")}
        </Button>
      </form>

      <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <div>
          <h3 className="font-heading font-semibold">{t("billing.admin.override.title")}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t("billing.admin.override.description")}</p>
        </div>

        <form action={overrideAction} className="flex flex-col gap-3">
          <input type="hidden" name="companyId" value={companyId} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="billing-admin-feature">{t("billing.admin.override.feature")}</Label>
              <Select id="billing-admin-feature" name="featureKey" defaultValue={FEATURE_KEYS[0]}>
                {FEATURE_KEYS.map((feature) => (
                  <option key={feature} value={feature}>
                    {t(`billing.feature.${feature}`)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="billing-admin-mode">{t("billing.admin.override.mode")}</Label>
              <Select id="billing-admin-mode" name="mode" defaultValue="grant">
                <option value="grant">{t("billing.admin.override.mode.grant")}</option>
                <option value="revoke">{t("billing.admin.override.mode.revoke")}</option>
                <option value="clear">{t("billing.admin.override.mode.clear")}</option>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="billing-admin-expires">{t("billing.admin.override.expires")}</Label>
              <Input id="billing-admin-expires" name="expiresAt" type="date" />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="billing-admin-override-reason">{t("billing.admin.reason")}</Label>
            <Input
              id="billing-admin-override-reason"
              name="reason"
              placeholder={t("billing.admin.reasonPlaceholder")}
              minLength={5}
              maxLength={500}
              required
            />
          </div>
          {overrideState?.error && (
            <p role="alert" className="text-sm text-destructive">
              {overrideState.error}
            </p>
          )}
          <Button type="submit" disabled={overridePending} className="self-start">
            {overridePending ? t("settingsAuth.saving") : t("billing.admin.override.apply")}
          </Button>
        </form>

        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <h4 className="text-sm font-semibold">{t("billing.admin.override.existing")}</h4>
          {overrides.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("billing.admin.override.none")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {overrides.map((override) => (
                <li key={override.id} className="rounded-md border border-border px-3 py-2 text-sm">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium">{t(`billing.feature.${override.featureKey}`)}</span>
                    <span className={override.enabled ? "text-primary" : "text-destructive"}>
                      {override.enabled
                        ? t("billing.admin.override.granted")
                        : t("billing.admin.override.revoked")}
                    </span>
                    {override.expiresAt ? (
                      <span className="text-xs text-muted-foreground">
                        {t("billing.admin.override.expiresAt", {
                          date: dateFormatter.format(new Date(override.expiresAt)),
                        })}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-muted-foreground">{override.reason}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("billing.admin.override.updatedAt", {
                      date: dateFormatter.format(new Date(override.updatedAt)),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
