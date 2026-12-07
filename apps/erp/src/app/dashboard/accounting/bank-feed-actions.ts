"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { bankFeedProviderConfigs, bankFeedTransactions, chartOfAccounts, journalEntries, journalEntryLines } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry } from "@nalara/accounting-core";
import { getBankFeedProvider, type BankFeedProviderName } from "@/lib/bank-feed-provider";

/**
 * Live bank feeds (Tier 2) — see src/lib/bank-feed-provider.ts for the
 * provider seam. Pulling a feed only stages rows in bank_feed_transactions;
 * confirming matches is the one place anything touches the ledger, and it
 * re-verifies every id server-side exactly like the pre-existing
 * CSV-paste reconciliation flow in reconciliation-actions.ts (this feature
 * is deliberately a second front door onto the same uncleared-lines data,
 * not a replacement for it).
 */

export type BankFeedFormState = { error?: string; success?: string } | undefined;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

async function requireCompanyId() {
  const session = await requireAccountingWrite();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Your account isn't linked to a company.");
  return { session, companyId };
}

function revalidateAccounting() {
  revalidatePath("/dashboard/accounting");
}

export async function saveBankFeedConfigAction(_prevState: BankFeedFormState, formData: FormData): Promise<BankFeedFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: changing bank feed settings requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const coaAccountId = Number(formData.get("coaAccountId"));
  if (!Number.isInteger(coaAccountId)) return { error: "Choose an account." };
  const provider = String(formData.get("provider") ?? "mock");
  if (!["mock", "brick", "moota"].includes(provider)) return { error: "Choose a valid provider." };
  const bankName = String(formData.get("bankName") ?? "").trim();
  const accountNumberMasked = String(formData.get("accountNumberMasked") ?? "").trim();
  const isActive = formData.get("isActive") === "on";

  const [account] = await db
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, coaAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: "Account not found." };

  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(bankFeedProviderConfigs)
        .values({ companyId, coaAccountId, provider, bankName: bankName || null, accountNumberMasked: accountNumberMasked || null, isActive })
        .onConflictDoUpdate({
          target: [bankFeedProviderConfigs.companyId, bankFeedProviderConfigs.coaAccountId],
          set: { provider, bankName: bankName || null, accountNumberMasked: accountNumberMasked || null, isActive, updatedAt: new Date() },
        });
      await logAudit(tx, { companyId, userName: actorName(session), action: "Bank feed settings saved", detail: `Account #${coaAccountId}: ${provider}, ${isActive ? "active" : "inactive"}` });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save bank feed settings." };
  }

  revalidateAccounting();
  return { success: "Bank feed settings saved." };
}

export async function pullBankFeedTransactionsAction(_prevState: BankFeedFormState, formData: FormData): Promise<BankFeedFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const coaAccountId = Number(formData.get("coaAccountId"));
  if (!Number.isInteger(coaAccountId)) return { error: "Invalid request." };

  const [config] = await db
    .select()
    .from(bankFeedProviderConfigs)
    .where(and(eq(bankFeedProviderConfigs.companyId, companyId), eq(bankFeedProviderConfigs.coaAccountId, coaAccountId)))
    .limit(1);
  if (!config) return { error: "No bank feed configured for this account yet — set one up above." };
  if (!config.isActive) return { error: "This account's bank feed is turned off in Settings." };

  let provider;
  try {
    provider = getBankFeedProvider(config.provider as BankFeedProviderName);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Bank feed provider not available." };
  }

  const fetched = await provider.fetchTransactions({ bankName: config.bankName ?? "Bank", accountNumberMasked: config.accountNumberMasked });
  if (fetched.length === 0) return { success: "No new transactions on the feed right now." };

  try {
    await db.transaction(async (tx) => {
      let inserted = 0;
      for (const t of fetched) {
        const rows = await tx
          .insert(bankFeedTransactions)
          .values({
            companyId,
            coaAccountId,
            provider: config.provider,
            providerTransactionId: t.providerTransactionId,
            transactionDate: t.transactionDate,
            description: t.description,
            amountCents: t.amountCents,
            status: "Unmatched",
          })
          .onConflictDoNothing({
            target: [bankFeedTransactions.companyId, bankFeedTransactions.coaAccountId, bankFeedTransactions.providerTransactionId],
          })
          .returning({ id: bankFeedTransactions.id });
        inserted += rows.length;
      }
      await tx.update(bankFeedProviderConfigs).set({ lastSyncedAt: new Date() }).where(eq(bankFeedProviderConfigs.id, config.id));
      await logAudit(tx, { companyId, userName: actorName(session), action: "Bank feed pulled", detail: `Account #${coaAccountId}: ${inserted} new transaction(s) from ${config.provider}.` });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not pull the bank feed." };
  }

  revalidateAccounting();
  return { success: "Feed pulled." };
}

export type BankFeedResolution = {
  feedTransactionId: number;
  action: "match" | "new" | "ignore";
  matchedLineId?: number;
  offsetAccountId?: number;
};

export async function confirmBankFeedMatchesAction(_prevState: BankFeedFormState, formData: FormData): Promise<BankFeedFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: confirming bank feed matches requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const coaAccountId = Number(formData.get("coaAccountId"));
  if (!Number.isInteger(coaAccountId)) return { error: "Invalid request." };

  const rawResolutions = formData.get("resolutions");
  let resolutions: BankFeedResolution[] = [];
  if (typeof rawResolutions === "string" && rawResolutions.trim()) {
    try {
      const parsed = JSON.parse(rawResolutions);
      if (Array.isArray(parsed)) {
        resolutions = parsed
          .map((row) => ({
            feedTransactionId: Number(row.feedTransactionId),
            action: row.action as BankFeedResolution["action"],
            matchedLineId: row.matchedLineId != null ? Number(row.matchedLineId) : undefined,
            offsetAccountId: row.offsetAccountId != null ? Number(row.offsetAccountId) : undefined,
          }))
          .filter((r) => Number.isInteger(r.feedTransactionId) && ["match", "new", "ignore"].includes(r.action));
      }
    } catch {
      return { error: "Malformed bank feed payload." };
    }
  }
  if (resolutions.length === 0) return { error: "Nothing to confirm — resolve at least one transaction." };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, coaAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: "Account not found." };

  try {
    await db.transaction(async (tx) => {
      // Re-verify every feed transaction id actually belongs to this
      // account/company and is currently Unmatched, rather than trusting
      // the client-proposed list at face value.
      const feedIds = resolutions.map((r) => r.feedTransactionId);
      const feedRows = await tx
        .select()
        .from(bankFeedTransactions)
        .where(
          and(
            inArray(bankFeedTransactions.id, feedIds),
            eq(bankFeedTransactions.companyId, companyId),
            eq(bankFeedTransactions.coaAccountId, coaAccountId),
            eq(bankFeedTransactions.status, "Unmatched"),
          ),
        );
      const feedById = new Map(feedRows.map((f) => [f.id, f]));

      let matchedCount = 0;
      let newCount = 0;
      let ignoredCount = 0;

      for (const r of resolutions) {
        const feedTxn = feedById.get(r.feedTransactionId);
        if (!feedTxn) continue;

        if (r.action === "ignore") {
          await tx.update(bankFeedTransactions).set({ status: "Ignored" }).where(eq(bankFeedTransactions.id, feedTxn.id));
          ignoredCount += 1;
          continue;
        }

        if (r.action === "match") {
          if (!r.matchedLineId) continue;
          const [line] = await tx
            .select({ id: journalEntryLines.id })
            .from(journalEntryLines)
            .innerJoin(journalEntries, eq(journalEntryLines.journalEntryId, journalEntries.id))
            .where(
              and(
                eq(journalEntryLines.id, r.matchedLineId),
                eq(journalEntryLines.coaAccountId, coaAccountId),
                eq(journalEntries.companyId, companyId),
                eq(journalEntries.status, "Posted"),
                isNull(journalEntryLines.clearedAt),
              ),
            )
            .limit(1);
          if (!line) continue;

          await tx.update(journalEntryLines).set({ clearedAt: new Date() }).where(eq(journalEntryLines.id, line.id));
          await tx
            .update(bankFeedTransactions)
            .set({ status: "Matched", matchedJournalEntryLineId: line.id })
            .where(eq(bankFeedTransactions.id, feedTxn.id));
          matchedCount += 1;
          continue;
        }

        if (r.action === "new") {
          if (!r.offsetAccountId) continue;
          const bankDirection = feedTxn.amountCents > 0 ? "debit" : "credit";
          const offsetDirection = feedTxn.amountCents > 0 ? "credit" : "debit";
          const amount = Math.abs(feedTxn.amountCents);

          const entryId = await postJournalEntry(tx, {
            companyId,
            entryDate: feedTxn.transactionDate,
            memo: feedTxn.description || "Bank feed transaction",
            lines: [
              { coaAccountId, direction: bankDirection, amountCents: amount },
              { coaAccountId: r.offsetAccountId, direction: offsetDirection, amountCents: amount },
            ],
            source: "manual",
            createdByUserId: session.user.id,
            actorName: actorName(session),
          });

          const [newLine] = await tx
            .select({ id: journalEntryLines.id })
            .from(journalEntryLines)
            .where(and(eq(journalEntryLines.journalEntryId, entryId), eq(journalEntryLines.coaAccountId, coaAccountId)))
            .limit(1);
          if (newLine) {
            await tx.update(journalEntryLines).set({ clearedAt: new Date() }).where(eq(journalEntryLines.id, newLine.id));
            await tx
              .update(bankFeedTransactions)
              .set({ status: "Matched", matchedJournalEntryLineId: newLine.id })
              .where(eq(bankFeedTransactions.id, feedTxn.id));
          }
          newCount += 1;
        }
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Bank feed reviewed",
        detail: `${account.code} ${account.nameEn}: ${matchedCount} matched, ${newCount} new entr${newCount === 1 ? "y" : "ies"}, ${ignoredCount} ignored.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not confirm bank feed matches." };
  }

  revalidateAccounting();
  return { success: "Bank feed reviewed." };
}
