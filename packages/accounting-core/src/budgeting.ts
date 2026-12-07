import { and, eq, inArray, sql } from "drizzle-orm";
import type { db as dbInstance } from "@nalara/db";
import { auditLog, budgetLines, projects } from "@nalara/db/schema";

/** The Drizzle transaction type, inferred once here so every Server Action shares it. */
export type Tx = Parameters<Parameters<typeof dbInstance.transaction>[0]>[0];

/**
 * Appends an audit_log row. Always call this from inside the same
 * transaction as the mutation it's recording, per architecture rule #1
 * (ACID) and the Integrity pillar, an action and its audit trail must
 * commit or roll back together, never one without the other.
 */
export async function logAudit(
  tx: Tx,
  params: { companyId: number; projectId?: number | null; userName: string; action: string; detail?: string },
) {
  await tx.insert(auditLog).values({
    companyId: params.companyId,
    projectId: params.projectId ?? null,
    userName: params.userName,
    action: params.action,
    detail: params.detail ?? null,
  });
}

export type BudgetHealthStatus = "on-track" | "near-limit" | "over-budget";

/**
 * Spec's status thresholds: On Track (<90% used), Near Limit (>=90%,
 * still positive remaining), Over Budget (negative remaining).
 */
export function budgetHealthStatus(budgetCents: number, actualCents: number): BudgetHealthStatus {
  if (actualCents > budgetCents) return "over-budget";
  if (budgetCents <= 0) return "on-track";
  const usedRatio = actualCents / budgetCents;
  if (usedRatio >= 0.9) return "near-limit";
  return "on-track";
}

/**
 * Recomputes the one auto-managed Contingency budget_lines row for a
 * project as contingencyPercent% of the sum of its Direct + Indirect
 * line budgets, creating that row on first use. Call this inside the
 * same transaction after any insert/update/delete that touches a
 * Direct/Indirect line's budgetCents or category. "Contingency is
 * auto-calculated, never manually created" per the spec.
 */
export async function recalcContingencyLine(tx: Tx, projectId: number) {
  const [project] = await tx.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project) return;

  const [sumRow] = await tx
    .select({ total: sql<string>`COALESCE(SUM(${budgetLines.budgetCents}), 0)` })
    .from(budgetLines)
    .where(
      and(
        eq(budgetLines.projectId, projectId),
        inArray(budgetLines.category, ["Direct", "Indirect"]),
      ),
    );

  const baseCents = Number(sumRow?.total ?? 0);
  const contingencyCents = Math.round((project.contingencyPercent / 100) * baseCents);

  const [existing] = await tx
    .select({ id: budgetLines.id })
    .from(budgetLines)
    .where(and(eq(budgetLines.projectId, projectId), eq(budgetLines.isAutoContingency, true)))
    .limit(1);

  if (existing) {
    await tx
      .update(budgetLines)
      .set({ budgetCents: contingencyCents, updatedAt: new Date() })
      .where(eq(budgetLines.id, existing.id));
  } else {
    await tx.insert(budgetLines).values({
      projectId,
      item: "Contingency Reserve",
      category: "Contingency",
      budgetCents: contingencyCents,
      status: "Approved",
      isAutoContingency: true,
    });
  }
}
