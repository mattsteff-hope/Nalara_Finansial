"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@nalara/db";
import { actuals, budgetLines, projects } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { logAudit, recalcContingencyLine } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";

/** Every action here re-checks project.companyId === session.user.companyId, tenant isolation is never assumed from the URL alone. */
async function requireProjectAccess(projectId: number) {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Your account isn't linked to a company.");

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.companyId, companyId)))
    .limit(1);
  if (!project) throw new Error("Project not found.");

  return { session, project };
}

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

// ---------- Add a Direct/Indirect budget line ----------

const addLineSchema = z.object({
  item: z.string().trim().min(2, "Item name must be at least 2 characters."),
  category: z.enum(["Direct", "Indirect"]),
  budget: z.string(),
  notes: z.string().trim().max(500).optional(),
});

export type BudgetLineFormState = { error?: string } | undefined;

export async function addBudgetLineAction(_prevState: BudgetLineFormState, formData: FormData): Promise<BudgetLineFormState> {
  const projectId = Number(formData.get("projectId"));
  if (!Number.isInteger(projectId)) return { error: "Invalid project." };

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const parsed = addLineSchema.safeParse({
    item: formData.get("item"),
    category: formData.get("category"),
    budget: formData.get("budget"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const budgetCents = parseAmountToCents(parsed.data.budget);
  if (budgetCents === null || budgetCents < 0) return { error: "Enter a valid, non-negative amount." };

  await db.transaction(async (tx) => {
    await tx.insert(budgetLines).values({
      projectId,
      item: parsed.data.item,
      category: parsed.data.category,
      budgetCents,
      notes: parsed.data.notes ?? null,
    });
    await recalcContingencyLine(tx, projectId);
    await logAudit(tx, {
      companyId: project.companyId,
      projectId,
      userName: actorName(session),
      action: "Budget line added",
      detail: `${parsed.data.category} line "${parsed.data.item}" added at ${formatCents(budgetCents, project.currency)}.`,
    });
  });

  revalidatePath(`/dashboard/projects/${projectId}`);
}

// ---------- Edit an existing Direct/Indirect line (item, budget, notes, status) ----------

const updateLineSchema = z.object({
  lineId: z.coerce.number().int(),
  item: z.string().trim().min(2, "Item name must be at least 2 characters."),
  budget: z.string(),
  status: z.enum(["Approved", "Pending", "Review", "Rejected"]),
  notes: z.string().trim().max(500).optional(),
});

export async function updateBudgetLineAction(_prevState: BudgetLineFormState, formData: FormData): Promise<BudgetLineFormState> {
  const projectId = Number(formData.get("projectId"));
  if (!Number.isInteger(projectId)) return { error: "Invalid project." };

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const parsed = updateLineSchema.safeParse({
    lineId: formData.get("lineId"),
    item: formData.get("item"),
    budget: formData.get("budget"),
    status: formData.get("status"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const budgetCents = parseAmountToCents(parsed.data.budget);
  if (budgetCents === null || budgetCents < 0) return { error: "Enter a valid, non-negative amount." };

  const [line] = await db
    .select()
    .from(budgetLines)
    .where(and(eq(budgetLines.id, parsed.data.lineId), eq(budgetLines.projectId, projectId)))
    .limit(1);
  if (!line) return { error: "Budget line not found." };
  if (line.isAutoContingency) return { error: "The Contingency line is calculated automatically and can't be edited directly." };

  await db.transaction(async (tx) => {
    await tx
      .update(budgetLines)
      .set({
        item: parsed.data.item,
        budgetCents,
        status: parsed.data.status,
        notes: parsed.data.notes ?? null,
        updatedAt: new Date(),
      })
      .where(eq(budgetLines.id, line.id));
    await recalcContingencyLine(tx, projectId);
    await logAudit(tx, {
      companyId: project.companyId,
      projectId,
      userName: actorName(session),
      action: "Budget line updated",
      detail: `"${line.item}" → "${parsed.data.item}", ${formatCents(line.budgetCents, project.currency)} → ${formatCents(budgetCents, project.currency)}, status: ${line.status} → ${parsed.data.status}.`,
    });
  });

  revalidatePath(`/dashboard/projects/${projectId}`);
}

// ---------- Remove a Direct/Indirect line ----------

export async function removeBudgetLineAction(_prevState: BudgetLineFormState, formData: FormData): Promise<BudgetLineFormState> {
  const projectId = Number(formData.get("projectId"));
  const lineId = Number(formData.get("lineId"));
  if (!Number.isInteger(projectId) || !Number.isInteger(lineId)) return { error: "Invalid request." };

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const [line] = await db
    .select()
    .from(budgetLines)
    .where(and(eq(budgetLines.id, lineId), eq(budgetLines.projectId, projectId)))
    .limit(1);
  if (!line) return { error: "Budget line not found." };
  if (line.isAutoContingency) return { error: "The Contingency line is calculated automatically and can't be removed directly." };

  await db.transaction(async (tx) => {
    await tx.delete(budgetLines).where(eq(budgetLines.id, lineId));
    await recalcContingencyLine(tx, projectId);
    await logAudit(tx, {
      companyId: project.companyId,
      projectId,
      userName: actorName(session),
      action: "Budget line removed",
      detail: `${line.category} line "${line.item}" (${formatCents(line.budgetCents, project.currency)}) removed.`,
    });
  });

  revalidatePath(`/dashboard/projects/${projectId}`);
}

// ---------- Log spend manually against a line ----------

const logSpendSchema = z.object({
  budgetLineId: z.coerce.number().int(),
  amount: z.string(),
  date: z.string().min(1, "Date is required."),
  note: z.string().trim().max(500).optional(),
});

export async function logSpendAction(_prevState: BudgetLineFormState, formData: FormData): Promise<BudgetLineFormState> {
  const projectId = Number(formData.get("projectId"));
  if (!Number.isInteger(projectId)) return { error: "Invalid project." };

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const parsed = logSpendSchema.safeParse({
    budgetLineId: formData.get("budgetLineId"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const amountCents = parseAmountToCents(parsed.data.amount);
  if (amountCents === null || amountCents <= 0) return { error: "Enter a valid, positive amount." };

  const [line] = await db
    .select()
    .from(budgetLines)
    .where(and(eq(budgetLines.id, parsed.data.budgetLineId), eq(budgetLines.projectId, projectId)))
    .limit(1);
  if (!line) return { error: "Budget line not found." };

  await db.transaction(async (tx) => {
    await tx.insert(actuals).values({
      budgetLineId: line.id,
      spendDate: parsed.data.date,
      amountCents,
      note: parsed.data.note ?? null,
      source: "manual",
    });
    await logAudit(tx, {
      companyId: project.companyId,
      projectId,
      userName: actorName(session),
      action: "Spend logged",
      detail: `${formatCents(amountCents, project.currency)} logged against "${line.item}"${parsed.data.note ? `: ${parsed.data.note}` : ""}.`,
    });
  });

  revalidatePath(`/dashboard/projects/${projectId}`);
}

// ---------- Import Data (CSV), confirm step ----------
// Parsing and fuzzy-matching happen client-side (see import-dialog.tsx),
// this action only receives the user-reviewed, final row set and is the
// one place that actually writes to the database, matching the spec's
// "always a proposed mapping the user reviews/corrects before anything
// posts" requirement.

const importRowSchema = z.discriminatedUnion("targetType", [
  z.object({
    targetType: z.literal("existing"),
    budgetLineId: z.number().int(),
    description: z.string(),
    amount: z.string(),
    date: z.string(),
  }),
  z.object({
    targetType: z.literal("new"),
    newItem: z.string().trim().min(1),
    newCategory: z.enum(["Direct", "Indirect"]),
    description: z.string(),
    amount: z.string(),
    date: z.string(),
  }),
]);

const importActualsSchema = z.object({
  rows: z.array(importRowSchema).min(1, "No rows to import."),
});

export type ImportActualsState = { error?: string; success?: string } | undefined;

export async function importActualsAction(_prevState: ImportActualsState, formData: FormData): Promise<ImportActualsState> {
  const projectId = Number(formData.get("projectId"));
  if (!Number.isInteger(projectId)) return { error: "Invalid project." };

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return { error: "Malformed import payload." };
  }

  const parsed = importActualsSchema.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid import data." };

  let postedCount = 0;
  let postedTotalCents = 0;
  let newLineCount = 0;

  await db.transaction(async (tx) => {
    for (const row of parsed.data.rows) {
      const amountCents = parseAmountToCents(row.amount);
      if (amountCents === null || amountCents <= 0) continue; // skip unparsable rows rather than aborting the whole import

      let budgetLineId: number;

      if (row.targetType === "existing") {
        const [line] = await tx
          .select({ id: budgetLines.id })
          .from(budgetLines)
          .where(and(eq(budgetLines.id, row.budgetLineId), eq(budgetLines.projectId, projectId)))
          .limit(1);
        if (!line) continue;
        budgetLineId = line.id;
      } else {
        const [newLine] = await tx
          .insert(budgetLines)
          .values({
            projectId,
            item: row.newItem,
            category: row.newCategory,
            budgetCents: 0,
            status: "Pending",
          })
          .returning({ id: budgetLines.id });
        budgetLineId = newLine.id;
        newLineCount++;
      }

      await tx.insert(actuals).values({
        budgetLineId,
        spendDate: row.date,
        amountCents,
        note: row.description,
        source: "import",
      });

      postedCount++;
      postedTotalCents += amountCents;
    }

    if (newLineCount > 0) {
      await recalcContingencyLine(tx, projectId);
    }

    await logAudit(tx, {
      companyId: project.companyId,
      projectId,
      userName: actorName(session),
      action: "Import Data",
      detail: `${postedCount} transaction(s) posted, totaling ${formatCents(postedTotalCents, project.currency)}${newLineCount > 0 ? `, ${newLineCount} new line item(s) created` : ""}.`,
    });
  });

  revalidatePath(`/dashboard/projects/${projectId}`);
  return { success: `Imported ${postedCount} transaction(s).` };
}
