import { and, eq, inArray, sql } from "drizzle-orm";
import type { db as dbInstance } from "@nalara/db";
import { chartOfAccounts, journalEntries, journalEntryLines } from "@nalara/db/schema";
import type { Tx } from "./budgeting";
import { logAudit } from "./budgeting";
import { formatCents } from "./money";
import type { AccountType } from "./coa";

/**
 * accountBalances() is read-only, so unlike postJournalEntry()/
 * voidJournalEntry() (which must run inside a real transaction to keep the
 * entry+lines+audit-log write atomic) it also accepts the plain shared `db`
 * — Server Components read balances directly, outside of any transaction.
 */
type ReadableDb = Tx | typeof dbInstance;

/**
 * The general ledger (Phase 10, "add the accounting feature"). Every
 * posting is a balanced double-entry journal entry against Chart of
 * Accounts accounts — this is the real bookkeeping layer that Company
 * Budget Level's actual-spend figures are now computed from, replacing
 * the old company_budget_actuals free-text spend log (still in the
 * schema, nothing writes to it anymore, see src/db/schema.ts).
 */

/** Asset and Expense accounts carry a normal debit balance; Liability, Equity, and Revenue carry a normal credit balance. */
export const DEBIT_NORMAL_TYPES: readonly AccountType[] = ["Asset", "Expense"];

export function isDebitNormal(accountType: AccountType): boolean {
  return (DEBIT_NORMAL_TYPES as readonly string[]).includes(accountType);
}

/**
 * Signed balance for an account, in that account's own normal-balance
 * direction — so "the account went up by this much" always reads as a
 * positive number regardless of whether it's naturally a debit or
 * credit account. This is the one place that direction logic lives;
 * every page that shows "actual" or a ledger balance should use it.
 */
export function signedBalanceCents(accountType: AccountType, debitCents: number, creditCents: number): number {
  return isDebitNormal(accountType) ? debitCents - creditCents : creditCents - debitCents;
}

// PPN (VAT) math now lives in src/lib/ppn.ts (task #133 — a
// dependency-free module so its math is unit-testable without a live
// DATABASE_URL, see that file's header comment). Re-exported here so
// every existing `import { DEFAULT_PPN_RATE } from "@/lib/ledger"`
// across the accounting Server Actions keeps working unchanged.
export { DEFAULT_PPN_RATE, calculatePpnCents } from "./ppn";

export type JournalLineInput = {
  coaAccountId: number;
  direction: "debit" | "credit";
  amountCents: number;
  memo?: string | null;
};

export class UnbalancedEntryError extends Error {
  constructor(debitTotal: number, creditTotal: number) {
    super(`Journal entry does not balance: debits ${formatCents(debitTotal)} vs. credits ${formatCents(creditTotal)}.`);
    this.name = "UnbalancedEntryError";
  }
}

/**
 * Validates and inserts one balanced journal entry (header + lines) plus
 * its audit_log row, all inside the caller's transaction. This is the
 * single insertion path — the full manual Journal Entry form and the
 * Company Budget Level "quick spend" convenience form both funnel
 * through this, so every posting in the system is guaranteed balanced
 * and audited the same way.
 */
export async function postJournalEntry(
  tx: Tx,
  params: {
    companyId: number;
    entryDate: string;
    memo: string;
    lines: JournalLineInput[];
    source?: "manual" | "quick-spend" | "reversal";
    createdByUserId: string;
    actorName: string;
    reversalOfEntryId?: number | null;
  },
): Promise<number> {
  const { companyId, entryDate, memo, lines, createdByUserId, actorName } = params;

  if (lines.length < 2) {
    throw new Error("A journal entry needs at least two lines.");
  }
  for (const line of lines) {
    if (!Number.isInteger(line.amountCents) || line.amountCents <= 0) {
      throw new Error("Every line's amount must be a positive number.");
    }
  }

  const debitTotal = lines.filter((l) => l.direction === "debit").reduce((sum, l) => sum + l.amountCents, 0);
  const creditTotal = lines.filter((l) => l.direction === "credit").reduce((sum, l) => sum + l.amountCents, 0);
  if (debitTotal !== creditTotal) {
    throw new UnbalancedEntryError(debitTotal, creditTotal);
  }

  const accountIds = [...new Set(lines.map((l) => l.coaAccountId))];
  const accounts = await tx
    .select({ id: chartOfAccounts.id, code: chartOfAccounts.code, nameEn: chartOfAccounts.nameEn })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), inArray(chartOfAccounts.id, accountIds)));
  if (accounts.length !== accountIds.length) {
    throw new Error("One or more accounts on this entry weren't found for your company.");
  }
  const accountById = new Map(accounts.map((a) => [a.id, a]));

  const [entry] = await tx
    .insert(journalEntries)
    .values({
      companyId,
      entryDate,
      memo,
      source: params.source ?? "manual",
      status: "Posted",
      reversalOfEntryId: params.reversalOfEntryId ?? null,
      createdByUserId,
    })
    .returning({ id: journalEntries.id });

  await tx.insert(journalEntryLines).values(
    lines.map((line, index) => ({
      journalEntryId: entry.id,
      coaAccountId: line.coaAccountId,
      debitCents: line.direction === "debit" ? line.amountCents : 0,
      creditCents: line.direction === "credit" ? line.amountCents : 0,
      memo: line.memo ?? null,
      sortOrder: index,
    })),
  );

  const lineSummary = lines
    .map((l) => {
      const account = accountById.get(l.coaAccountId);
      const label = account ? `${account.code} ${account.nameEn}` : `account #${l.coaAccountId}`;
      return `${l.direction === "debit" ? "Dr" : "Cr"} ${label} ${formatCents(l.amountCents)}`;
    })
    .join("; ");

  await logAudit(tx, {
    companyId,
    userName: actorName,
    action: params.source === "reversal" ? "Journal entry voided (reversal posted)" : "Journal entry posted",
    detail: `${memo} — ${lineSummary}`,
  });

  return entry.id;
}

/**
 * Voids a posted entry: marks it Voided and posts an automatic reversing
 * entry (every debit becomes a credit and vice versa, same accounts and
 * amounts), inside one transaction. Never deletes the original — the
 * ledger stays a complete, honest history, same principle as the
 * append-only audit_log.
 */
export async function voidJournalEntry(
  tx: Tx,
  params: { entryId: number; companyId: number; createdByUserId: string; actorName: string },
): Promise<void> {
  const [entry] = await tx
    .select()
    .from(journalEntries)
    .where(and(eq(journalEntries.id, params.entryId), eq(journalEntries.companyId, params.companyId)))
    .limit(1);
  if (!entry) throw new Error("Journal entry not found.");
  if (entry.status === "Voided") throw new Error("This entry is already voided.");

  const lines = await tx
    .select()
    .from(journalEntryLines)
    .where(eq(journalEntryLines.journalEntryId, entry.id))
    .orderBy(journalEntryLines.sortOrder);

  await tx.update(journalEntries).set({ status: "Voided" }).where(eq(journalEntries.id, entry.id));

  await postJournalEntry(tx, {
    companyId: params.companyId,
    entryDate: new Date().toISOString().slice(0, 10),
    memo: `Reversal of: ${entry.memo}`,
    lines: lines.map((line) => ({
      coaAccountId: line.coaAccountId,
      direction: line.debitCents > 0 ? "credit" : "debit",
      amountCents: line.debitCents > 0 ? line.debitCents : line.creditCents,
      memo: line.memo,
    })),
    source: "reversal",
    createdByUserId: params.createdByUserId,
    actorName: params.actorName,
    reversalOfEntryId: entry.id,
  });
}

/**
 * Per-account signed balances (in each account's own normal-balance
 * direction) for a company, restricted to Posted entries, optionally
 * within a date range. The one shared aggregation query behind Company
 * Budget Level's "actual" column, the General Ledger, and the financial
 * reports — so all three always agree with each other by construction.
 */
export async function accountBalances(
  tx: ReadableDb,
  params: { companyId: number; accountIds?: number[]; fromDate?: string; toDate?: string },
): Promise<Map<number, { debitCents: number; creditCents: number }>> {
  const conditions = [eq(chartOfAccounts.companyId, params.companyId), eq(journalEntries.status, "Posted")];
  if (params.accountIds && params.accountIds.length > 0) {
    conditions.push(inArray(journalEntryLines.coaAccountId, params.accountIds));
  }
  if (params.fromDate) conditions.push(sql`${journalEntries.entryDate} >= ${params.fromDate}`);
  if (params.toDate) conditions.push(sql`${journalEntries.entryDate} <= ${params.toDate}`);

  const rows = await tx
    .select({
      accountId: journalEntryLines.coaAccountId,
      debitTotal: sql<string>`COALESCE(SUM(${journalEntryLines.debitCents}), 0)`,
      creditTotal: sql<string>`COALESCE(SUM(${journalEntryLines.creditCents}), 0)`,
    })
    .from(journalEntryLines)
    .innerJoin(journalEntries, eq(journalEntryLines.journalEntryId, journalEntries.id))
    .innerJoin(chartOfAccounts, eq(journalEntryLines.coaAccountId, chartOfAccounts.id))
    .where(and(...conditions))
    .groupBy(journalEntryLines.coaAccountId);

  return new Map(rows.map((r) => [r.accountId, { debitCents: Number(r.debitTotal), creditCents: Number(r.creditTotal) }]));
}
