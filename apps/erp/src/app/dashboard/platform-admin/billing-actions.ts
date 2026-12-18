"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { companies, companyEntitlementOverrides, companySubscriptions } from "@nalara/db/schema";
import { requirePlatformAdmin } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";
import { isSubscriptionStatus } from "@/lib/billing/entitlements";
import { isFeatureKey, isPlanCode } from "@/lib/billing/plans";

export type SubscriptionAdminState = { error?: string } | undefined;
export type FeatureOverrideAdminState = { error?: string } | undefined;

/** Dates in the admin forms are UTC calendar days, stored at the end of that day. */
function parseUtcDateInput(raw: string): Date | null | "invalid" {
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "invalid";
  const parsed = new Date(`${raw}T23:59:59.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) return "invalid";
  return parsed;
}

function adminActor(
  session: Awaited<ReturnType<typeof requirePlatformAdmin>>,
  roleLabel: (role: string) => string,
  unknownLabel: string,
) {
  return `${session.user.name ?? session.user.email ?? unknownLabel} (${roleLabel("Nalara Platform Admin")})`;
}

export async function updateCompanySubscriptionAction(
  _prevState: SubscriptionAdminState,
  formData: FormData,
): Promise<SubscriptionAdminState> {
  const { t, roleLabel } = await getServerI18n();
  let session;
  try {
    session = await requirePlatformAdmin();
  } catch {
    return { error: t("projectAdmin.common.notAuthorized") };
  }

  const companyId = Number(formData.get("companyId"));
  const planCode = String(formData.get("planCode") ?? "");
  const status = String(formData.get("status") ?? "");
  const trialEndsRaw = String(formData.get("trialEndsAt") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  if (!Number.isInteger(companyId)) return { error: t("billing.admin.error.companyNotFound") };
  if (!isPlanCode(planCode)) return { error: t("billing.admin.error.plan") };
  if (!isSubscriptionStatus(status)) return { error: t("billing.admin.error.status") };
  if (reason.length < 5 || reason.length > 500) return { error: t("billing.admin.error.reason") };

  const trialEndsAt = parseUtcDateInput(trialEndsRaw);
  if (trialEndsAt === "invalid") return { error: t("billing.admin.error.trialDate") };
  if (status === "trialing" && !trialEndsAt) return { error: t("billing.admin.error.trialDateRequired") };

  const [company] = await db
    .select({ id: companies.id })
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);
  if (!company) return { error: t("billing.admin.error.companyNotFound") };

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(companySubscriptions)
      .values({
        companyId,
        planCode,
        status,
        trialEndsAt,
        trialStartedAt: status === "trialing" ? now : null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: companySubscriptions.companyId,
        set: { planCode, status, trialEndsAt, updatedAt: now },
      });

    await logAudit(tx, {
      companyId,
      userName: adminActor(session, roleLabel, t("projectAdmin.common.unknown")),
      action: t("billing.admin.audit.subscriptionAction"),
      detail: t("billing.admin.audit.subscriptionDetail", {
        plan: t(`billing.plan.${planCode}`),
        status: t(`billing.status.${status}`),
        reason,
      }),
    });
  });

  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/platform-admin/${companyId}`);
}

export async function setCompanyFeatureOverrideAction(
  _prevState: FeatureOverrideAdminState,
  formData: FormData,
): Promise<FeatureOverrideAdminState> {
  const { t, roleLabel } = await getServerI18n();
  let session;
  try {
    session = await requirePlatformAdmin();
  } catch {
    return { error: t("projectAdmin.common.notAuthorized") };
  }

  const companyId = Number(formData.get("companyId"));
  const featureKey = String(formData.get("featureKey") ?? "");
  const mode = String(formData.get("mode") ?? "");
  const expiresRaw = String(formData.get("expiresAt") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  if (!Number.isInteger(companyId)) return { error: t("billing.admin.error.companyNotFound") };
  if (!isFeatureKey(featureKey)) return { error: t("billing.admin.error.feature") };
  if (mode !== "grant" && mode !== "revoke" && mode !== "clear") {
    return { error: t("billing.admin.error.mode") };
  }
  if (reason.length < 5 || reason.length > 500) return { error: t("billing.admin.error.reason") };

  const expiresAt = parseUtcDateInput(expiresRaw);
  if (expiresAt === "invalid") return { error: t("billing.admin.error.expiresAt") };

  const [company] = await db
    .select({ id: companies.id })
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);
  if (!company) return { error: t("billing.admin.error.companyNotFound") };

  const now = new Date();
  const actor = adminActor(session, roleLabel, t("projectAdmin.common.unknown"));
  const featureLabel = t(`billing.feature.${featureKey}`);

  await db.transaction(async (tx) => {
    if (mode === "clear") {
      await tx
        .delete(companyEntitlementOverrides)
        .where(
          and(
            eq(companyEntitlementOverrides.companyId, companyId),
            eq(companyEntitlementOverrides.featureKey, featureKey),
          ),
        );
      await logAudit(tx, {
        companyId,
        userName: actor,
        action: t("billing.admin.audit.overrideClearAction"),
        detail: t("billing.admin.audit.overrideClearDetail", { feature: featureLabel, reason }),
      });
      return;
    }

    const enabled = mode === "grant";
    await tx
      .insert(companyEntitlementOverrides)
      .values({
        companyId,
        featureKey,
        enabled,
        reason,
        expiresAt,
        createdByUserId: session.user.id,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [companyEntitlementOverrides.companyId, companyEntitlementOverrides.featureKey],
        set: { enabled, reason, expiresAt, updatedAt: now },
      });

    await logAudit(tx, {
      companyId,
      userName: actor,
      action: t("billing.admin.audit.overrideAction"),
      detail: t("billing.admin.audit.overrideDetail", {
        mode: t(`billing.admin.override.mode.${mode}`),
        feature: featureLabel,
        reason,
        expires: expiresAt ? expiresAt.toISOString().slice(0, 10) : "-",
      }),
    });
  });

  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/platform-admin/${companyId}`);
}
