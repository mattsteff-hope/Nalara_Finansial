"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@nalara/db";
import { companyWideSummary, emergencyBudgetRequests } from "@nalara/db/schema";
import { requireClientAdmin, requireSession } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";
import { companyHasFeature } from "@/lib/billing/server";

type Translate = (key: string, params?: Record<string, string | number>) => string;

function actorName(session: Awaited<ReturnType<typeof requireSession>>, unknownLabel: string) {
  return session.user.name ?? session.user.email ?? unknownLabel;
}

/** Translates a Zod issue whose message was set to a message key; never leaks raw Zod copy. */
function localizedIssue(t: Translate, issue: { message?: string } | undefined, fallbackKey: string) {
  const message = issue?.message;
  return message && message.startsWith("budgetOps.") ? t(message) : t(fallbackKey);
}

// ---------- Set/update the annual company-wide budget ----------
// "Built every October for the next fiscal year" per the spec, Client
// Admin only. Upserts one row per (companyId, fiscalYear).

const setBudgetSchema = z.object({
  fiscalYear: z
    .string({ error: "budgetOps.error.fiscalYear" })
    .trim()
    .regex(/^\d{4}$/, "budgetOps.error.fiscalYear"),
  totalBudget: z.string({ error: "budgetOps.error.invalidInput" }),
});

export type CompanyWideFormState = { error?: string; success?: string } | undefined;

export async function setAnnualBudgetAction(_prevState: CompanyWideFormState, formData: FormData): Promise<CompanyWideFormState> {
  const { t } = await getServerI18n();
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("pos.notLinked") };

  if (!(await companyHasFeature(companyId, "budgets"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.budgets") }) };
  }

  const parsed = setBudgetSchema.safeParse({
    fiscalYear: formData.get("fiscalYear"),
    totalBudget: formData.get("totalBudget"),
  });
  if (!parsed.success) return { error: localizedIssue(t, parsed.error.issues[0], "budgetOps.error.invalidInput") };

  const totalBudgetCents = parseAmountToCents(parsed.data.totalBudget);
  if (totalBudgetCents === null || totalBudgetCents < 0) return { error: t("budgetOps.error.nonNegativeAmount") };

  await db.transaction(async (tx) => {
    await tx
      .insert(companyWideSummary)
      .values({ companyId, fiscalYear: parsed.data.fiscalYear, totalBudgetCents })
      .onConflictDoUpdate({
        target: [companyWideSummary.companyId, companyWideSummary.fiscalYear],
        set: { totalBudgetCents },
      });

    await logAudit(tx, {
      companyId,
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t("budgetOps.audit.budgetSet"),
      detail: t("budgetOps.audit.budgetSetDetail", {
        year: parsed.data.fiscalYear,
        amount: formatCents(totalBudgetCents),
      }),
    });
  });

  revalidatePath("/dashboard");
  return { success: t("budgetOps.budget.saved", { year: parsed.data.fiscalYear }) };
}

// ---------- Emergency Budget Addition request (any company member) ----------

const requestSchema = z.object({
  fiscalYear: z
    .string({ error: "budgetOps.error.fiscalYear" })
    .trim()
    .regex(/^\d{4}$/, "budgetOps.error.fiscalYear"),
  amount: z.string({ error: "budgetOps.error.invalidInput" }),
  reason: z.string({ error: "budgetOps.error.reasonMin" }).trim().min(5, "budgetOps.error.reasonMin"),
});

export async function requestEmergencyBudgetAction(_prevState: CompanyWideFormState, formData: FormData): Promise<CompanyWideFormState> {
  const { t } = await getServerI18n();
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("pos.notLinked") };

  if (!(await companyHasFeature(companyId, "budgets"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.budgets") }) };
  }

  const parsed = requestSchema.safeParse({
    fiscalYear: formData.get("fiscalYear"),
    amount: formData.get("amount"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return { error: localizedIssue(t, parsed.error.issues[0], "budgetOps.error.invalidInput") };

  const amountCents = parseAmountToCents(parsed.data.amount);
  if (amountCents === null || amountCents <= 0) return { error: t("budgetOps.error.positiveAmount") };

  await db.transaction(async (tx) => {
    await tx.insert(emergencyBudgetRequests).values({
      companyId,
      fiscalYear: parsed.data.fiscalYear,
      amountCents,
      reason: parsed.data.reason,
      requestedByUserId: session.user.id,
    });

    await logAudit(tx, {
      companyId,
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t("budgetOps.audit.emergencyRequested"),
      detail: t("budgetOps.audit.emergencyRequestedDetail", {
        year: parsed.data.fiscalYear,
        amount: formatCents(amountCents),
        reason: parsed.data.reason,
      }),
    });
  });

  revalidatePath("/dashboard");
  return { success: t("budgetOps.emergency.submitted") };
}

// ---------- Client Admin approves/rejects an emergency request ----------
// Approval adds a *tracked adjustment on top of* the locked baseline, it
// never overwrites companyWideSummary.totalBudgetCents, per the spec.

const decideSchema = z.object({
  requestId: z.coerce.number({ error: "budgetOps.error.invalidInput" }).int("budgetOps.error.invalidInput"),
  decision: z.enum(["Approved", "Rejected"], { error: "budgetOps.error.invalidInput" }),
});

export async function decideEmergencyBudgetAction(_prevState: CompanyWideFormState, formData: FormData): Promise<CompanyWideFormState> {
  const { t } = await getServerI18n();
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("pos.notLinked") };

  if (!(await companyHasFeature(companyId, "budgets"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.budgets") }) };
  }

  const parsed = decideSchema.safeParse({
    requestId: formData.get("requestId"),
    decision: formData.get("decision"),
  });
  if (!parsed.success) return { error: localizedIssue(t, parsed.error.issues[0], "budgetOps.error.invalidInput") };

  const [request] = await db
    .select()
    .from(emergencyBudgetRequests)
    .where(and(eq(emergencyBudgetRequests.id, parsed.data.requestId), eq(emergencyBudgetRequests.companyId, companyId)))
    .limit(1);
  if (!request) return { error: t("budgetOps.error.requestNotFound") };
  if (request.status !== "Pending") return { error: t("budgetOps.error.requestDecided") };

  if (parsed.data.decision === "Approved") {
    const [summary] = await db
      .select()
      .from(companyWideSummary)
      .where(and(eq(companyWideSummary.companyId, companyId), eq(companyWideSummary.fiscalYear, request.fiscalYear)))
      .limit(1);
    if (!summary) {
      return { error: t("budgetOps.error.setBudgetFirst", { year: request.fiscalYear }) };
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(emergencyBudgetRequests)
      .set({ status: parsed.data.decision, decidedByUserId: session.user.id, decidedAt: new Date() })
      .where(eq(emergencyBudgetRequests.id, request.id));

    if (parsed.data.decision === "Approved") {
      await tx
        .update(companyWideSummary)
        .set({
          emergencyAdditionsYtdCents: sql`${companyWideSummary.emergencyAdditionsYtdCents} + ${request.amountCents}`,
          emergencyRequestsCount: sql`${companyWideSummary.emergencyRequestsCount} + 1`,
        })
        .where(and(eq(companyWideSummary.companyId, companyId), eq(companyWideSummary.fiscalYear, request.fiscalYear)));
    }

    await logAudit(tx, {
      companyId,
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t(
        parsed.data.decision === "Approved"
          ? "budgetOps.audit.emergencyApproved"
          : "budgetOps.audit.emergencyRejected",
      ),
      detail: t(
        parsed.data.decision === "Approved"
          ? "budgetOps.audit.emergencyApprovedDetail"
          : "budgetOps.audit.emergencyRejectedDetail",
        {
          year: request.fiscalYear,
          amount: formatCents(request.amountCents),
          reason: request.reason,
        },
      ),
    });
  });

  revalidatePath("/dashboard");
}
