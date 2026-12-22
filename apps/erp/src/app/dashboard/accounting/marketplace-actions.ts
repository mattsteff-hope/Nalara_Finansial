"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, marketplaceConnectorConfigs, marketplaceSettlements } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry } from "@nalara/accounting-core";
import { formatCents } from "@nalara/accounting-core";
import { getMarketplaceConnector, MARKETPLACE_LABELS, type MarketplaceName, type MarketplaceProviderName } from "@/lib/marketplace-connector";

/**
 * Marketplace settlement sync (Tier 2) — Shopee, Tokopedia, TikTok Shop.
 * See src/lib/marketplace-connector.ts for the provider seam. Pulling
 * only stages marketplace_settlements rows (status "Pending"); "Post"
 * is the one action that touches the ledger, booking a single balanced
 * journal entry per settlement: Dr deposit account (net payout) + Dr
 * fee expense account (commission + other fees) = Cr revenue account
 * (gross sale). No customer invoice is created — the sale was already
 * collected by the marketplace, so there's nothing to keep in
 * Accounts Receivable; this mirrors how Xero/Jurnal.id book a
 * marketplace payout as a sales receipt/journal, not a fresh invoice.
 */

export type MarketplaceFormState = { error?: string; success?: string } | undefined;

const MARKETPLACES: MarketplaceName[] = ["shopee", "tokopedia", "tiktok_shop"];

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

export async function saveMarketplaceConnectorConfigAction(_prevState: MarketplaceFormState, formData: FormData): Promise<MarketplaceFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: changing marketplace connector settings requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const marketplace = String(formData.get("marketplace") ?? "");
  if (!MARKETPLACES.includes(marketplace as MarketplaceName)) return { error: "Choose a valid marketplace." };
  const storeName = String(formData.get("storeName") ?? "").trim();
  const revenueAccountId = Number(formData.get("revenueAccountId"));
  const feeExpenseAccountId = Number(formData.get("feeExpenseAccountId"));
  const depositAccountId = Number(formData.get("depositAccountId"));
  const isActive = formData.get("isActive") === "on";

  if (!Number.isInteger(revenueAccountId)) return { error: "Choose a revenue account." };
  if (!Number.isInteger(feeExpenseAccountId)) return { error: "Choose a platform-fee expense account." };
  if (!Number.isInteger(depositAccountId)) return { error: "Choose a deposit account." };

  const accountRows = await db
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(eq(chartOfAccounts.companyId, companyId));
  const validIds = new Set(accountRows.map((a) => a.id));
  if (!validIds.has(revenueAccountId) || !validIds.has(feeExpenseAccountId) || !validIds.has(depositAccountId)) {
    return { error: "One or more accounts weren't found." };
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(marketplaceConnectorConfigs)
        .values({ companyId, marketplace, provider: "mock", storeName: storeName || null, revenueAccountId, feeExpenseAccountId, depositAccountId, isActive })
        .onConflictDoUpdate({
          target: [marketplaceConnectorConfigs.companyId, marketplaceConnectorConfigs.marketplace],
          set: { storeName: storeName || null, revenueAccountId, feeExpenseAccountId, depositAccountId, isActive, updatedAt: new Date() },
        });
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Marketplace connector settings saved",
        detail: `${MARKETPLACE_LABELS[marketplace as MarketplaceName]}: ${isActive ? "active" : "inactive"}`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save marketplace connector settings." };
  }

  revalidateAccounting();
  return { success: "Marketplace connector settings saved." };
}

export async function pullMarketplaceSettlementsAction(_prevState: MarketplaceFormState, formData: FormData): Promise<MarketplaceFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const marketplace = String(formData.get("marketplace") ?? "");
  if (!MARKETPLACES.includes(marketplace as MarketplaceName)) return { error: "Invalid request." };

  const [config] = await db
    .select()
    .from(marketplaceConnectorConfigs)
    .where(and(eq(marketplaceConnectorConfigs.companyId, companyId), eq(marketplaceConnectorConfigs.marketplace, marketplace)))
    .limit(1);
  if (!config) return { error: "No connector configured for this marketplace yet — set one up above." };
  if (!config.isActive) return { error: "This marketplace connector is turned off in Settings." };

  let connector;
  try {
    connector = getMarketplaceConnector(config.provider as MarketplaceProviderName);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Marketplace connector not available." };
  }

  const fetched = await connector.fetchSettlements({ marketplace: marketplace as MarketplaceName, storeName: config.storeName });
  if (fetched.length === 0) return { success: "No new settlements right now." };

  try {
    await db.transaction(async (tx) => {
      let inserted = 0;
      for (const s of fetched) {
        const rows = await tx
          .insert(marketplaceSettlements)
          .values({
            companyId,
            marketplace,
            providerSettlementId: s.providerSettlementId,
            settlementDate: s.settlementDate,
            orderReference: s.orderReference,
            grossSalesCents: s.grossSalesCents,
            commissionFeeCents: s.commissionFeeCents,
            otherFeeCents: s.otherFeeCents,
            netPayoutCents: s.netPayoutCents,
            status: "Pending",
          })
          .onConflictDoNothing({
            target: [marketplaceSettlements.companyId, marketplaceSettlements.marketplace, marketplaceSettlements.providerSettlementId],
          })
          .returning({ id: marketplaceSettlements.id });
        inserted += rows.length;
      }
      await tx.update(marketplaceConnectorConfigs).set({ lastSyncedAt: new Date() }).where(eq(marketplaceConnectorConfigs.id, config.id));
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Marketplace settlements pulled",
        detail: `${MARKETPLACE_LABELS[marketplace as MarketplaceName]}: ${inserted} new settlement(s).`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not pull settlements." };
  }

  revalidateAccounting();
  return { success: "Settlements pulled." };
}

export async function postMarketplaceSettlementAction(_prevState: MarketplaceFormState, formData: FormData): Promise<MarketplaceFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: posting a marketplace settlement requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const settlementId = Number(formData.get("settlementId"));
  if (!Number.isInteger(settlementId)) return { error: "Invalid request." };

  const [settlement] = await db
    .select()
    .from(marketplaceSettlements)
    .where(and(eq(marketplaceSettlements.id, settlementId), eq(marketplaceSettlements.companyId, companyId)))
    .limit(1);
  if (!settlement) return { error: "Settlement not found." };
  if (settlement.status !== "Pending") return { error: `Already ${settlement.status}.` };

  const [config] = await db
    .select()
    .from(marketplaceConnectorConfigs)
    .where(and(eq(marketplaceConnectorConfigs.companyId, companyId), eq(marketplaceConnectorConfigs.marketplace, settlement.marketplace)))
    .limit(1);
  if (!config) return { error: "Marketplace connector settings not found — configure revenue/fee/deposit accounts first." };

  const feeTotalCents = settlement.commissionFeeCents + settlement.otherFeeCents;

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: settlement.settlementDate,
        memo: `${MARKETPLACE_LABELS[settlement.marketplace as MarketplaceName]} settlement — ${settlement.orderReference}`,
        lines: [
          { coaAccountId: config.depositAccountId, direction: "debit", amountCents: settlement.netPayoutCents },
          { coaAccountId: config.feeExpenseAccountId, direction: "debit", amountCents: feeTotalCents },
          { coaAccountId: config.revenueAccountId, direction: "credit", amountCents: settlement.grossSalesCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx
        .update(marketplaceSettlements)
        .set({ status: "Posted", journalEntryId: entryId, postedByUserId: session.user.id })
        .where(eq(marketplaceSettlements.id, settlementId));

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Marketplace settlement posted",
        detail: `${settlement.orderReference}: gross ${formatCents(settlement.grossSalesCents)}, fees ${formatCents(feeTotalCents)}, net ${formatCents(settlement.netPayoutCents)}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not post this settlement." };
  }

  revalidateAccounting();
  return { success: "Settlement posted." };
}

export async function ignoreMarketplaceSettlementAction(_prevState: MarketplaceFormState, formData: FormData): Promise<MarketplaceFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const settlementId = Number(formData.get("settlementId"));
  if (!Number.isInteger(settlementId)) return { error: "Invalid request." };

  const [settlement] = await db
    .select()
    .from(marketplaceSettlements)
    .where(and(eq(marketplaceSettlements.id, settlementId), eq(marketplaceSettlements.companyId, companyId)))
    .limit(1);
  if (!settlement) return { error: "Settlement not found." };
  if (settlement.status !== "Pending") return { error: `Already ${settlement.status}.` };

  await db.transaction(async (tx) => {
    await tx.update(marketplaceSettlements).set({ status: "Ignored" }).where(eq(marketplaceSettlements.id, settlementId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "Marketplace settlement ignored", detail: settlement.orderReference });
  });

  revalidateAccounting();
  return { success: "Ignored." };
}
