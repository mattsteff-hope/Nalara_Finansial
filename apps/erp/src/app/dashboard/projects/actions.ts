"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@nalara/db";
import { projects } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";

const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters."),
  periodLabel: z.string().trim().max(120).optional(),
  currency: z.string().trim().length(3, "Use a 3-letter currency code, e.g. IDR.").default("IDR"),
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
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) {
    return { error: "Your account isn't linked to a company." };
  }

  const parsed = createProjectSchema.safeParse({
    name: formData.get("name"),
    periodLabel: formData.get("periodLabel") || undefined,
    currency: (formData.get("currency") || "IDR").toString().toUpperCase(),
    contingencyPercent: formData.get("contingencyPercent") || 10,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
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
      userName: session.user.name ?? session.user.email ?? "Unknown",
      action: "Project created",
      detail: `"${parsed.data.name}" created${parsed.data.periodLabel ? ` (${parsed.data.periodLabel})` : ""}.`,
    });
  });

  if (projectId) {
    redirect(`/dashboard/projects/${projectId}`);
  }
}
