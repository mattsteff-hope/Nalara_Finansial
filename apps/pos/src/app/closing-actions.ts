"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, posDayCloses } from "@nalara/db/schema";
import { assertOutletAccess, requireSession } from "@nalara/auth";
import { logAudit, parseAmountToCents, postJournalEntry } from "@nalara/accounting-core";
import { getDayClose, getDaySummary } from "@/lib/pos-reports";

export type ClosingFormState = { error?: string; success?: string } | undefined;

const BUSINESS_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Phase 33 P2 — close the business day for one outlet.
 *
 * Captures the shift's sales snapshot, reconciles the cash drawer (opening
 * float + cash sales vs counted), posts the over/short entry to 8102 Other
 * Non-Operating Expense when the drawer is off, and stores the signed-off
 * close (one per outlet per business date).
 */
export async function closeDayAction(_prevState: ClosingFormState, formData: FormData): Promise<ClosingFormState> {
  let session;
  try {
    session = await requireSession();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const warehouseId = Number(formData.get("warehouseId"));
  if (!Number.isInteger(warehouseId)) return { error: "Choose an outlet." };
  try {
    assertOutletAccess(session, warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const businessDate = String(formData.get("businessDate") ?? "").trim();
  if (!BUSINESS_DAY_PATTERN.test(businessDate)) return { error: "Choose a valid business date." };

  const openingFloatCents = parseAmountToCents(String(formData.get("openingFloat") ?? "0").trim() || "0");
  const countedCashCents = parseAmountToCents(String(formData.get("countedCash") ?? "").trim());
  if (openingFloatCents === null || openingFloatCents < 0) return { error: "Enter a valid opening float." };
  if (countedCashCents === null || countedCashCents < 0) return { error: "Enter the counted cash drawer amount." };

  const checkedBy = String(formData.get("checkedBy") ?? "").trim() || null;
  const memo = String(formData.get("memo") ?? "").trim() || null;

  const existing = await getDayClose(companyId, warehouseId, businessDate);
  if (existing) return { error: "This day is already closed for this outlet." };

  const summary = await getDaySummary(companyId, warehouseId, businessDate);
  const expectedCashCents = openingFloatCents + summary.cashSalesCents;
  const varianceCents = countedCashCents - expectedCashCents;

  try {
    await db.transaction(async (tx) => {
      let journalEntryId: number | null = null;

      if (varianceCents !== 0) {
        const accounts = await tx
          .select({ id: chartOfAccounts.id, code: chartOfAccounts.code })
          .from(chartOfAccounts)
          .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.isActive, true)));
        const cashAccount = accounts.find((account) => account.code === "1101");
        const overShortAccount = accounts.find((account) => account.code === "8102");
        if (!cashAccount || !overShortAccount) {
          throw new Error("Cash (1101) and Other Non-Operating Expense (8102) accounts are required for the over/short entry.");
        }

        const amount = Math.abs(varianceCents);
        journalEntryId = await postJournalEntry(tx, {
          companyId,
          entryDate: businessDate,
          memo: `Cash over/short, ${businessDate}`,
          lines:
            varianceCents < 0
              ? [
                  { coaAccountId: overShortAccount.id, direction: "debit" as const, amountCents: amount, memo: "Cash drawer short" },
                  { coaAccountId: cashAccount.id, direction: "credit" as const, amountCents: amount, memo: "Cash drawer short" },
                ]
              : [
                  { coaAccountId: cashAccount.id, direction: "debit" as const, amountCents: amount, memo: "Cash drawer over" },
                  { coaAccountId: overShortAccount.id, direction: "credit" as const, amountCents: amount, memo: "Cash drawer over" },
                ],
          source: "manual",
          createdByUserId: session.user.id,
          actorName: session.user.name ?? session.user.email ?? "Unknown",
        });
      }

      await tx.insert(posDayCloses).values({
        companyId,
        warehouseId,
        businessDate,
        orderCount: summary.orderCount,
        salesCents: summary.salesCents,
        cashSalesCents: summary.cashSalesCents,
        cardSalesCents: summary.cardSalesCents,
        qrisSalesCents: summary.qrisSalesCents,
        otherSalesCents: summary.otherSalesCents,
        discountCents: summary.discountCents,
        ppnCents: summary.ppnCents,
        cogsCents: summary.cogsCents,
        stockVarianceCents: summary.stockVarianceCents,
        openingFloatCents,
        expectedCashCents,
        countedCashCents,
        varianceCents,
        journalEntryId,
        checkedBy,
        memo,
        closedByUserId: session.user.id,
      });

      await logAudit(tx, {
        companyId,
        userName: session.user.name ?? session.user.email ?? "Unknown",
        action: "Day closed",
        detail: `${businessDate}: ${summary.orderCount} order(s), cash variance ${(varianceCents / 100).toFixed(2)}.`,
      });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not close this day.";
    if (message.includes("uq_pos_day_closes_warehouse_date")) {
      return { error: "This day is already closed for this outlet." };
    }
    return { error: message };
  }

  revalidatePath("/closing");
  revalidatePath("/manager");
  revalidatePath("/");
  return { success: `Day closed${varianceCents !== 0 ? ` with ${varianceCents < 0 ? "a short" : "an overage"} of ${Math.abs(varianceCents / 100).toFixed(2)}` : " and the drawer balanced"}.` };
}
