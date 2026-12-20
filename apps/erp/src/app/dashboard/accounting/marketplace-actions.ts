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
import { getServerI18n } from "@/lib/lang-server";
import { reportOperationalFailure, withRetry } from "@/lib/operational-guardrails";
import { companyHasFeature, getCompanyEntitlements } from "@/lib/billing/server";
import { hasFeature } from "@/lib/billing/entitlements";
import { fairUseLimitsForPlan, hasReachedFairUseLimit } from "@/lib/billing/fair-use";
import { countActiveConnectors } from "@/lib/billing/fair-use-server";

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

export async function saveMarketplaceConnectorConfigAction(_prevState: MarketplaceFormState, formData: FormData): Promise<MarketplaceFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const entitlements = await getCompanyEntitlements(companyId);
  if (!hasFeature(entitlements, "integrations")) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.integrations") }) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctOps.marketplace.error.forbiddenSettings", { role: roleLabel(session.user.role) }) };
  }

  const marketplace = String(formData.get("marketplace") ?? "");
  if (!MARKETPLACES.includes(marketplace as MarketplaceName)) return { error: t("acctOps.marketplace.error.invalid") };
  const storeName = String(formData.get("storeName") ?? "").trim();
  const revenueAccountId = Number(formData.get("revenueAccountId"));
  const feeExpenseAccountId = Number(formData.get("feeExpenseAccountId"));
  const depositAccountId = Number(formData.get("depositAccountId"));
  const isActive = formData.get("isActive") === "on";

  if (!Number.isInteger(revenueAccountId)) return { error: t("acctOps.error.chooseRevenueAccount") };
  if (!Number.isInteger(feeExpenseAccountId)) return { error: t("acctOps.error.chooseFeeExpenseAccount") };
  if (!Number.isInteger(depositAccountId)) return { error: t("acctOps.error.chooseDepositAccount") };

  const accountRows = await db
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(eq(chartOfAccounts.companyId, companyId));
  const validIds = new Set(accountRows.map((a) => a.id));
  if (!validIds.has(revenueAccountId) || !validIds.has(feeExpenseAccountId) || !validIds.has(depositAccountId)) {
    return { error: t("acctOps.error.accountsNotFound") };
  }

  if (isActive) {
    const fairUseLimits = fairUseLimitsForPlan(entitlements.plan.code);
    if (fairUseLimits) {
      const [existing] = await db
        .select({ isActive: marketplaceConnectorConfigs.isActive })
        .from(marketplaceConnectorConfigs)
        .where(
          and(
            eq(marketplaceConnectorConfigs.companyId, companyId),
            eq(marketplaceConnectorConfigs.marketplace, marketplace),
          ),
        )
        .limit(1);
      if (
        existing?.isActive !== true &&
        hasReachedFairUseLimit(await countActiveConnectors(companyId), fairUseLimits.activeConnectors)
      ) {
        return { error: t("billing.limit.connectors", { limit: fairUseLimits.activeConnectors }) };
      }
    }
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
  } catch {
    return { error: t("acctOps.marketplace.error.save") };
  }

  revalidateAccounting();
  return { success: t("acctOps.marketplace.success.saved") };
}

export async function pullMarketplaceSettlementsAction(_prevState: MarketplaceFormState, formData: FormData): Promise<MarketplaceFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!(await companyHasFeature(companyId, "integrations"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.integrations") }) };
  }

  const marketplace = String(formData.get("marketplace") ?? "");
  if (!MARKETPLACES.includes(marketplace as MarketplaceName)) return { error: t("settingsAuth.error.invalidRequest") };

  const [config] = await db
    .select()
    .from(marketplaceConnectorConfigs)
    .where(and(eq(marketplaceConnectorConfigs.companyId, companyId), eq(marketplaceConnectorConfigs.marketplace, marketplace)))
    .limit(1);
  if (!config) return { error: t("acctOps.marketplace.error.notConfigured") };
  if (!config.isActive) return { error: t("acctOps.marketplace.error.inactive") };

  let connector;
  try {
    connector = getMarketplaceConnector(config.provider as MarketplaceProviderName);
  } catch {
    return { error: t("acctOps.marketplace.error.provider") };
  }

  const fetched = await withRetry(
    () => connector.fetchSettlements({ marketplace: marketplace as MarketplaceName, storeName: config.storeName }),
    { attempts: 3, baseDelayMs: 300 },
  ).catch(async (error: unknown) => {
    await reportOperationalFailure({
      area: "sync",
      event: "marketplace_settlements_pull_failed",
      companyId,
      error,
      metadata: { marketplace, provider: config.provider },
    });
    return null;
  });
  if (fetched === null) return { error: t("acctOps.marketplace.error.pull") };
  if (fetched.length === 0) return { success: t("acctOps.marketplace.success.noNew") };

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
    await reportOperationalFailure({
      area: "sync",
      event: "marketplace_settlements_import_failed",
      companyId,
      error,
      metadata: { marketplace, provider: config.provider },
    });
    return { error: t("acctOps.marketplace.error.pull") };
  }

  revalidateAccounting();
  return { success: t("acctOps.marketplace.success.pulled") };
}

export async function postMarketplaceSettlementAction(_prevState: MarketplaceFormState, formData: FormData): Promise<MarketplaceFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!(await companyHasFeature(companyId, "integrations"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.integrations") }) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctOps.marketplace.error.forbiddenPost", { role: roleLabel(session.user.role) }) };
  }

  const settlementId = Number(formData.get("settlementId"));
  if (!Number.isInteger(settlementId)) return { error: t("settingsAuth.error.invalidRequest") };

  const [settlement] = await db
    .select()
    .from(marketplaceSettlements)
    .where(and(eq(marketplaceSettlements.id, settlementId), eq(marketplaceSettlements.companyId, companyId)))
    .limit(1);
  if (!settlement) return { error: t("acctOps.marketplace.error.settlementNotFound") };
  if (settlement.status !== "Pending") return { error: t("acctOps.common.alreadyStatus", { status: t(`acctOps.status.${settlement.status}`) }) };

  const [config] = await db
    .select()
    .from(marketplaceConnectorConfigs)
    .where(and(eq(marketplaceConnectorConfigs.companyId, companyId), eq(marketplaceConnectorConfigs.marketplace, settlement.marketplace)))
    .limit(1);
  if (!config) return { error: t("acctOps.marketplace.error.noConnectorConfig") };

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
  } catch {
    return { error: t("acctOps.marketplace.error.post") };
  }

  revalidateAccounting();
  return { success: t("acctOps.marketplace.success.posted") };
}

export async function ignoreMarketplaceSettlementAction(_prevState: MarketplaceFormState, formData: FormData): Promise<MarketplaceFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!(await companyHasFeature(companyId, "integrations"))) {
    return { error: t("billing.error.featureNotIncluded", { feature: t("billing.feature.integrations") }) };
  }

  const settlementId = Number(formData.get("settlementId"));
  if (!Number.isInteger(settlementId)) return { error: t("settingsAuth.error.invalidRequest") };

  const [settlement] = await db
    .select()
    .from(marketplaceSettlements)
    .where(and(eq(marketplaceSettlements.id, settlementId), eq(marketplaceSettlements.companyId, companyId)))
    .limit(1);
  if (!settlement) return { error: t("acctOps.marketplace.error.settlementNotFound") };
  if (settlement.status !== "Pending") return { error: t("acctOps.common.alreadyStatus", { status: t(`acctOps.status.${settlement.status}`) }) };

  await db.transaction(async (tx) => {
    await tx.update(marketplaceSettlements).set({ status: "Ignored" }).where(eq(marketplaceSettlements.id, settlementId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "Marketplace settlement ignored", detail: settlement.orderReference });
  });

  revalidateAccounting();
  return { success: t("acctOps.marketplace.success.ignored") };
}
