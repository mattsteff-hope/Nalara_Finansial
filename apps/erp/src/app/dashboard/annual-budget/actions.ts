"use server";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@nalara/db";
import { chartOfAccounts, companyBudgetLines } from "@nalara/db/schema";
import { requireClientAdmin, requireSession } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { seedDefaultChartOfAccounts } from "@nalara/accounting-core";
import { COA_TEMPLATE_OPTIONS, type CoaTemplateKey } from "@nalara/accounting-core";
import { postJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

async function requireCompanyId() {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Your account isn't linked to a company.");
  return { session, companyId };
}

export type CompanyBudgetLineFormState = { error?: string } | undefined;

// ---------- Seed the default Indonesian PSAK/tax Chart of Accounts ----------
// Exposed as an explicit action (in addition to running automatically at
// signup) so companies created before this feature existed can still get
// the default template with one click. Idempotent — a no-op if the
// company already has any accounts.

export async function seedChartOfAccountsAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const templateRaw = formData.get("coaTemplate");
  const templateKey: CoaTemplateKey = COA_TEMPLATE_OPTIONS.some((opt) => opt.key === templateRaw)
    ? (templateRaw as CoaTemplateKey)
    : "umum";

  await db.transaction(async (tx) => {
    const count = await seedDefaultChartOfAccounts(tx, companyId, templateKey);
    if (count > 0) {
      const templateLabel = COA_TEMPLATE_OPTIONS.find((opt) => opt.key === templateKey)?.labelEn ?? "General";
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Chart of Accounts seeded",
        detail: `${count} account(s) created from the "${templateLabel}" Indonesian PSAK/tax template.`,
      });
    }
  });

  revalidatePath("/dashboard/annual-budget");
}

// ---------- Add a budget line for a Chart of Accounts account ----------

const addLineSchema = z.object({
  fiscalYear: z.string().trim().regex(/^\d{4}$/, "Enter a 4-digit fiscal year, e.g. 2027."),
  coaAccountId: z.coerce.number().int(),
  budget: z.string(),
  notes: z.string().trim().max(500).optional(),
});

export async function addCompanyBudgetLineAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const parsed = addLineSchema.safeParse({
    fiscalYear: formData.get("fiscalYear"),
    coaAccountId: formData.get("coaAccountId"),
    budget: formData.get("budget"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const budgetCents = parseAmountToCents(parsed.data.budget);
  if (budgetCents === null || budgetCents < 0) return { error: "Enter a valid, non-negative amount." };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, parsed.data.coaAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: "Account not found." };

  const [existingLine] = await db
    .select({ id: companyBudgetLines.id })
    .from(companyBudgetLines)
    .where(
      and(
        eq(companyBudgetLines.companyId, companyId),
        eq(companyBudgetLines.fiscalYear, parsed.data.fiscalYear),
        eq(companyBudgetLines.coaAccountId, account.id),
      ),
    )
    .limit(1);
  if (existingLine) {
    return { error: `"${account.nameEn}" already has a budget line for FY${parsed.data.fiscalYear}, edit it instead of adding another.` };
  }

  await db.transaction(async (tx) => {
    await tx.insert(companyBudgetLines).values({
      companyId,
      fiscalYear: parsed.data.fiscalYear,
      coaAccountId: account.id,
      budgetCents,
      notes: parsed.data.notes ?? null,
    });
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Annual budget line added",
      detail: `${account.code} ${account.nameEn} budgeted at ${formatCents(budgetCents)} for FY${parsed.data.fiscalYear}.`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

// ---------- Edit an existing company budget line ----------

const updateLineSchema = z.object({
  lineId: z.coerce.number().int(),
  budget: z.string(),
  status: z.enum(["Approved", "Pending", "Review", "Rejected"]),
  notes: z.string().trim().max(500).optional(),
});

export async function updateCompanyBudgetLineAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const parsed = updateLineSchema.safeParse({
    lineId: formData.get("lineId"),
    budget: formData.get("budget"),
    status: formData.get("status"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const budgetCents = parseAmountToCents(parsed.data.budget);
  if (budgetCents === null || budgetCents < 0) return { error: "Enter a valid, non-negative amount." };

  const [line] = await db
    .select()
    .from(companyBudgetLines)
    .where(and(eq(companyBudgetLines.id, parsed.data.lineId), eq(companyBudgetLines.companyId, companyId)))
    .limit(1);
  if (!line) return { error: "Budget line not found." };

  const [account] = await db.select().from(chartOfAccounts).where(eq(chartOfAccounts.id, line.coaAccountId)).limit(1);

  await db.transaction(async (tx) => {
    await tx
      .update(companyBudgetLines)
      .set({ budgetCents, status: parsed.data.status, notes: parsed.data.notes ?? null, updatedAt: new Date() })
      .where(eq(companyBudgetLines.id, line.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Annual budget line updated",
      detail: `${account?.code ?? ""} ${account?.nameEn ?? "Account"}: ${formatCents(line.budgetCents)} → ${formatCents(budgetCents)}, status: ${line.status} → ${parsed.data.status}.`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

// ---------- Remove a company budget line ----------

export async function removeCompanyBudgetLineAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const lineId = Number(formData.get("lineId"));
  if (!Number.isInteger(lineId)) return { error: "Invalid request." };

  const [line] = await db
    .select()
    .from(companyBudgetLines)
    .where(and(eq(companyBudgetLines.id, lineId), eq(companyBudgetLines.companyId, companyId)))
    .limit(1);
  if (!line) return { error: "Budget line not found." };

  const [account] = await db.select().from(chartOfAccounts).where(eq(chartOfAccounts.id, line.coaAccountId)).limit(1);

  await db.transaction(async (tx) => {
    await tx.delete(companyBudgetLines).where(eq(companyBudgetLines.id, lineId));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Annual budget line removed",
      detail: `${account?.code ?? ""} ${account?.nameEn ?? "Account"} (${formatCents(line.budgetCents)}, FY${line.fiscalYear}) removed.`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

// ---------- Log spend against a company budget line ----------
// Moved to ../accounting/actions.ts (Phase 10): "Log spend" now posts a
// real double-entry journal entry (debit the budget line's account,
// credit a chosen bank/cash account, optional PPN Masukan line) instead
// of a company_budget_actuals row. See LogSpendForm's import.

// ---------- Chart of Accounts management ----------
// Add/edit/deactivate/reorder individual accounts directly, beyond the
// default PSAK/tax template seed. Deactivating never touches existing
// budget lines (the join in page.tsx doesn't filter by isActive), it only
// removes the account from the "available accounts" list for new lines.

const ACCOUNT_TYPES = ["Asset", "Liability", "Equity", "Revenue", "Expense"] as const;

const createAccountSchema = z.object({
  code: z.string().trim().min(1, "Code is required.").max(20),
  nameEn: z.string().trim().min(2, "English name must be at least 2 characters."),
  nameId: z.string().trim().min(2, "Indonesian name must be at least 2 characters."),
  accountType: z.enum(ACCOUNT_TYPES),
  category: z.string().trim().min(2, "Category is required.").max(100),
});

export async function createCoaAccountAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const parsed = createAccountSchema.safeParse({
    code: formData.get("code"),
    nameEn: formData.get("nameEn"),
    nameId: formData.get("nameId"),
    accountType: formData.get("accountType"),
    category: formData.get("category"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const [existing] = await db
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, parsed.data.code)))
    .limit(1);
  if (existing) return { error: `Account code "${parsed.data.code}" is already in use.` };

  const existingAccounts = await db
    .select({ sortOrder: chartOfAccounts.sortOrder })
    .from(chartOfAccounts)
    .where(eq(chartOfAccounts.companyId, companyId));
  const maxSort = existingAccounts.reduce((max, row) => Math.max(max, row.sortOrder), -1);

  await db.transaction(async (tx) => {
    await tx.insert(chartOfAccounts).values({
      companyId,
      code: parsed.data.code,
      nameEn: parsed.data.nameEn,
      nameId: parsed.data.nameId,
      accountType: parsed.data.accountType,
      category: parsed.data.category,
      sortOrder: maxSort + 1,
    });
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Chart of Accounts account added",
      detail: `${parsed.data.code} ${parsed.data.nameEn} (${parsed.data.accountType}) added.`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

const updateAccountSchema = z.object({
  accountId: z.coerce.number().int(),
  code: z.string().trim().min(1, "Code is required.").max(20),
  nameEn: z.string().trim().min(2, "English name must be at least 2 characters."),
  nameId: z.string().trim().min(2, "Indonesian name must be at least 2 characters."),
  accountType: z.enum(ACCOUNT_TYPES),
  category: z.string().trim().min(2, "Category is required.").max(100),
});

export async function updateCoaAccountAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const parsed = updateAccountSchema.safeParse({
    accountId: formData.get("accountId"),
    code: formData.get("code"),
    nameEn: formData.get("nameEn"),
    nameId: formData.get("nameId"),
    accountType: formData.get("accountType"),
    category: formData.get("category"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, parsed.data.accountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: "Account not found." };

  if (parsed.data.code !== account.code) {
    const [clash] = await db
      .select({ id: chartOfAccounts.id })
      .from(chartOfAccounts)
      .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, parsed.data.code)))
      .limit(1);
    if (clash) return { error: `Account code "${parsed.data.code}" is already in use.` };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(chartOfAccounts)
      .set({
        code: parsed.data.code,
        nameEn: parsed.data.nameEn,
        nameId: parsed.data.nameId,
        accountType: parsed.data.accountType,
        category: parsed.data.category,
      })
      .where(eq(chartOfAccounts.id, account.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Chart of Accounts account updated",
      detail: `${account.code} ${account.nameEn} → ${parsed.data.code} ${parsed.data.nameEn}.`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

export async function toggleCoaAccountActiveAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const accountId = Number(formData.get("accountId"));
  if (!Number.isInteger(accountId)) return { error: "Invalid request." };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, accountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: "Account not found." };

  const nextActive = !account.isActive;

  await db.transaction(async (tx) => {
    await tx.update(chartOfAccounts).set({ isActive: nextActive }).where(eq(chartOfAccounts.id, account.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: nextActive ? "Chart of Accounts account reactivated" : "Chart of Accounts account deactivated",
      detail: `${account.code} ${account.nameEn}.`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

const moveAccountSchema = z.object({
  accountId: z.coerce.number().int(),
  direction: z.enum(["up", "down"]),
});

export async function moveCoaAccountAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const parsed = moveAccountSchema.safeParse({
    accountId: formData.get("accountId"),
    direction: formData.get("direction"),
  });
  if (!parsed.success) return { error: "Invalid request." };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, parsed.data.accountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: "Account not found." };

  const siblings = await db
    .select({ id: chartOfAccounts.id, sortOrder: chartOfAccounts.sortOrder })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.accountType, account.accountType)))
    .orderBy(asc(chartOfAccounts.sortOrder), asc(chartOfAccounts.code));

  const index = siblings.findIndex((s) => s.id === account.id);
  const neighborIndex = parsed.data.direction === "up" ? index - 1 : index + 1;
  if (index === -1 || neighborIndex < 0 || neighborIndex >= siblings.length) {
    return undefined; // already at the edge, nothing to do
  }
  const neighbor = siblings[neighborIndex];

  await db.transaction(async (tx) => {
    await tx.update(chartOfAccounts).set({ sortOrder: neighbor.sortOrder }).where(eq(chartOfAccounts.id, account.id));
    await tx.update(chartOfAccounts).set({ sortOrder: account.sortOrder }).where(eq(chartOfAccounts.id, neighbor.id));
  });

  revalidatePath("/dashboard/annual-budget");
}

// ---------- Import Data (CSV) for the Annual Budget ----------
// Same "propose then confirm" shape as the project workspace's CSV import
// (src/app/dashboard/projects/[id]/actions.ts): parsing and fuzzy-matching
// happen client-side, this action only receives the user-reviewed final
// row set. Unlike the project import (which can create a free-text line
// item), a company budget line must reference an existing Chart of
// Accounts account, so "new" rows here create a zero-budget line against a
// user-picked account rather than a free-text item.

const importRowSchema = z.discriminatedUnion("targetType", [
  z.object({
    targetType: z.literal("existing"),
    companyBudgetLineId: z.number().int(),
    description: z.string(),
    amount: z.string(),
    date: z.string(),
  }),
  z.object({
    targetType: z.literal("new"),
    coaAccountId: z.number().int(),
    description: z.string(),
    amount: z.string(),
    date: z.string(),
  }),
]);

const importCompanyActualsSchema = z.object({
  fiscalYear: z.string().trim().regex(/^\d{4}$/, "Enter a 4-digit fiscal year, e.g. 2027."),
  rows: z.array(importRowSchema).min(1, "No rows to import."),
});

export type ImportCompanyActualsState = { error?: string; success?: string } | undefined;

export async function importCompanyBudgetActualsAction(
  _prevState: ImportCompanyActualsState,
  formData: FormData,
): Promise<ImportCompanyActualsState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return { error: "Malformed import payload." };
  }

  const parsed = importCompanyActualsSchema.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid import data." };

  // CSV rows have no "paid from" column, so imported spend posts against
  // one default disbursement account (Bank Accounts, falling back to
  // Cash) — same assumption a bank-statement CSV import makes in
  // practice. Looked up once, not per row.
  const [defaultCashAccount] = await db
    .select({ id: chartOfAccounts.id, code: chartOfAccounts.code })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), inArray(chartOfAccounts.code, ["1102", "1101"])))
    .orderBy(sql`CASE WHEN ${chartOfAccounts.code} = '1102' THEN 0 ELSE 1 END`)
    .limit(1);
  if (!defaultCashAccount) {
    return {
      error:
        'No "Bank Accounts" or "Cash" account (codes 1102/1101) found on your Chart of Accounts to post imported spend against.',
    };
  }

  let postedCount = 0;
  let postedTotalCents = 0;
  let newLineCount = 0;

  await db.transaction(async (tx) => {
    for (const row of parsed.data.rows) {
      const amountCents = parseAmountToCents(row.amount);
      if (amountCents === null || amountCents <= 0) continue; // skip unparsable rows rather than aborting the whole import

      let companyBudgetLineId: number;
      let debitAccountId: number;

      if (row.targetType === "existing") {
        const [line] = await tx
          .select({ id: companyBudgetLines.id, coaAccountId: companyBudgetLines.coaAccountId })
          .from(companyBudgetLines)
          .where(and(eq(companyBudgetLines.id, row.companyBudgetLineId), eq(companyBudgetLines.companyId, companyId)))
          .limit(1);
        if (!line) continue;
        companyBudgetLineId = line.id;
        debitAccountId = line.coaAccountId;
      } else {
        const [account] = await tx
          .select({ id: chartOfAccounts.id })
          .from(chartOfAccounts)
          .where(and(eq(chartOfAccounts.id, row.coaAccountId), eq(chartOfAccounts.companyId, companyId)))
          .limit(1);
        if (!account) continue;
        debitAccountId = account.id;

        const [existingLine] = await tx
          .select({ id: companyBudgetLines.id })
          .from(companyBudgetLines)
          .where(
            and(
              eq(companyBudgetLines.companyId, companyId),
              eq(companyBudgetLines.fiscalYear, parsed.data.fiscalYear),
              eq(companyBudgetLines.coaAccountId, account.id),
            ),
          )
          .limit(1);

        if (existingLine) {
          companyBudgetLineId = existingLine.id;
        } else {
          const [newLine] = await tx
            .insert(companyBudgetLines)
            .values({
              companyId,
              fiscalYear: parsed.data.fiscalYear,
              coaAccountId: account.id,
              budgetCents: 0,
              status: "Pending",
            })
            .returning({ id: companyBudgetLines.id });
          companyBudgetLineId = newLine.id;
          newLineCount++;
        }
      }

      // Imported spend posts as a real journal entry (Phase 10): debit the
      // budget line's own account, credit the default disbursement account
      // resolved above. Uses "manual" as the closest fit of the three
      // allowed journal-entry sources (see the source CHECK constraint on
      // journal_entries) — an import is still a one-off manual posting from
      // the user's point of view, just batch-entered.
      await postJournalEntry(tx, {
        companyId,
        entryDate: row.date,
        memo: row.description?.trim() || `Imported spend (budget line #${companyBudgetLineId})`,
        lines: [
          { coaAccountId: debitAccountId, direction: "debit", amountCents, memo: row.description || null },
          { coaAccountId: defaultCashAccount.id, direction: "credit", amountCents, memo: null },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      postedCount++;
      postedTotalCents += amountCents;
    }

    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Annual budget Import Data",
      detail: `${postedCount} transaction(s) posted, totaling ${formatCents(postedTotalCents)}${newLineCount > 0 ? `, ${newLineCount} new line item(s) created` : ""} for FY${parsed.data.fiscalYear}.`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
  return { success: `Imported ${postedCount} transaction(s).` };
}
