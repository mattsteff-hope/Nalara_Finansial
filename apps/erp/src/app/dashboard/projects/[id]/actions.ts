"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@nalara/db";
import { actuals, budgetLines, projects } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { logAudit, recalcContingencyLine } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";
import { companyHasFeature } from "@/lib/billing/server";

type Translator = Awaited<ReturnType<typeof getServerI18n>>["t"];

/** Marker so callers can tell a missing company link from a missing project or an auth failure. */
class CompanyLinkError extends Error {}
class ProjectNotFoundError extends Error {}
class FeatureNotIncludedError extends Error {}

/** Every action here re-checks project.companyId === session.user.companyId, tenant isolation is never assumed from the URL alone. */
async function requireProjectAccess(projectId: number) {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) throw new CompanyLinkError();

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.companyId, companyId)))
    .limit(1);
  if (!project) throw new ProjectNotFoundError();

  if (!(await companyHasFeature(companyId, "projects"))) throw new FeatureNotIncludedError();

  return { session, project };
}

function accessError(t: Translator, error: unknown) {
  if (error instanceof CompanyLinkError) return t("pos.notLinked");
  if (error instanceof ProjectNotFoundError) return t("projectAdmin.common.projectNotFound");
  if (error instanceof FeatureNotIncludedError) {
    return t("billing.error.featureNotIncluded", { feature: t("billing.feature.projects") });
  }
  return t("projectAdmin.common.notAuthorized");
}

const CATEGORY_KEYS: Record<string, string> = {
  Direct: "projectAdmin.category.Direct",
  Indirect: "projectAdmin.category.Indirect",
  Contingency: "projectAdmin.category.Contingency",
};

const STATUS_KEYS: Record<string, string> = {
  Pending: "projectAdmin.lineStatus.Pending",
  Review: "projectAdmin.lineStatus.Review",
  Approved: "projectAdmin.lineStatus.Approved",
  Rejected: "projectAdmin.lineStatus.Rejected",
};

function localizedCategory(t: Translator, category: string) {
  const key = CATEGORY_KEYS[category];
  return key ? t(key) : category;
}

function localizedStatus(t: Translator, status: string) {
  const key = STATUS_KEYS[status];
  return key ? t(key) : status;
}

function actorName(session: Awaited<ReturnType<typeof requireSession>>, unknownLabel: string) {
  return session.user.name ?? session.user.email ?? unknownLabel;
}

// ---------- Add a Direct/Indirect budget line ----------

const addLineSchema = z.object({
  item: z.string().trim().min(2),
  category: z.enum(["Direct", "Indirect"]),
  budget: z.string(),
  notes: z.string().trim().max(500).optional(),
});

export type BudgetLineFormState = { error?: string } | undefined;

export async function addBudgetLineAction(_prevState: BudgetLineFormState, formData: FormData): Promise<BudgetLineFormState> {
  const { t } = await getServerI18n();
  const projectId = Number(formData.get("projectId"));
  if (!Number.isInteger(projectId)) return { error: t("projectAdmin.common.invalidProject") };

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: accessError(t, error) };
  }

  const parsed = addLineSchema.safeParse({
    item: formData.get("item"),
    category: formData.get("category"),
    budget: formData.get("budget"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return {
      error:
        field === "item"
          ? t("projectAdmin.lines.error.item")
          : field === "category"
            ? t("projectAdmin.lines.error.category")
            : field === "notes"
              ? t("projectAdmin.lines.error.notes")
              : t("projectAdmin.common.invalidInput"),
    };
  }

  const budgetCents = parseAmountToCents(parsed.data.budget);
  if (budgetCents === null || budgetCents < 0) return { error: t("projectAdmin.lines.error.amount") };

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
      userName: actorName(session, t("projectAdmin.common.unknown")),
      action: t("projectAdmin.audit.lineAdded"),
      detail: t("projectAdmin.audit.lineAddedDetail", {
        category: localizedCategory(t, parsed.data.category),
        item: parsed.data.item,
        amount: formatCents(budgetCents, project.currency),
      }),
    });
  });

  revalidatePath(`/dashboard/projects/${projectId}`);
}

// ---------- Edit an existing Direct/Indirect line (item, budget, notes, status) ----------

const updateLineSchema = z.object({
  lineId: z.coerce.number().int(),
  item: z.string().trim().min(2),
  budget: z.string(),
  status: z.enum(["Approved", "Pending", "Review", "Rejected"]),
  notes: z.string().trim().max(500).optional(),
});

export async function updateBudgetLineAction(_prevState: BudgetLineFormState, formData: FormData): Promise<BudgetLineFormState> {
  const { t } = await getServerI18n();
  const projectId = Number(formData.get("projectId"));
  if (!Number.isInteger(projectId)) return { error: t("projectAdmin.common.invalidProject") };

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: accessError(t, error) };
  }

  const parsed = updateLineSchema.safeParse({
    lineId: formData.get("lineId"),
    item: formData.get("item"),
    budget: formData.get("budget"),
    status: formData.get("status"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return {
      error:
        field === "item"
          ? t("projectAdmin.lines.error.item")
          : field === "status"
            ? t("projectAdmin.lines.error.status")
            : field === "notes"
              ? t("projectAdmin.lines.error.notes")
              : t("projectAdmin.common.invalidInput"),
    };
  }

  const budgetCents = parseAmountToCents(parsed.data.budget);
  if (budgetCents === null || budgetCents < 0) return { error: t("projectAdmin.lines.error.amount") };

  const [line] = await db
    .select()
    .from(budgetLines)
    .where(and(eq(budgetLines.id, parsed.data.lineId), eq(budgetLines.projectId, projectId)))
    .limit(1);
  if (!line) return { error: t("projectAdmin.lines.error.notFound") };
  if (line.isAutoContingency) return { error: t("projectAdmin.lines.error.contingencyEdit") };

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
      userName: actorName(session, t("projectAdmin.common.unknown")),
      action: t("projectAdmin.audit.lineUpdated"),
      detail: t("projectAdmin.audit.lineUpdatedDetail", {
        oldItem: line.item,
        newItem: parsed.data.item,
        oldAmount: formatCents(line.budgetCents, project.currency),
        newAmount: formatCents(budgetCents, project.currency),
        oldStatus: localizedStatus(t, line.status),
        newStatus: localizedStatus(t, parsed.data.status),
      }),
    });
  });

  revalidatePath(`/dashboard/projects/${projectId}`);
}

// ---------- Remove a Direct/Indirect line ----------

export async function removeBudgetLineAction(_prevState: BudgetLineFormState, formData: FormData): Promise<BudgetLineFormState> {
  const { t } = await getServerI18n();
  const projectId = Number(formData.get("projectId"));
  const lineId = Number(formData.get("lineId"));
  if (!Number.isInteger(projectId) || !Number.isInteger(lineId)) {
    return { error: t("projectAdmin.common.invalidRequest") };
  }

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: accessError(t, error) };
  }

  const [line] = await db
    .select()
    .from(budgetLines)
    .where(and(eq(budgetLines.id, lineId), eq(budgetLines.projectId, projectId)))
    .limit(1);
  if (!line) return { error: t("projectAdmin.lines.error.notFound") };
  if (line.isAutoContingency) return { error: t("projectAdmin.lines.error.contingencyRemove") };

  await db.transaction(async (tx) => {
    await tx.delete(budgetLines).where(eq(budgetLines.id, lineId));
    await recalcContingencyLine(tx, projectId);
    await logAudit(tx, {
      companyId: project.companyId,
      projectId,
      userName: actorName(session, t("projectAdmin.common.unknown")),
      action: t("projectAdmin.audit.lineRemoved"),
      detail: t("projectAdmin.audit.lineRemovedDetail", {
        category: localizedCategory(t, line.category),
        item: line.item,
        amount: formatCents(line.budgetCents, project.currency),
      }),
    });
  });

  revalidatePath(`/dashboard/projects/${projectId}`);
}

// ---------- Log spend manually against a line ----------

const logSpendSchema = z.object({
  budgetLineId: z.coerce.number().int(),
  amount: z.string(),
  date: z.string().min(1),
  note: z.string().trim().max(500).optional(),
});

export async function logSpendAction(_prevState: BudgetLineFormState, formData: FormData): Promise<BudgetLineFormState> {
  const { t } = await getServerI18n();
  const projectId = Number(formData.get("projectId"));
  if (!Number.isInteger(projectId)) return { error: t("projectAdmin.common.invalidProject") };

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: accessError(t, error) };
  }

  const parsed = logSpendSchema.safeParse({
    budgetLineId: formData.get("budgetLineId"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || undefined,
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return {
      error:
        field === "date"
          ? t("projectAdmin.spend.error.date")
          : field === "note"
            ? t("projectAdmin.spend.error.note")
            : t("projectAdmin.common.invalidInput"),
    };
  }

  const amountCents = parseAmountToCents(parsed.data.amount);
  if (amountCents === null || amountCents <= 0) return { error: t("projectAdmin.spend.error.amount") };

  const [line] = await db
    .select()
    .from(budgetLines)
    .where(and(eq(budgetLines.id, parsed.data.budgetLineId), eq(budgetLines.projectId, projectId)))
    .limit(1);
  if (!line) return { error: t("projectAdmin.lines.error.notFound") };

  await db.transaction(async (tx) => {
    await tx.insert(actuals).values({
      budgetLineId: line.id,
      spendDate: parsed.data.date,
      amountCents,
      note: parsed.data.note ?? null,
      source: "manual",
    });
    const amount = formatCents(amountCents, project.currency);
    await logAudit(tx, {
      companyId: project.companyId,
      projectId,
      userName: actorName(session, t("projectAdmin.common.unknown")),
      action: t("projectAdmin.audit.spendLogged"),
      detail: parsed.data.note
        ? t("projectAdmin.audit.spendLoggedDetailWithNote", {
            amount,
            item: line.item,
            note: parsed.data.note,
          })
        : t("projectAdmin.audit.spendLoggedDetail", { amount, item: line.item }),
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
  rows: z.array(importRowSchema).min(1),
});

export type ImportActualsState = { error?: string; success?: string } | undefined;

export async function importActualsAction(_prevState: ImportActualsState, formData: FormData): Promise<ImportActualsState> {
  const { t, tCount } = await getServerI18n();
  const projectId = Number(formData.get("projectId"));
  if (!Number.isInteger(projectId)) return { error: t("projectAdmin.common.invalidProject") };

  let session, project;
  try {
    ({ session, project } = await requireProjectAccess(projectId));
  } catch (error) {
    return { error: accessError(t, error) };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return { error: t("projectAdmin.import.error.malformed") };
  }

  const parsed = importActualsSchema.safeParse(payload);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const noRows = issue !== undefined && issue.path.length === 1 && issue.path[0] === "rows";
    return { error: noRows ? t("projectAdmin.import.error.noRows") : t("projectAdmin.import.error.invalid") };
  }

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
      userName: actorName(session, t("projectAdmin.common.unknown")),
      action: t("projectAdmin.audit.importAction"),
      detail: `${tCount("projectAdmin.audit.importPosted", postedCount, {
        total: formatCents(postedTotalCents, project.currency),
      })}${newLineCount > 0 ? ` ${tCount("projectAdmin.audit.importNewLines", newLineCount)}` : ""}`,
    });
  });

  revalidatePath(`/dashboard/projects/${projectId}`);
  return { success: tCount("projectAdmin.import.success", postedCount) };
}
