"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@nalara/db";
import { projects } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";
import { getCompanyEntitlements } from "@/lib/billing/server";
import { hasFeature } from "@/lib/billing/entitlements";
import { fairUseLimitsForPlan, hasReachedFairUseLimit } from "@/lib/billing/fair-use";
import { countProjects } from "@/lib/billing/fair-use-server";

const createProjectSchema = z.object({
  name: z.string().trim().min(2),
  periodLabel: z.string().trim().max(120).optional(),
  currency: z.string().trim().length(3).default("IDR"),
  contingencyPercent: z.coerce.number().int().min(0).max(100),
});

export type CreateProjectState = { error?: string } | undefined;

/**
 * Any signed-in company member can create a project (matches the
 * prototype, which didn't gate project creation to Client Admin). Every
 * new project gets its auto-managed Contingency line the first time a
 * Direct/Indirect line is added, see recalcContingencyLine().
 */
export async function createProjectAction(_prevState: CreateProjectState, formData: FormData): Promise<CreateProjectState> {
  const { t } = await getServerI18n();
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) {
    return { error: t("pos.notLinked") };
  }

  const entitlements = await getCompanyEntitlements(companyId);
  if (!hasFeature(entitlements, "projects")) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.projects") }) };
  }
  const fairUseLimits = fairUseLimitsForPlan(entitlements.plan.code);
  if (
    fairUseLimits &&
    hasReachedFairUseLimit(await countProjects(companyId), fairUseLimits.projects)
  ) {
    return { error: t("billing.limit.projects", { limit: fairUseLimits.projects }) };
  }

  const parsed = createProjectSchema.safeParse({
    name: formData.get("name"),
    periodLabel: formData.get("periodLabel") || undefined,
    currency: (formData.get("currency") || "IDR").toString().toUpperCase(),
    contingencyPercent: formData.get("contingencyPercent") || 10,
  });

  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const message =
      field === "name"
        ? t("projectAdmin.projects.error.name")
        : field === "periodLabel"
          ? t("projectAdmin.projects.error.period")
          : field === "currency"
            ? t("projectAdmin.projects.error.currency")
            : field === "contingencyPercent"
              ? t("projectAdmin.projects.error.contingency")
              : t("projectAdmin.common.invalidInput");
    return { error: message };
  }

  let projectId: number | null = null;

  await db.transaction(async (tx) => {
    const [project] = await tx
      .insert(projects)
      .values({
        companyId,
        name: parsed.data.name,
        periodLabel: parsed.data.periodLabel ?? null,
        currency: parsed.data.currency,
        contingencyPercent: parsed.data.contingencyPercent,
      })
      .returning({ id: projects.id });

    projectId = project.id;

    await logAudit(tx, {
      companyId,
      projectId: project.id,
      userName: session.user.name ?? session.user.email ?? t("projectAdmin.common.unknown"),
      action: t("projectAdmin.audit.projectCreated"),
      detail: parsed.data.periodLabel
        ? t("projectAdmin.audit.projectCreatedDetailWithPeriod", {
            name: parsed.data.name,
            period: parsed.data.periodLabel,
          })
        : t("projectAdmin.audit.projectCreatedDetail", { name: parsed.data.name }),
    });
  });

  if (projectId) {
    redirect(`/dashboard/projects/${projectId}`);
  }
}
