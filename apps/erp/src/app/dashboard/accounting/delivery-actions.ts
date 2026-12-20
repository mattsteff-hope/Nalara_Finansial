"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, deliveryProviderConfigs, deliverySettlements } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry } from "@nalara/accounting-core";
import { formatCents } from "@nalara/accounting-core";
import { getDeliveryConnector, DELIVERY_PLATFORM_LABELS, type DeliveryPlatformName, type DeliveryProviderName } from "@/lib/delivery-connector";
import { getServerI18n } from "@/lib/lang-server";
import { reportOperationalFailure, withRetry } from "@/lib/operational-guardrails";
import { companyHasFeature, getCompanyEntitlements } from "@/lib/billing/server";
import { hasFeature } from "@/lib/billing/entitlements";
import { fairUseLimitsForPlan, hasReachedFairUseLimit } from "@/lib/billing/fair-use";
import { countActiveConnectors } from "@/lib/billing/fair-use-server";

/**
 * Delivery-platform settlement sync (Phase 28) — GoFood, GrabFood. See
 * src/lib/delivery-connector.ts for the provider seam. Pulling only
 * stages delivery_settlements rows (status "Pending"); "Post" is the
 * one action that touches the ledger, booking a single balanced
 * journal entry per settlement: Dr deposit account (net payout) + Dr
 * fee expense account (commission + other fees) = Cr revenue account
 * (gross sale) — the exact same posting rule marketplace-actions.ts
 * uses for a marketplace payout, since the accounting shape is
 * identical: an order was sold, the platform deducted its commission,
 * and only the net reaches the bank. No customer invoice is created —
 * nothing to keep in Accounts Receivable, the sale was already
 * collected by the platform.
 *
 * Scope boundary (disclosed, not hidden): this reconciles a
 * delivery-platform *payout* against the books. It does not pull a
 * delivery order into apps/pos's pos_orders/pos_order_lines as a live
 * order a kitchen would see — GoFood/GrabFood's own merchant apps and
 * printers already handle order intake at the counter; duplicating
 * that here would be a materially different, order-intake feature, not
 * attempted this phase.
 */

export type DeliveryFormState = { error?: string; success?: string } | undefined;

const DELIVERY_PLATFORMS: DeliveryPlatformName[] = ["gofood", "grabfood"];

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

export async function saveDeliveryProviderConfigAction(_prevState: DeliveryFormState, formData: FormData): Promise<DeliveryFormState> {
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
    return { error: t("acctOps.delivery.error.forbiddenSettings", { role: roleLabel(session.user.role) }) };
  }

  const platform = String(formData.get("platform") ?? "");
  if (!DELIVERY_PLATFORMS.includes(platform as DeliveryPlatformName)) return { error: t("acctOps.delivery.error.invalid") };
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
        .select({ isActive: deliveryProviderConfigs.isActive })
        .from(deliveryProviderConfigs)
        .where(
          and(
            eq(deliveryProviderConfigs.companyId, companyId),
            eq(deliveryProviderConfigs.platform, platform),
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
        .insert(deliveryProviderConfigs)
        .values({ companyId, platform, provider: "mock", storeName: storeName || null, revenueAccountId, feeExpenseAccountId, depositAccountId, isActive })
        .onConflictDoUpdate({
          target: [deliveryProviderConfigs.companyId, deliveryProviderConfigs.platform],
          set: { storeName: storeName || null, revenueAccountId, feeExpenseAccountId, depositAccountId, isActive, updatedAt: new Date() },
        });
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Delivery connector settings saved",
        detail: `${DELIVERY_PLATFORM_LABELS[platform as DeliveryPlatformName]}: ${isActive ? "active" : "inactive"}`,
      });
    });
  } catch {
    return { error: t("acctOps.delivery.error.save") };
  }

  revalidateAccounting();
  return { success: t("acctOps.delivery.success.saved") };
}

export async function pullDeliverySettlementsAction(_prevState: DeliveryFormState, formData: FormData): Promise<DeliveryFormState> {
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

  const platform = String(formData.get("platform") ?? "");
  if (!DELIVERY_PLATFORMS.includes(platform as DeliveryPlatformName)) return { error: t("settingsAuth.error.invalidRequest") };

  const [config] = await db
    .select()
    .from(deliveryProviderConfigs)
    .where(and(eq(deliveryProviderConfigs.companyId, companyId), eq(deliveryProviderConfigs.platform, platform)))
    .limit(1);
  if (!config) return { error: t("acctOps.delivery.error.notConfigured") };
  if (!config.isActive) return { error: t("acctOps.delivery.error.inactive") };

  let connector;
  try {
    connector = getDeliveryConnector(config.provider as DeliveryProviderName);
  } catch {
    return { error: t("acctOps.delivery.error.provider") };
  }

  const fetched = await withRetry(
    () => connector.fetchSettlements({ platform: platform as DeliveryPlatformName, storeName: config.storeName }),
    { attempts: 3, baseDelayMs: 300 },
  ).catch(async (error: unknown) => {
    await reportOperationalFailure({
      area: "sync",
      event: "delivery_settlements_pull_failed",
      companyId,
      error,
      metadata: { platform, provider: config.provider },
    });
    return null;
  });
  if (fetched === null) return { error: t("acctOps.delivery.error.pull") };
  if (fetched.length === 0) return { success: t("acctOps.delivery.success.noNew") };

  try {
    await db.transaction(async (tx) => {
      let inserted = 0;
      for (const s of fetched) {
        const rows = await tx
          .insert(deliverySettlements)
          .values({
            companyId,
            platform,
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
            target: [deliverySettlements.companyId, deliverySettlements.platform, deliverySettlements.providerSettlementId],
          })
          .returning({ id: deliverySettlements.id });
        inserted += rows.length;
      }
      await tx.update(deliveryProviderConfigs).set({ lastSyncedAt: new Date() }).where(eq(deliveryProviderConfigs.id, config.id));
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Delivery settlements pulled",
        detail: `${DELIVERY_PLATFORM_LABELS[platform as DeliveryPlatformName]}: ${inserted} new settlement(s).`,
      });
    });
  } catch (error) {
    await reportOperationalFailure({
      area: "sync",
      event: "delivery_settlements_import_failed",
      companyId,
      error,
      metadata: { platform, provider: config.provider },
    });
    return { error: t("acctOps.delivery.error.pull") };
  }

  revalidateAccounting();
  return { success: t("acctOps.delivery.success.pulled") };
}

export async function postDeliverySettlementAction(_prevState: DeliveryFormState, formData: FormData): Promise<DeliveryFormState> {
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
    return { error: t("acctOps.delivery.error.forbiddenPost", { role: roleLabel(session.user.role) }) };
  }

  const settlementId = Number(formData.get("settlementId"));
  if (!Number.isInteger(settlementId)) return { error: t("settingsAuth.error.invalidRequest") };

  const [settlement] = await db
    .select()
    .from(deliverySettlements)
    .where(and(eq(deliverySettlements.id, settlementId), eq(deliverySettlements.companyId, companyId)))
    .limit(1);
  if (!settlement) return { error: t("acctOps.delivery.error.settlementNotFound") };
  if (settlement.status !== "Pending") return { error: t("acctOps.common.alreadyStatus", { status: t(`acctOps.status.${settlement.status}`) }) };

  const [config] = await db
    .select()
    .from(deliveryProviderConfigs)
    .where(and(eq(deliveryProviderConfigs.companyId, companyId), eq(deliveryProviderConfigs.platform, settlement.platform)))
    .limit(1);
  if (!config) return { error: t("acctOps.delivery.error.noConnectorConfig") };

  const feeTotalCents = settlement.commissionFeeCents + settlement.otherFeeCents;

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: settlement.settlementDate,
        memo: `${DELIVERY_PLATFORM_LABELS[settlement.platform as DeliveryPlatformName]} settlement — ${settlement.orderReference}`,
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
        .update(deliverySettlements)
        .set({ status: "Posted", journalEntryId: entryId, postedByUserId: session.user.id })
        .where(eq(deliverySettlements.id, settlementId));

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Delivery settlement posted",
        detail: `${settlement.orderReference}: gross ${formatCents(settlement.grossSalesCents)}, fees ${formatCents(feeTotalCents)}, net ${formatCents(settlement.netPayoutCents)}.`,
      });
    });
  } catch {
    return { error: t("acctOps.delivery.error.post") };
  }

  revalidateAccounting();
  return { success: t("acctOps.delivery.success.posted") };
}

export async function ignoreDeliverySettlementAction(_prevState: DeliveryFormState, formData: FormData): Promise<DeliveryFormState> {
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
    .from(deliverySettlements)
    .where(and(eq(deliverySettlements.id, settlementId), eq(deliverySettlements.companyId, companyId)))
    .limit(1);
  if (!settlement) return { error: t("acctOps.delivery.error.settlementNotFound") };
  if (settlement.status !== "Pending") return { error: t("acctOps.common.alreadyStatus", { status: t(`acctOps.status.${settlement.status}`) }) };

  await db.transaction(async (tx) => {
    await tx.update(deliverySettlements).set({ status: "Ignored" }).where(eq(deliverySettlements.id, settlementId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "Delivery settlement ignored", detail: settlement.orderReference });
  });

  revalidateAccounting();
  return { success: t("acctOps.delivery.success.ignored") };
}
