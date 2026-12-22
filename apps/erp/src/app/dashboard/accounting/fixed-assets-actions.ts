"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, depreciationEntries, fixedAssets } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";

/**
 * Fixed Assets & Depreciation (Phase 13) — commercial (book) straight-line
 * depreciation only, no Indonesian fiscal/tax depreciation groups in this
 * pass (see the comment on fixedAssets in src/db/schema.ts). Registering
 * an asset posts its own acquisition entry immediately, same "quick and
 * real" philosophy as everything else here. "Run depreciation" is a bulk
 * action: pick a period, and every Active asset not yet fully depreciated
 * gets one month's straight-line depreciation posted, guarded against
 * being run twice for the same period by depreciation_entries' unique
 * (assetId, periodDate) index.
 */

export type FixedAssetFormState = { error?: string; success?: string } | undefined;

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
  revalidatePath("/dashboard");
}

/** Straight-line monthly depreciation, rounded to the nearest cent. */
function monthlyDepreciationCents(acquisitionCostCents: number, salvageValueCents: number, usefulLifeMonths: number): number {
  if (usefulLifeMonths <= 0) return 0;
  return Math.round((acquisitionCostCents - salvageValueCents) / usefulLifeMonths);
}

// ---------- Register asset ----------

export async function registerAssetAction(_prevState: FixedAssetFormState, formData: FormData): Promise<FixedAssetFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const assetAccountId = Number(formData.get("assetAccountId"));
  const accumulatedDepreciationAccountId = Number(formData.get("accumulatedDepreciationAccountId"));
  const depreciationExpenseAccountId = Number(formData.get("depreciationExpenseAccountId"));
  const offsetAccountId = Number(formData.get("offsetAccountId"));
  const acquisitionDate = String(formData.get("acquisitionDate") ?? "");
  const usefulLifeMonths = Number(formData.get("usefulLifeMonths"));

  if (!name) return { error: "Asset name is required." };
  if (!Number.isInteger(assetAccountId)) return { error: "Choose the asset (Fixed Asset) account." };
  if (!Number.isInteger(accumulatedDepreciationAccountId)) return { error: "Choose the accumulated depreciation account." };
  if (!Number.isInteger(depreciationExpenseAccountId)) return { error: "Choose the depreciation expense account." };
  if (!Number.isInteger(offsetAccountId)) return { error: "Choose which account this was paid from / payable to." };
  if (!acquisitionDate) return { error: "Acquisition date is required." };
  if (!Number.isInteger(usefulLifeMonths) || usefulLifeMonths <= 0) return { error: "Enter a valid useful life in months." };

  const acquisitionCostCents = parseAmountToCents(String(formData.get("acquisitionCost") ?? ""));
  if (acquisitionCostCents === null || acquisitionCostCents <= 0) return { error: "Enter a valid acquisition cost." };

  const salvageRaw = String(formData.get("salvageValue") ?? "").trim();
  const salvageValueCents = salvageRaw ? parseAmountToCents(salvageRaw) : 0;
  if (salvageValueCents === null || salvageValueCents < 0) return { error: "Enter a valid salvage value (0 or more)." };
  if (salvageValueCents >= acquisitionCostCents) return { error: "Salvage value must be less than the acquisition cost." };

  const accountIds = [assetAccountId, accumulatedDepreciationAccountId, depreciationExpenseAccountId, offsetAccountId];
  const accounts = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), inArray(chartOfAccounts.id, accountIds)));
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  if (accountById.size !== new Set(accountIds).size) return { error: "One or more chosen accounts weren't found." };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: acquisitionDate,
        memo: `Fixed asset acquired — ${name}`,
        lines: [
          { coaAccountId: assetAccountId, direction: "debit", amountCents: acquisitionCostCents },
          { coaAccountId: offsetAccountId, direction: "credit", amountCents: acquisitionCostCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx.insert(fixedAssets).values({
        companyId,
        name,
        assetAccountId,
        accumulatedDepreciationAccountId,
        depreciationExpenseAccountId,
        acquisitionDate,
        acquisitionCostCents,
        usefulLifeMonths,
        salvageValueCents: salvageValueCents ?? 0,
        status: "Active",
        journalEntryId: entryId,
        createdByUserId: session.user.id,
      });

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Fixed asset registered",
        detail: `${name}, ${formatCents(acquisitionCostCents)}, ${usefulLifeMonths}mo useful life.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not register this asset." };
  }

  revalidateAccounting();
  return { success: "Asset registered." };
}

// ---------- Run depreciation (bulk, one period at a time) ----------

export async function runDepreciationAction(_prevState: FixedAssetFormState, formData: FormData): Promise<FixedAssetFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: running depreciation requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const periodDate = String(formData.get("periodDate") ?? "");
  if (!periodDate) return { error: "Choose a period date." };

  const activeAssets = await db
    .select()
    .from(fixedAssets)
    .where(and(eq(fixedAssets.companyId, companyId), eq(fixedAssets.status, "Active")));
  if (activeAssets.length === 0) return { error: "No active assets to depreciate." };

  const eligible = activeAssets.filter((a) => a.acquisitionDate <= periodDate);
  if (eligible.length === 0) return { error: "No active assets were acquired on or before that period." };

  // Assets already run for this exact period — skip them rather than error,
  // so clicking "Run" again for a period already done is a safe no-op.
  const alreadyRun = await db
    .select({ assetId: depreciationEntries.assetId })
    .from(depreciationEntries)
    .where(and(inArray(depreciationEntries.assetId, eligible.map((a) => a.id)), eq(depreciationEntries.periodDate, periodDate)));
  const alreadyRunIds = new Set(alreadyRun.map((r) => r.assetId));
  const toRun = eligible.filter((a) => !alreadyRunIds.has(a.id));
  if (toRun.length === 0) return { error: "Depreciation for that period was already run for every eligible asset." };

  const accumulatedSoFar = await db
    .select({ assetId: depreciationEntries.assetId, total: sql<string>`COALESCE(SUM(${depreciationEntries.amountCents}), 0)` })
    .from(depreciationEntries)
    .where(inArray(depreciationEntries.assetId, toRun.map((a) => a.id)))
    .groupBy(depreciationEntries.assetId);
  const accumulatedByAsset = new Map(accumulatedSoFar.map((r) => [r.assetId, Number(r.total)]));

  let postedCount = 0;
  let fullyDepreciatedCount = 0;
  try {
    await db.transaction(async (tx) => {
      for (const asset of toRun) {
        const depreciableBase = asset.acquisitionCostCents - asset.salvageValueCents;
        const alreadyAccumulated = accumulatedByAsset.get(asset.id) ?? 0;
        const remaining = depreciableBase - alreadyAccumulated;
        if (remaining <= 0) continue; // already fully depreciated, nothing to post

        const monthly = monthlyDepreciationCents(asset.acquisitionCostCents, asset.salvageValueCents, asset.usefulLifeMonths);
        const amountCents = Math.min(monthly, remaining);
        if (amountCents <= 0) continue;

        const entryId = await postJournalEntry(tx, {
          companyId,
          entryDate: periodDate,
          memo: `Depreciation — ${asset.name} (${periodDate})`,
          lines: [
            { coaAccountId: asset.depreciationExpenseAccountId, direction: "debit", amountCents },
            { coaAccountId: asset.accumulatedDepreciationAccountId, direction: "credit", amountCents },
          ],
          source: "manual",
          createdByUserId: session.user.id,
          actorName: actorName(session),
        });

        await tx.insert(depreciationEntries).values({
          assetId: asset.id,
          periodDate,
          amountCents,
          journalEntryId: entryId,
          createdByUserId: session.user.id,
        });

        postedCount += 1;
        if (alreadyAccumulated + amountCents >= depreciableBase) {
          await tx.update(fixedAssets).set({ status: "FullyDepreciated" }).where(eq(fixedAssets.id, asset.id));
          fullyDepreciatedCount += 1;
        }
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Depreciation run",
        detail: `Period ${periodDate}: ${postedCount} asset(s) depreciated${fullyDepreciatedCount > 0 ? `, ${fullyDepreciatedCount} now fully depreciated` : ""}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not run depreciation." };
  }

  revalidateAccounting();
  if (postedCount === 0) return { error: "Every eligible asset for that period was already fully depreciated." };
  return { success: `Depreciation posted for ${postedCount} asset(s).` };
}

// ---------- Dispose (manual status flip, no disposal-entry workflow yet) ----------

export async function disposeAssetAction(_prevState: FixedAssetFormState, formData: FormData): Promise<FixedAssetFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: disposing an asset requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const assetId = Number(formData.get("assetId"));
  if (!Number.isInteger(assetId)) return { error: "Invalid request." };

  const [asset] = await db.select().from(fixedAssets).where(and(eq(fixedAssets.id, assetId), eq(fixedAssets.companyId, companyId))).limit(1);
  if (!asset) return { error: "Asset not found." };
  if (asset.status === "Disposed") return { error: "This asset is already marked disposed." };

  await db.transaction(async (tx) => {
    await tx.update(fixedAssets).set({ status: "Disposed" }).where(eq(fixedAssets.id, assetId));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Fixed asset disposed",
      detail: `${asset.name} marked disposed (no disposal entry posted — book value left as-is).`,
    });
  });

  revalidateAccounting();
  return { success: "Asset marked disposed." };
}
