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

export type AccountingFormState = { error?: string; success?: string } | undefined;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

async function requireCompanyId() {
  const session = await requireAccountingWrite();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Your account isn't linked to a company.");
  return { session, companyId };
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
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const entryDate = String(formData.get("entryDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  if (!entryDate) return { error: "Date is required." };
  if (!memo) return { error: "Memo / description is required." };

  const accountIds = formData.getAll("lineAccountId").map(String);
  const directions = formData.getAll("lineDirection").map(String);
  const amounts = formData.getAll("lineAmount").map(String);
  const memos = formData.getAll("lineMemo").map(String);

  if (accountIds.length < 2) {
    return { error: "A journal entry needs at least two lines." };
  }

  const lines: { coaAccountId: number; direction: "debit" | "credit"; amountCents: number; memo?: string | null }[] = [];
  for (let i = 0; i < accountIds.length; i++) {
    const rawAmount = amounts[i];
    if (!rawAmount || !rawAmount.trim()) continue; // skip blank rows (an unused extra line the user added)

    const accountId = Number(accountIds[i]);
    if (!Number.isInteger(accountId)) return { error: `Line ${i + 1}: choose an account.` };

    const direction = directions[i];
    if (direction !== "debit" && direction !== "credit") return { error: `Line ${i + 1}: invalid direction.` };

    const amountCents = parseAmountToCents(rawAmount);
    if (amountCents === null || amountCents <= 0) return { error: `Line ${i + 1}: enter a valid, positive amount.` };

    lines.push({ coaAccountId: accountId, direction, amountCents, memo: memos[i]?.trim() || null });
  }

  if (lines.length < 2) {
    return { error: "A journal entry needs at least two lines with an amount." };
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
    return { error: error instanceof Error ? error.message : "Could not post this entry." };
  }

  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard/annual-budget");
  revalidatePath("/dashboard/company-wide");
  revalidatePath("/dashboard");
  return { success: "Journal entry posted." };
}

export async function voidJournalEntryAction(
  _prevState: AccountingFormState,
  formData: FormData,
): Promise<AccountingFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: voiding an entry requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const entryId = Number(formData.get("entryId"));
  if (!Number.isInteger(entryId)) return { error: "Invalid request." };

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
    return { error: error instanceof Error ? error.message : "Could not void this entry." };
  }

  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard/annual-budget");
  revalidatePath("/dashboard/company-wide");
  revalidatePath("/dashboard");
  return { success: "Entry voided, a reversing entry was posted." };
}

// ---------- Company Budget Level "Log spend" — now posts a real journal entry ----------
// Replaces the old company_budget_actuals insert (Phase 10). Debits the
// budget line's own CoA account, credits the chosen "paid from" account,
// and optionally adds a PPN Masukan (Input VAT) line so the credit side
// balances against the tax-inclusive amount actually paid out.

const logSpendSchema = z.object({
  companyBudgetLineId: z.coerce.number().int(),
  amount: z.string(),
  date: z.string().min(1, "Date is required."),
  note: z.string().trim().max(500).optional(),
  paidFromAccountId: z.coerce.number().int(),
  includePpn: z.coerce.boolean().optional(),
  ppnRatePercent: z.string().optional(),
});

export async function logCompanyBudgetSpendAction(
  _prevState: AccountingFormState,
  formData: FormData,
): Promise<AccountingFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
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
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const amountCents = parseAmountToCents(parsed.data.amount);
  if (amountCents === null || amountCents <= 0) return { error: "Enter a valid, positive amount." };

  const coa = chartOfAccounts;
  const [line] = await db
    .select()
    .from(companyBudgetLines)
    .where(and(eq(companyBudgetLines.id, parsed.data.companyBudgetLineId), eq(companyBudgetLines.companyId, companyId)))
    .limit(1);
  if (!line) return { error: "Budget line not found." };

  const [paidFromAccount] = await db
    .select()
    .from(coa)
    .where(and(eq(coa.id, parsed.data.paidFromAccountId), eq(coa.companyId, companyId)))
    .limit(1);
  if (!paidFromAccount) return { error: "Choose which account this was paid from." };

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
      return { error: "No \"VAT Input (PPN Masukan)\" account found on your Chart of Accounts (code 1107)." };
    }
    const ratePercent = Number(parsed.data.ppnRatePercent ?? "");
    const rate = Number.isFinite(ratePercent) && ratePercent > 0 ? ratePercent / 100 : DEFAULT_PPN_RATE;
    const ppnCents = Math.round(amountCents * rate);
    if (ppnCents > 0) {
      lines.push({ coaAccountId: ppnAccount.id, direction: "debit", amountCents: ppnCents, memo: "PPN Masukan" });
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
    return { error: error instanceof Error ? error.message : "Could not post this entry." };
  }

  revalidatePath("/dashboard/annual-budget");
  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard/company-wide");
  revalidatePath("/dashboard");
  return { success: "Spend logged." };
}
