"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { bankReconciliations, chartOfAccounts, journalEntries, journalEntryLines } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";

/**
 * Bank Reconciliation (Phase 11). Matching itself happens client-side
 * (same "propose then confirm" shape as the budget CSV import, see
 * src/app/dashboard/annual-budget/actions.ts's importCompanyBudgetActualsAction) —
 * the browser parses the pasted statement CSV and proposes matches
 * against this account's uncleared journal_entry_lines by date+amount,
 * the user reviews and confirms, and only the confirmed result reaches
 * this action. "Cleared" is journal_entry_lines.clearedAt (Phase 11
 * schema addition); a completed session also gets one row in
 * bank_reconciliations purely as a visible history record.
 */

export type ReconciliationFormState = { error?: string; success?: string } | undefined;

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

export type NewReconciliationEntry = {
  date: string;
  description: string;
  amountCents: number; // signed: positive = money in (debit to the bank account), negative = money out (credit)
  offsetAccountId: number;
};

export async function confirmReconciliationAction(
  _prevState: ReconciliationFormState,
  formData: FormData,
): Promise<ReconciliationFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctOps.recon.error.forbidden", { role: roleLabel(session.user.role) }) };
  }

  const coaAccountId = Number(formData.get("coaAccountId"));
  const statementDate = String(formData.get("statementDate") ?? "");
  const statementEndingBalanceCents = parseAmountToCents(String(formData.get("statementEndingBalance") ?? ""));
  if (!Number.isInteger(coaAccountId)) return { error: t("acctOps.error.chooseAccount") };
  if (!statementDate) return { error: t("acctOps.recon.error.statementDateRequired") };
  if (statementEndingBalanceCents === null) return { error: t("acctOps.recon.error.invalidEndingBalance") };

  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, coaAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!account) return { error: t("acctOps.error.accountNotFound") };

  const matchedLineIds = formData
    .getAll("matchedLineId")
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n));

  let newEntries: NewReconciliationEntry[] = [];
  const rawNewEntries = formData.get("newEntries");
  if (typeof rawNewEntries === "string" && rawNewEntries.trim()) {
    try {
      const parsed = JSON.parse(rawNewEntries);
      if (Array.isArray(parsed)) {
        newEntries = parsed
          .map((row) => ({
            date: String(row.date ?? ""),
            description: String(row.description ?? "").slice(0, 500),
            amountCents: Number(row.amountCents),
            offsetAccountId: Number(row.offsetAccountId),
          }))
          .filter(
            (row) =>
              row.date &&
              Number.isInteger(row.amountCents) &&
              row.amountCents !== 0 &&
              Number.isInteger(row.offsetAccountId),
          );
      }
    } catch {
      return { error: t("acctOps.recon.error.malformed") };
    }
  }

  if (matchedLineIds.length === 0 && newEntries.length === 0) {
    return { error: t("acctOps.recon.error.nothing") };
  }

  try {
    await db.transaction(async (tx) => {
      if (matchedLineIds.length > 0) {
        // Re-verify every id actually belongs to this account, this
        // company, and is currently uncleared, rather than trusting the
        // client-proposed id list at face value.
        const rows = await tx
          .select({ id: journalEntryLines.id })
          .from(journalEntryLines)
          .innerJoin(journalEntries, eq(journalEntryLines.journalEntryId, journalEntries.id))
          .where(
            and(
              inArray(journalEntryLines.id, matchedLineIds),
              eq(journalEntryLines.coaAccountId, coaAccountId),
              eq(journalEntries.companyId, companyId),
              eq(journalEntries.status, "Posted"),
              isNull(journalEntryLines.clearedAt),
            ),
          );
        const verifiedIds = rows.map((r) => r.id);
        if (verifiedIds.length > 0) {
          await tx
            .update(journalEntryLines)
            .set({ clearedAt: new Date() })
            .where(inArray(journalEntryLines.id, verifiedIds));
        }
      }

      for (const entry of newEntries) {
        const bankDirection = entry.amountCents > 0 ? "debit" : "credit";
        const offsetDirection = entry.amountCents > 0 ? "credit" : "debit";
        const amount = Math.abs(entry.amountCents);

        const entryId = await postJournalEntry(tx, {
          companyId,
          entryDate: entry.date,
          memo: entry.description || t("acctOps.recon.defaultDescription"),
          lines: [
            { coaAccountId, direction: bankDirection, amountCents: amount },
            { coaAccountId: entry.offsetAccountId, direction: offsetDirection, amountCents: amount },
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
        }
      }

      await tx.insert(bankReconciliations).values({
        companyId,
        coaAccountId,
        statementDate,
        statementEndingBalanceCents,
        clearedCount: matchedLineIds.length + newEntries.length,
        reconciledByUserId: session.user.id,
      });

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Bank reconciliation completed",
        detail: `${account.code} ${account.nameEn}: statement ${statementDate}, ending balance ${formatCents(statementEndingBalanceCents)}, ${matchedLineIds.length} matched + ${newEntries.length} new transaction(s) cleared.`,
      });
    });
  } catch {
    return { error: t("acctOps.recon.error.failed") };
  }

  revalidatePath("/dashboard/accounting");
  return { success: t("acctOps.recon.success") };
}
