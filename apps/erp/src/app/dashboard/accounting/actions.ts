"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@nalara/db";
import { chartOfAccounts, companyBudgetLines } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { postJournalEntry, voidJournalEntry, DEFAULT_PPN_RATE } from "@nalara/accounting-core";
import { parseAmountToCents } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";
import { companyHasFeature } from "@/lib/billing/server";

export type AccountingFormState = { error?: string; success?: string } | undefined;

/** Internal marker so each action's catch can tell a localized access error from an unexpected failure. */
class LocalizedActionError extends Error {}

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

async function requireCompanyId() {
  const { t } = await getServerI18n();
  const session = await requireAccountingWrite().catch((error: unknown) => {
    if (error instanceof Error && error.message.startsWith("Forbidden:")) {
      throw new LocalizedActionError(t("acctCore.actions.readOnly"));
    }
    throw error;
  });
  const companyId = session.user.companyId;
  if (!companyId) throw new LocalizedActionError(t("pos.notLinked"));
  return { session, companyId };
}

/** Maps the ledger's known validation errors to localized copy and hides raw database errors. */
function localizeLedgerError(error: unknown, t: (key: string) => string, fallbackKey: string): string {
  if (error instanceof Error) {
    if (error.name === "UnbalancedEntryError") return t("acctCore.actions.unbalanced");
    switch (error.message) {
      case "A journal entry needs at least two lines.":
        return t("acctCore.actions.atLeastTwoLines");
      case "Every line's amount must be a positive number.":
        return t("acctCore.actions.ledgerPositiveAmount");
      case "One or more accounts on this entry weren't found for your company.":
        return t("acctCore.actions.ledgerAccountsNotFound");
      case "Journal entry not found.":
        return t("acctCore.actions.entryNotFound");
      case "This entry is already voided.":
        return t("acctCore.actions.entryAlreadyVoided");
    }
  }
  return t(fallbackKey);
}

/**
 * Posts one manual, balanced journal entry from the full Journal Entry
 * form — arbitrary number of lines (repeated `lineAccountId` /
 * `lineDirection` / `lineAmount` / `lineMemo` fields, parallel arrays).
 * Every real posting in the app (this and quick-spend below) funnels
 * through postJournalEntry() so the balance check is enforced exactly
 * once, see src/lib/ledger.ts.
 */
export async function createJournalEntryAction(
  _prevState: AccountingFormState,
  formData: FormData,
): Promise<AccountingFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    if (error instanceof LocalizedActionError) return { error: error.message };
    return { error: t("acctCore.actions.notAuthorized") };
  }

  const entryDate = String(formData.get("entryDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  if (!entryDate) return { error: t("acctCore.actions.dateRequired") };
  if (!memo) return { error: t("acctCore.actions.memoRequired") };

  const accountIds = formData.getAll("lineAccountId").map(String);
  const directions = formData.getAll("lineDirection").map(String);
  const amounts = formData.getAll("lineAmount").map(String);
  const memos = formData.getAll("lineMemo").map(String);

  if (accountIds.length < 2) {
    return { error: t("acctCore.actions.atLeastTwoLines") };
  }

  const lines: { coaAccountId: number; direction: "debit" | "credit"; amountCents: number; memo?: string | null }[] = [];
  for (let i = 0; i < accountIds.length; i++) {
    const rawAmount = amounts[i];
    if (!rawAmount || !rawAmount.trim()) continue; // skip blank rows (an unused extra line the user added)

    const accountId = Number(accountIds[i]);
    if (!Number.isInteger(accountId)) {
      return { error: t("acctCore.actions.lineChooseAccount", { line: i + 1 }) };
    }

    const direction = directions[i];
    if (direction !== "debit" && direction !== "credit") {
      return { error: t("acctCore.actions.lineInvalidDirection", { line: i + 1 }) };
    }

    const amountCents = parseAmountToCents(rawAmount);
    if (amountCents === null || amountCents <= 0) {
      return { error: t("acctCore.actions.lineInvalidAmount", { line: i + 1 }) };
    }

    lines.push({ coaAccountId: accountId, direction, amountCents, memo: memos[i]?.trim() || null });
  }

  if (lines.length < 2) {
    return { error: t("acctCore.actions.atLeastTwoLinesWithAmount") };
  }

  try {
    await db.transaction(async (tx) => {
      await postJournalEntry(tx, {
        companyId,
        entryDate,
        memo,
        lines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });
    });
  } catch (error) {
    return { error: localizeLedgerError(error, t, "acctCore.actions.postFailed") };
  }

  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard/annual-budget");
  revalidatePath("/dashboard/company-wide");
  revalidatePath("/dashboard");
  return { success: t("acctCore.actions.posted") };
}

export async function voidJournalEntryAction(
  _prevState: AccountingFormState,
  formData: FormData,
): Promise<AccountingFormState> {
  const { roleLabel, t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    if (error instanceof LocalizedActionError) return { error: error.message };
    return { error: t("acctCore.actions.notAuthorized") };
  }
  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctCore.actions.voidForbidden", { role: roleLabel(session.user.role) }) };
  }

  const entryId = Number(formData.get("entryId"));
  if (!Number.isInteger(entryId)) return { error: t("acctCore.actions.invalidRequest") };

  try {
    await db.transaction(async (tx) => {
      await voidJournalEntry(tx, {
        entryId,
        companyId,
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });
    });
  } catch (error) {
    return { error: localizeLedgerError(error, t, "acctCore.actions.voidFailed") };
  }

  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard/annual-budget");
  revalidatePath("/dashboard/company-wide");
  revalidatePath("/dashboard");
  return { success: t("acctCore.actions.voided") };
}

// ---------- Company Budget Level "Log spend" — now posts a real journal entry ----------
// Replaces the old company_budget_actuals insert (Phase 10). Debits the
// budget line's own CoA account, credits the chosen "paid from" account,
// and optionally adds a PPN Masukan (Input VAT) line so the credit side
// balances against the tax-inclusive amount actually paid out.

const logSpendSchema = z.object({
  companyBudgetLineId: z.coerce.number().int(),
  amount: z.string(),
  date: z.string().min(1),
  note: z.string().trim().max(500).optional(),
  paidFromAccountId: z.coerce.number().int(),
  includePpn: z.coerce.boolean().optional(),
  ppnRatePercent: z.string().optional(),
});

export async function logCompanyBudgetSpendAction(
  _prevState: AccountingFormState,
  formData: FormData,
): Promise<AccountingFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    if (error instanceof LocalizedActionError) return { error: error.message };
    return { error: t("acctCore.actions.notAuthorized") };
  }

  if (!(await companyHasFeature(companyId, "budgets"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.budgets") }) };
  }

  const parsed = logSpendSchema.safeParse({
    companyBudgetLineId: formData.get("companyBudgetLineId"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || undefined,
    paidFromAccountId: formData.get("paidFromAccountId"),
    includePpn: formData.get("includePpn") === "on",
    ppnRatePercent: formData.get("ppnRatePercent") || undefined,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === "date") return { error: t("acctCore.actions.dateRequired") };
    if (issue?.path[0] === "note") return { error: t("acctCore.actions.noteTooLong", { max: 500 }) };
    return { error: t("acctCore.actions.invalidInput") };
  }

  const amountCents = parseAmountToCents(parsed.data.amount);
  if (amountCents === null || amountCents <= 0) return { error: t("acctCore.actions.positiveAmount") };

  const coa = chartOfAccounts;
  const [line] = await db
    .select()
    .from(companyBudgetLines)
    .where(and(eq(companyBudgetLines.id, parsed.data.companyBudgetLineId), eq(companyBudgetLines.companyId, companyId)))
    .limit(1);
  if (!line) return { error: t("acctCore.actions.budgetLineNotFound") };

  const [paidFromAccount] = await db
    .select()
    .from(coa)
    .where(and(eq(coa.id, parsed.data.paidFromAccountId), eq(coa.companyId, companyId)))
    .limit(1);
  if (!paidFromAccount) return { error: t("acctCore.actions.paidFromRequired") };

  const lines: { coaAccountId: number; direction: "debit" | "credit"; amountCents: number; memo?: string | null }[] = [
    { coaAccountId: line.coaAccountId, direction: "debit", amountCents, memo: parsed.data.note ?? null },
  ];

  let creditCents = amountCents;

  if (parsed.data.includePpn) {
    const [ppnAccount] = await db
      .select()
      .from(coa)
      .where(and(eq(coa.companyId, companyId), eq(coa.code, "1107")))
      .limit(1);
    if (!ppnAccount) {
      return { error: t("acctCore.actions.vatInputAccountMissing") };
    }
    const ratePercent = Number(parsed.data.ppnRatePercent ?? "");
    const rate = Number.isFinite(ratePercent) && ratePercent > 0 ? ratePercent / 100 : DEFAULT_PPN_RATE;
    const ppnCents = Math.round(amountCents * rate);
    if (ppnCents > 0) {
      lines.push({
        coaAccountId: ppnAccount.id,
        direction: "debit",
        amountCents: ppnCents,
        memo: "PPN Masukan",
      });
      creditCents += ppnCents;
    }
  }

  lines.push({ coaAccountId: paidFromAccount.id, direction: "credit", amountCents: creditCents, memo: null });

  try {
    await db.transaction(async (tx) => {
      await postJournalEntry(tx, {
        companyId,
        entryDate: parsed.data.date,
        memo: parsed.data.note?.trim() || `Spend logged against company budget`,
        lines,
        source: "quick-spend",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });
    });
  } catch (error) {
    return { error: localizeLedgerError(error, t, "acctCore.actions.postFailed") };
  }

  revalidatePath("/dashboard/annual-budget");
  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard/company-wide");
  revalidatePath("/dashboard");
  return { success: t("acctCore.actions.spendLogged") };
}
