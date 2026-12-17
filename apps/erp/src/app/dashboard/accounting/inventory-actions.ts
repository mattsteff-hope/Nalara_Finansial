"use server";

import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, inventoryItems, inventoryStock, warehouses } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { applyStockMovement } from "@nalara/accounting-core/inventory";
import { getServerI18n } from "@/lib/lang-server";

// applyStockMovement itself now lives in @nalara/accounting-core/inventory
// (Phase 25, the ERP/POS app split) — a POS sale that issues tracked stock
// needs this exact logic too, and a "use server" file belongs to one
// Next.js app's build, so it can no longer be defined here and imported
// across the apps/erp <-> apps/pos boundary. Re-exported below so nothing
// outside this file needs to know it moved.
export { applyStockMovement };

/**
 * Inventory (Phase 12) — core stock tracking with weighted-average
 * costing, multi-warehouse. No manufacturing (BOM/production orders) in
 * this pass. inventory_stock is a materialized running balance kept in
 * sync with inventory_movements inside the same transaction — see the
 * comment on those tables in src/db/schema.ts for why a moving average
 * needs real running state rather than a re-derivable SUM.
 */

export type InventoryFormState = { error?: string; success?: string } | undefined;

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
  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard");
}

// ---------- Warehouses ----------

export async function createWarehouseAction(_prevState: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: t("acctOps.inventory.error.warehouseNameRequired") };

  await db.transaction(async (tx) => {
    await tx.insert(warehouses).values({ companyId, name });
    await logAudit(tx, { companyId, userName: actorName(session), action: "Warehouse added", detail: name });
  });

  revalidateAccounting();
  return { success: t("acctOps.inventory.success.warehouseAdded") };
}

/**
 * Address/phone are the two Phase 26 "outlet" fields on a warehouse
 * (see the schema header comment) — a service business with one
 * warehouse can leave these blank, a restaurant/cafe fills them in once
 * it starts using Table/Floor and the Kiosk.
 */
export async function updateWarehouseDetailsAction(_prevState: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const warehouseId = Number(formData.get("warehouseId"));
  if (!Number.isInteger(warehouseId)) return { error: t("settingsAuth.error.invalidRequest") };
  const address = String(formData.get("address") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;

  const [warehouse] = await db.select().from(warehouses).where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId))).limit(1);
  if (!warehouse) return { error: t("acctOps.inventory.error.outletNotFound") };

  await db.transaction(async (tx) => {
    await tx.update(warehouses).set({ address, phone }).where(eq(warehouses.id, warehouseId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "Outlet details updated", detail: warehouse.name });
  });

  revalidateAccounting();
  return { success: t("acctOps.inventory.success.outletSaved") };
}

/**
 * Generates (or replaces) this outlet's self-order kiosk link. A fresh
 * random token invalidates any link/QR code already printed for the
 * old one — deliberate, this is the same "rotate a leaked secret"
 * pattern as an API key, not something to do casually once a kiosk is
 * in daily use.
 */
export async function regenerateKioskLinkAction(_prevState: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const warehouseId = Number(formData.get("warehouseId"));
  if (!Number.isInteger(warehouseId)) return { error: t("settingsAuth.error.invalidRequest") };

  const [warehouse] = await db.select().from(warehouses).where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId))).limit(1);
  if (!warehouse) return { error: t("acctOps.inventory.error.outletNotFound") };

  const kioskToken = crypto.randomBytes(18).toString("base64url");

  await db.transaction(async (tx) => {
    await tx.update(warehouses).set({ kioskToken }).where(eq(warehouses.id, warehouseId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "Kiosk link regenerated", detail: warehouse.name });
  });

  revalidateAccounting();
  return { success: t("acctOps.inventory.success.kioskRegenerated") };
}

// ---------- Items ----------

export async function createItemAction(_prevState: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const sku = String(formData.get("sku") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const unit = String(formData.get("unit") ?? "pcs").trim() || "pcs";
  const inventoryAccountId = Number(formData.get("inventoryAccountId"));
  const cogsAccountId = Number(formData.get("cogsAccountId"));
  if (!sku) return { error: t("acctOps.inventory.error.skuRequired") };
  if (!name) return { error: t("acctOps.inventory.error.itemNameRequired") };
  if (!Number.isInteger(inventoryAccountId)) return { error: t("acctOps.inventory.error.chooseInventoryAccount") };
  if (!Number.isInteger(cogsAccountId)) return { error: t("acctOps.inventory.error.chooseCogsAccount") };

  try {
    await db.transaction(async (tx) => {
      await tx.insert(inventoryItems).values({ companyId, sku, name, unit, inventoryAccountId, cogsAccountId });
      await logAudit(tx, { companyId, userName: actorName(session), action: "Inventory item added", detail: `${sku} — ${name}` });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return { error: message.includes("uq_inventory_items_company_sku") ? t("acctOps.inventory.error.duplicateSku") : t("acctOps.inventory.error.addItem") };
  }

  revalidateAccounting();
  return { success: t("acctOps.inventory.success.itemAdded") };
}

export async function toggleItemActiveAction(_prevState: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const itemId = Number(formData.get("itemId"));
  if (!Number.isInteger(itemId)) return { error: t("settingsAuth.error.invalidRequest") };

  const [item] = await db.select().from(inventoryItems).where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.companyId, companyId))).limit(1);
  if (!item) return { error: t("acctOps.error.itemNotFound") };
  const nextActive = !item.isActive;

  await db.transaction(async (tx) => {
    await tx.update(inventoryItems).set({ isActive: nextActive }).where(eq(inventoryItems.id, item.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: nextActive ? "Inventory item reactivated" : "Inventory item deactivated",
      detail: `${item.sku} — ${item.name}`,
    });
  });

  revalidateAccounting();
}

// ---------- Manual stock adjustment ----------
// Covers both "receive stock without a bill" (e.g. an initial stock
// take, a cash purchase) and "write off / correct stock" — a signed
// quantity against a chosen offset account, posting a normal balanced
// entry the same way every other module here does.

export async function adjustStockAction(_prevState: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const itemId = Number(formData.get("itemId"));
  const warehouseId = Number(formData.get("warehouseId"));
  const direction = String(formData.get("direction") ?? ""); // 'increase' | 'decrease'
  const offsetAccountId = Number(formData.get("offsetAccountId"));
  const adjustmentDate = String(formData.get("adjustmentDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(itemId)) return { error: t("acctOps.error.chooseItem") };
  if (!Number.isInteger(warehouseId)) return { error: t("acctOps.error.chooseWarehouse") };
  if (direction !== "increase" && direction !== "decrease") return { error: t("acctOps.inventory.error.chooseDirection") };
  if (!Number.isInteger(offsetAccountId)) return { error: t("acctOps.error.chooseOffsetAccount") };
  if (!adjustmentDate) return { error: t("acctOps.error.dateRequired") };

  const quantity = Number(formData.get("quantity"));
  if (!Number.isInteger(quantity) || quantity <= 0) return { error: t("acctOps.inventory.error.invalidQuantity") };

  const [item] = await db.select().from(inventoryItems).where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.companyId, companyId))).limit(1);
  if (!item) return { error: t("acctOps.error.itemNotFound") };
  const [warehouse] = await db.select().from(warehouses).where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId))).limit(1);
  if (!warehouse) return { error: t("acctOps.error.warehouseNotFound") };
  const [offsetAccount] = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.id, offsetAccountId), eq(chartOfAccounts.companyId, companyId))).limit(1);
  if (!offsetAccount) return { error: t("acctOps.error.offsetAccountNotFound") };

  let unitCostCents: number | null = null;
  if (direction === "increase") {
    unitCostCents = parseAmountToCents(String(formData.get("unitCost") ?? ""));
    if (unitCostCents === null || unitCostCents < 0) return { error: t("acctOps.inventory.error.invalidUnitCost") };
  }

  let insufficientStock: { available: number; requested: number } | null = null;
  let noRecordedCost = false;
  try {
    await db.transaction(async (tx) => {
      // Post the entry first with a placeholder so we have a journalEntryId
      // to attach the movement to — for a decrease we don't know the exact
      // cost basis (the moving average) until applyStockMovement looks it
      // up, so compute that first, then post, matching the amount.
      let entryId: number;
      let movementResult: { unitCostCents: number; totalCostCents: number };

      if (direction === "increase") {
        const amountCents = quantity * (unitCostCents as number);
        entryId = await postJournalEntry(tx, {
          companyId,
          entryDate: adjustmentDate,
          memo: memo || `Stock received — ${item.sku}`,
          lines: [
            { coaAccountId: item.inventoryAccountId, direction: "debit", amountCents },
            { coaAccountId: offsetAccountId, direction: "credit", amountCents },
          ],
          source: "manual",
          createdByUserId: session.user.id,
          actorName: actorName(session),
        });
        movementResult = await applyStockMovement(tx, {
          companyId,
          itemId,
          warehouseId,
          quantity,
          unitCostCents: unitCostCents as number,
          movementType: "Receipt",
          referenceType: "adjustment",
          journalEntryId: entryId,
          memo,
          createdByUserId: session.user.id,
        });
      } else {
        // Look up current stock to compute the amount before posting —
        // applyStockMovement will re-verify against the same row inside
        // this same transaction, so there's no race within one request.
        const [stock] = await tx
          .select()
          .from(inventoryStock)
          .where(and(eq(inventoryStock.itemId, itemId), eq(inventoryStock.warehouseId, warehouseId)))
          .limit(1);
        const available = stock?.quantityOnHand ?? 0;
        if (quantity > available) {
          insufficientStock = { available, requested: quantity };
          throw new Error(`Not enough stock on hand (${available} available, ${quantity} requested).`);
        }
        const amountCents = quantity * (stock?.averageCostCents ?? 0);
        if (amountCents <= 0) {
          noRecordedCost = true;
          throw new Error("This item has no recorded cost yet — receive stock before decreasing it.");
        }
        entryId = await postJournalEntry(tx, {
          companyId,
          entryDate: adjustmentDate,
          memo: memo || `Stock adjustment — ${item.sku}`,
          lines: [
            { coaAccountId: offsetAccountId, direction: "debit", amountCents },
            { coaAccountId: item.inventoryAccountId, direction: "credit", amountCents },
          ],
          source: "manual",
          createdByUserId: session.user.id,
          actorName: actorName(session),
        });
        movementResult = await applyStockMovement(tx, {
          companyId,
          itemId,
          warehouseId,
          quantity: -quantity,
          movementType: "Issue",
          referenceType: "adjustment",
          journalEntryId: entryId,
          memo,
          createdByUserId: session.user.id,
        });
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Stock adjustment posted",
        detail: `${item.sku} at ${warehouse.name}: ${direction === "increase" ? "+" : "-"}${quantity} ${item.unit} at ${formatCents(movementResult.unitCostCents)}/unit.`,
      });
    });
  } catch {
    if (insufficientStock) return { error: t("acctOps.inventory.error.insufficientStock", insufficientStock) };
    if (noRecordedCost) return { error: t("acctOps.inventory.error.noCost") };
    return { error: t("acctOps.inventory.error.adjust") };
  }

  revalidateAccounting();
  return { success: t("acctOps.inventory.success.adjusted") };
}
