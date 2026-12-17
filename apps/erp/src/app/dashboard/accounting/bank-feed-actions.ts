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
import { getServerI18n } from "@/lib/lang-server";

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

function authErrorMessage(error: unknown, t: (key: string) => string): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("read-only in Accounting")) return t("acctOps.error.readOnly");
  if (message.includes("linked to a company")) return t("settingsAuth.error.notLinked");
  return t("acctOps.error.notAuthorized");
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
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctOps.bankFeed.error.forbiddenSettings", { role: roleLabel(session.user.role) }) };
  }

  const coaAccountId = Number(formData.get("coaAccountId"));
  if (!Number.isInteger(coaAccountId)) return { error: t("acctOps.error.chooseAccount") };
  const provider = String(formData.get("provider") ?? "mock");
  if (!["mock", "brick", "moota"].includes(provider)) return { error: t("acctOps.bankFeed.error.invalidProvider") };
  const bankName = String(formData.get("bankName") ?? "").trim();
  const accountNumberMasked = String(formData.get("accountNumberMasked") ?? "").trim();
  const isActive = formData.get("isActive") === "on";

  const [account] = await db
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, coaAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: t("acctOps.error.accountNotFound") };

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
  } catch {
    return { error: t("acctOps.bankFeed.error.save") };
  }

  revalidateAccounting();
  return { success: t("acctOps.bankFeed.success.saved") };
}

export async function pullBankFeedTransactionsAction(_prevState: BankFeedFormState, formData: FormData): Promise<BankFeedFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const coaAccountId = Number(formData.get("coaAccountId"));
  if (!Number.isInteger(coaAccountId)) return { error: t("settingsAuth.error.invalidRequest") };

  const [config] = await db
    .select()
    .from(bankFeedProviderConfigs)
    .where(and(eq(bankFeedProviderConfigs.companyId, companyId), eq(bankFeedProviderConfigs.coaAccountId, coaAccountId)))
    .limit(1);
  if (!config) return { error: t("acctOps.bankFeed.error.notConfigured") };
  if (!config.isActive) return { error: t("acctOps.bankFeed.error.inactive") };

  let provider;
  try {
    provider = getBankFeedProvider(config.provider as BankFeedProviderName);
  } catch {
    return { error: t("acctOps.bankFeed.error.provider") };
  }

  const fetched = await provider.fetchTransactions({ bankName: config.bankName ?? "Bank", accountNumberMasked: config.accountNumberMasked });
  if (fetched.length === 0) return { success: t("acctOps.bankFeed.success.noNew") };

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
  } catch {
    return { error: t("acctOps.bankFeed.error.pull") };
  }

  revalidateAccounting();
  return { success: t("acctOps.bankFeed.success.pulled") };
}

export type BankFeedResolution = {
  feedTransactionId: number;
  action: "match" | "new" | "ignore";
  matchedLineId?: number;
  offsetAccountId?: number;
};

export async function confirmBankFeedMatchesAction(_prevState: BankFeedFormState, formData: FormData): Promise<BankFeedFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctOps.bankFeed.error.forbiddenConfirm", { role: roleLabel(session.user.role) }) };
  }

  const coaAccountId = Number(formData.get("coaAccountId"));
  if (!Number.isInteger(coaAccountId)) return { error: t("settingsAuth.error.invalidRequest") };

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
      return { error: t("acctOps.bankFeed.error.malformed") };
    }
  }
  if (resolutions.length === 0) return { error: t("acctOps.bankFeed.error.nothingToConfirm") };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, coaAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: t("acctOps.error.accountNotFound") };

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
            memo: feedTxn.description || t("acctOps.bankFeed.defaultDescription"),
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
  } catch {
    return { error: t("acctOps.bankFeed.error.confirm") };
  }

  revalidateAccounting();
  return { success: t("acctOps.bankFeed.success.confirmed") };
}
