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
import type { Lang } from "@nalara/i18n/messages";
import { getServerI18n } from "@/lib/lang-server";
import { companyHasFeature } from "@/lib/billing/server";

type Translate = (key: string, params?: Record<string, string | number>) => string;

function actorName(session: Awaited<ReturnType<typeof requireSession>>, unknownLabel: string) {
  return session.user.name ?? session.user.email ?? unknownLabel;
}

function localizedAccountName(account: { nameEn: string; nameId: string }, lang: Lang) {
  return lang === "id" ? account.nameId : account.nameEn;
}

/** Translates a Zod issue whose message was set to a message key; never leaks raw Zod copy. */
function localizedIssue(t: Translate, issue: { message?: string } | undefined, fallbackKey: string) {
  const message = issue?.message;
  return message && message.startsWith("budgetOps.") ? t(message) : t(fallbackKey);
}

const DISPLAY_STATUSES = ["Approved", "Pending", "Review", "Rejected"];

/** Stored status values stay untouched; only the display label is translated. */
function localizedStatus(t: Translate, status: string) {
  return DISPLAY_STATUSES.includes(status) ? t(`budgetOps.status.${status}`) : status;
}

/** Marker so callers can tell a missing company link apart from an auth failure. */
class CompanyLinkError extends Error {}

async function requireCompanyId() {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) throw new CompanyLinkError();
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
  const { t, tCount, lang } = await getServerI18n();
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("pos.notLinked") };

  const templateRaw = formData.get("coaTemplate");
  const templateKey: CoaTemplateKey = COA_TEMPLATE_OPTIONS.some((opt) => opt.key === templateRaw)
    ? (templateRaw as CoaTemplateKey)
    : "umum";

  await db.transaction(async (tx) => {
    const count = await seedDefaultChartOfAccounts(tx, companyId, templateKey);
    if (count > 0) {
      const templateOption = COA_TEMPLATE_OPTIONS.find((opt) => opt.key === templateKey);
      const templateLabel = templateOption
        ? lang === "id"
          ? templateOption.labelId
          : templateOption.labelEn
        : t("budgetOps.coaTemplateFallback");
      await logAudit(tx, {
        companyId,
        userName: actorName(session, t("budgetOps.unknownUser")),
        action: t("budgetOps.audit.coaSeeded"),
        detail: tCount("budgetOps.audit.coaSeededDetail", count, { template: templateLabel }),
      });
    }
  });

  revalidatePath("/dashboard/annual-budget");
}

// ---------- Add a budget line for a Chart of Accounts account ----------

const addLineSchema = z.object({
  fiscalYear: z
    .string({ error: "budgetOps.error.fiscalYear" })
    .trim()
    .regex(/^\d{4}$/, "budgetOps.error.fiscalYear"),
  coaAccountId: z.coerce.number({ error: "budgetOps.error.invalidInput" }).int("budgetOps.error.invalidInput"),
  budget: z.string({ error: "budgetOps.error.invalidInput" }),
  notes: z
    .string({ error: "budgetOps.error.invalidInput" })
    .trim()
    .max(500, "budgetOps.error.notesTooLong")
    .optional(),
});

export async function addCompanyBudgetLineAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const { t, lang } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof CompanyLinkError ? t("pos.notLinked") : t("budgetOps.error.notAuthorized") };
  }

  if (!(await companyHasFeature(companyId, "budgets"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.budgets") }) };
  }

  const parsed = addLineSchema.safeParse({
    fiscalYear: formData.get("fiscalYear"),
    coaAccountId: formData.get("coaAccountId"),
    budget: formData.get("budget"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: localizedIssue(t, parsed.error.issues[0], "budgetOps.error.invalidInput") };

  const budgetCents = parseAmountToCents(parsed.data.budget);
  if (budgetCents === null || budgetCents < 0) return { error: t("budgetOps.error.nonNegativeAmount") };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, parsed.data.coaAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: t("budgetOps.error.accountNotFound") };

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
    return {
      error: t("budgetOps.error.duplicateLine", {
        account: localizedAccountName(account, lang),
        year: parsed.data.fiscalYear,
      }),
    };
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
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t("budgetOps.audit.lineAdded"),
      detail: t("budgetOps.audit.lineAddedDetail", {
        code: account.code,
        account: localizedAccountName(account, lang),
        amount: formatCents(budgetCents),
        year: parsed.data.fiscalYear,
      }),
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

// ---------- Edit an existing company budget line ----------

const updateLineSchema = z.object({
  lineId: z.coerce.number({ error: "budgetOps.error.invalidInput" }).int("budgetOps.error.invalidInput"),
  budget: z.string({ error: "budgetOps.error.invalidInput" }),
  status: z.enum(["Approved", "Pending", "Review", "Rejected"], { error: "budgetOps.error.invalidInput" }),
  notes: z
    .string({ error: "budgetOps.error.invalidInput" })
    .trim()
    .max(500, "budgetOps.error.notesTooLong")
    .optional(),
});

export async function updateCompanyBudgetLineAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const { t, lang } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof CompanyLinkError ? t("pos.notLinked") : t("budgetOps.error.notAuthorized") };
  }

  if (!(await companyHasFeature(companyId, "budgets"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.budgets") }) };
  }

  const parsed = updateLineSchema.safeParse({
    lineId: formData.get("lineId"),
    budget: formData.get("budget"),
    status: formData.get("status"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: localizedIssue(t, parsed.error.issues[0], "budgetOps.error.invalidInput") };

  const budgetCents = parseAmountToCents(parsed.data.budget);
  if (budgetCents === null || budgetCents < 0) return { error: t("budgetOps.error.nonNegativeAmount") };

  const [line] = await db
    .select()
    .from(companyBudgetLines)
    .where(and(eq(companyBudgetLines.id, parsed.data.lineId), eq(companyBudgetLines.companyId, companyId)))
    .limit(1);
  if (!line) return { error: t("budgetOps.error.lineNotFound") };

  const [account] = await db.select().from(chartOfAccounts).where(eq(chartOfAccounts.id, line.coaAccountId)).limit(1);

  await db.transaction(async (tx) => {
    await tx
      .update(companyBudgetLines)
      .set({ budgetCents, status: parsed.data.status, notes: parsed.data.notes ?? null, updatedAt: new Date() })
      .where(eq(companyBudgetLines.id, line.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t("budgetOps.audit.lineUpdated"),
      detail: t("budgetOps.audit.lineUpdatedDetail", {
        code: account?.code ?? "",
        account: account ? localizedAccountName(account, lang) : t("coa.account"),
        oldAmount: formatCents(line.budgetCents),
        newAmount: formatCents(budgetCents),
        oldStatus: localizedStatus(t, line.status),
        newStatus: localizedStatus(t, parsed.data.status),
      }),
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

// ---------- Remove a company budget line ----------

export async function removeCompanyBudgetLineAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const { t, lang } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof CompanyLinkError ? t("pos.notLinked") : t("budgetOps.error.notAuthorized") };
  }

  if (!(await companyHasFeature(companyId, "budgets"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.budgets") }) };
  }

  const lineId = Number(formData.get("lineId"));
  if (!Number.isInteger(lineId)) return { error: t("budgetOps.error.invalidRequest") };

  const [line] = await db
    .select()
    .from(companyBudgetLines)
    .where(and(eq(companyBudgetLines.id, lineId), eq(companyBudgetLines.companyId, companyId)))
    .limit(1);
  if (!line) return { error: t("budgetOps.error.lineNotFound") };

  const [account] = await db.select().from(chartOfAccounts).where(eq(chartOfAccounts.id, line.coaAccountId)).limit(1);

  await db.transaction(async (tx) => {
    await tx.delete(companyBudgetLines).where(eq(companyBudgetLines.id, lineId));
    await logAudit(tx, {
      companyId,
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t("budgetOps.audit.lineRemoved"),
      detail: t("budgetOps.audit.lineRemovedDetail", {
        code: account?.code ?? "",
        account: account ? localizedAccountName(account, lang) : t("coa.account"),
        amount: formatCents(line.budgetCents),
        year: line.fiscalYear,
      }),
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
  code: z
    .string({ error: "budgetOps.error.codeRequired" })
    .trim()
    .min(1, "budgetOps.error.codeRequired")
    .max(20, "budgetOps.error.codeTooLong"),
  nameEn: z.string({ error: "budgetOps.error.nameEnMin" }).trim().min(2, "budgetOps.error.nameEnMin"),
  nameId: z.string({ error: "budgetOps.error.nameIdMin" }).trim().min(2, "budgetOps.error.nameIdMin"),
  accountType: z.enum(ACCOUNT_TYPES, { error: "budgetOps.error.invalidInput" }),
  category: z
    .string({ error: "budgetOps.error.categoryRequired" })
    .trim()
    .min(2, "budgetOps.error.categoryRequired")
    .max(100, "budgetOps.error.categoryTooLong"),
});

export async function createCoaAccountAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const { t, lang } = await getServerI18n();
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("pos.notLinked") };

  const parsed = createAccountSchema.safeParse({
    code: formData.get("code"),
    nameEn: formData.get("nameEn"),
    nameId: formData.get("nameId"),
    accountType: formData.get("accountType"),
    category: formData.get("category"),
  });
  if (!parsed.success) return { error: localizedIssue(t, parsed.error.issues[0], "budgetOps.error.invalidInput") };

  const [existing] = await db
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, parsed.data.code)))
    .limit(1);
  if (existing) return { error: t("budgetOps.error.codeInUse", { code: parsed.data.code }) };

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
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t("budgetOps.audit.accountAdded"),
      detail: t("budgetOps.audit.accountAddedDetail", {
        code: parsed.data.code,
        account: lang === "id" ? parsed.data.nameId : parsed.data.nameEn,
        type: t(`accountType.${parsed.data.accountType}`),
      }),
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

const updateAccountSchema = z.object({
  accountId: z.coerce.number({ error: "budgetOps.error.invalidInput" }).int("budgetOps.error.invalidInput"),
  code: z
    .string({ error: "budgetOps.error.codeRequired" })
    .trim()
    .min(1, "budgetOps.error.codeRequired")
    .max(20, "budgetOps.error.codeTooLong"),
  nameEn: z.string({ error: "budgetOps.error.nameEnMin" }).trim().min(2, "budgetOps.error.nameEnMin"),
  nameId: z.string({ error: "budgetOps.error.nameIdMin" }).trim().min(2, "budgetOps.error.nameIdMin"),
  accountType: z.enum(ACCOUNT_TYPES, { error: "budgetOps.error.invalidInput" }),
  category: z
    .string({ error: "budgetOps.error.categoryRequired" })
    .trim()
    .min(2, "budgetOps.error.categoryRequired")
    .max(100, "budgetOps.error.categoryTooLong"),
});

export async function updateCoaAccountAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const { t, lang } = await getServerI18n();
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("pos.notLinked") };

  const parsed = updateAccountSchema.safeParse({
    accountId: formData.get("accountId"),
    code: formData.get("code"),
    nameEn: formData.get("nameEn"),
    nameId: formData.get("nameId"),
    accountType: formData.get("accountType"),
    category: formData.get("category"),
  });
  if (!parsed.success) return { error: localizedIssue(t, parsed.error.issues[0], "budgetOps.error.invalidInput") };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, parsed.data.accountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: t("budgetOps.error.accountNotFound") };

  if (parsed.data.code !== account.code) {
    const [clash] = await db
      .select({ id: chartOfAccounts.id })
      .from(chartOfAccounts)
      .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, parsed.data.code)))
      .limit(1);
    if (clash) return { error: t("budgetOps.error.codeInUse", { code: parsed.data.code }) };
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
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t("budgetOps.audit.accountUpdated"),
      detail: `${account.code} ${localizedAccountName(account, lang)} → ${parsed.data.code} ${
        lang === "id" ? parsed.data.nameId : parsed.data.nameEn
      }.`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

export async function toggleCoaAccountActiveAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const { t, lang } = await getServerI18n();
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("pos.notLinked") };

  const accountId = Number(formData.get("accountId"));
  if (!Number.isInteger(accountId)) return { error: t("budgetOps.error.invalidRequest") };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, accountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: t("budgetOps.error.accountNotFound") };

  const nextActive = !account.isActive;

  await db.transaction(async (tx) => {
    await tx.update(chartOfAccounts).set({ isActive: nextActive }).where(eq(chartOfAccounts.id, account.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t(nextActive ? "budgetOps.audit.accountReactivated" : "budgetOps.audit.accountDeactivated"),
      detail: `${account.code} ${localizedAccountName(account, lang)}.`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
}

const moveAccountSchema = z.object({
  accountId: z.coerce.number({ error: "budgetOps.error.invalidRequest" }).int("budgetOps.error.invalidRequest"),
  direction: z.enum(["up", "down"], { error: "budgetOps.error.invalidRequest" }),
});

export async function moveCoaAccountAction(
  _prevState: CompanyBudgetLineFormState,
  formData: FormData,
): Promise<CompanyBudgetLineFormState> {
  const { t } = await getServerI18n();
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("pos.notLinked") };

  const parsed = moveAccountSchema.safeParse({
    accountId: formData.get("accountId"),
    direction: formData.get("direction"),
  });
  if (!parsed.success) return { error: localizedIssue(t, parsed.error.issues[0], "budgetOps.error.invalidRequest") };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, parsed.data.accountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: t("budgetOps.error.accountNotFound") };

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
    companyBudgetLineId: z.number({ error: "budgetOps.error.invalidImportData" }).int("budgetOps.error.invalidImportData"),
    description: z.string({ error: "budgetOps.error.invalidImportData" }),
    amount: z.string({ error: "budgetOps.error.invalidImportData" }),
    date: z.string({ error: "budgetOps.error.invalidImportData" }),
  }),
  z.object({
    targetType: z.literal("new"),
    coaAccountId: z.number({ error: "budgetOps.error.invalidImportData" }).int("budgetOps.error.invalidImportData"),
    description: z.string({ error: "budgetOps.error.invalidImportData" }),
    amount: z.string({ error: "budgetOps.error.invalidImportData" }),
    date: z.string({ error: "budgetOps.error.invalidImportData" }),
  }),
]);

const importCompanyActualsSchema = z.object({
  fiscalYear: z
    .string({ error: "budgetOps.error.fiscalYear" })
    .trim()
    .regex(/^\d{4}$/, "budgetOps.error.fiscalYear"),
  rows: z.array(importRowSchema, { error: "budgetOps.error.invalidImportData" }).min(1, "budgetOps.error.noRowsToImport"),
});

export type ImportCompanyActualsState = { error?: string; success?: string } | undefined;

export async function importCompanyBudgetActualsAction(
  _prevState: ImportCompanyActualsState,
  formData: FormData,
): Promise<ImportCompanyActualsState> {
  const { t, tCount } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof CompanyLinkError ? t("pos.notLinked") : t("budgetOps.error.notAuthorized") };
  }

  if (!(await companyHasFeature(companyId, "budgets"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.budgets") }) };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return { error: t("budgetOps.error.malformedImport") };
  }

  const parsed = importCompanyActualsSchema.safeParse(payload);
  if (!parsed.success) return { error: localizedIssue(t, parsed.error.issues[0], "budgetOps.error.invalidImportData") };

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
      error: t("budgetOps.error.noCashAccount"),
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
        memo: row.description?.trim() || t("budgetOps.memo.importedSpend", { id: companyBudgetLineId }),
        lines: [
          { coaAccountId: debitAccountId, direction: "debit", amountCents, memo: row.description || null },
          { coaAccountId: defaultCashAccount.id, direction: "credit", amountCents, memo: null },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session, t("budgetOps.unknownUser")),
      });

      postedCount++;
      postedTotalCents += amountCents;
    }

    await logAudit(tx, {
      companyId,
      userName: actorName(session, t("budgetOps.unknownUser")),
      action: t("budgetOps.audit.importAction"),
      detail: `${tCount("budgetOps.audit.importPosted", postedCount, {
        total: formatCents(postedTotalCents),
        year: parsed.data.fiscalYear,
      })}${newLineCount > 0 ? ` ${tCount("budgetOps.audit.importNewLines", newLineCount)}` : ""}`,
    });
  });

  revalidatePath("/dashboard/annual-budget");
  return { success: tCount("budgetOps.import.success", postedCount) };
}
