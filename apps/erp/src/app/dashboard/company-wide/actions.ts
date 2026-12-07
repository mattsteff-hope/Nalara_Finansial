"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@nalara/db";
import { companyWideSummary, emergencyBudgetRequests } from "@nalara/db/schema";
import { requireClientAdmin, requireSession } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

// ---------- Set/update the annual company-wide budget ----------
// "Built every October for the next fiscal year" per the spec, Client
// Admin only. Upserts one row per (companyId, fiscalYear).

const setBudgetSchema = z.object({
  fiscalYear: z.string().trim().regex(/^\d{4}$/, "Enter a 4-digit fiscal year, e.g. 2027."),
  totalBudget: z.string(),
});

export type CompanyWideFormState = { error?: string; success?: string } | undefined;

export async function setAnnualBudgetAction(_prevState: CompanyWideFormState, formData: FormData): Promise<CompanyWideFormState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const parsed = setBudgetSchema.safeParse({
    fiscalYear: formData.get("fiscalYear"),
    totalBudget: formData.get("totalBudget"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const totalBudgetCents = parseAmountToCents(parsed.data.totalBudget);
  if (totalBudgetCents === null || totalBudgetCents < 0) return { error: "Enter a valid, non-negative amount." };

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
      userName: actorName(session),
      action: "Company-wide budget set",
      detail: `FY${parsed.data.fiscalYear} original budget set to ${formatCents(totalBudgetCents)}.`,
    });
  });

  revalidatePath("/dashboard");
  return { success: `FY${parsed.data.fiscalYear} budget saved.` };
}

// ---------- Emergency Budget Addition request (any company member) ----------

const requestSchema = z.object({
  fiscalYear: z.string().trim().regex(/^\d{4}$/, "Enter a 4-digit fiscal year, e.g. 2027."),
  amount: z.string(),
  reason: z.string().trim().min(5, "Give a brief reason (at least 5 characters)."),
});

export async function requestEmergencyBudgetAction(_prevState: CompanyWideFormState, formData: FormData): Promise<CompanyWideFormState> {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const parsed = requestSchema.safeParse({
    fiscalYear: formData.get("fiscalYear"),
    amount: formData.get("amount"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const amountCents = parseAmountToCents(parsed.data.amount);
  if (amountCents === null || amountCents <= 0) return { error: "Enter a valid, positive amount." };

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
      userName: actorName(session),
      action: "Emergency budget requested",
      detail: `FY${parsed.data.fiscalYear}, ${formatCents(amountCents)}: ${parsed.data.reason}`,
    });
  });

  revalidatePath("/dashboard");
  return { success: "Request submitted for approval." };
}

// ---------- Client Admin approves/rejects an emergency request ----------
// Approval adds a *tracked adjustment on top of* the locked baseline, it
// never overwrites companyWideSummary.totalBudgetCents, per the spec.

const decideSchema = z.object({
  requestId: z.coerce.number().int(),
  decision: z.enum(["Approved", "Rejected"]),
});

export async function decideEmergencyBudgetAction(_prevState: CompanyWideFormState, formData: FormData): Promise<CompanyWideFormState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const parsed = decideSchema.safeParse({
    requestId: formData.get("requestId"),
    decision: formData.get("decision"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const [request] = await db
    .select()
    .from(emergencyBudgetRequests)
    .where(and(eq(emergencyBudgetRequests.id, parsed.data.requestId), eq(emergencyBudgetRequests.companyId, companyId)))
    .limit(1);
  if (!request) return { error: "Request not found." };
  if (request.status !== "Pending") return { error: "This request has already been decided." };

  if (parsed.data.decision === "Approved") {
    const [summary] = await db
      .select()
      .from(companyWideSummary)
      .where(and(eq(companyWideSummary.companyId, companyId), eq(companyWideSummary.fiscalYear, request.fiscalYear)))
      .limit(1);
    if (!summary) {
      return { error: `Set the FY${request.fiscalYear} original budget before approving emergency additions against it.` };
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
      userName: actorName(session),
      action: `Emergency budget ${parsed.data.decision.toLowerCase()}`,
      detail: `FY${request.fiscalYear} request for ${formatCents(request.amountCents)} (${request.reason}) ${parsed.data.decision.toLowerCase()}.`,
    });
  });

  revalidatePath("/dashboard");
}
