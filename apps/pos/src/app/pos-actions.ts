"use server";

import { randomBytes } from "node:crypto";
import { and, eq, ilike, inArray, ne, or } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import {
  chartOfAccounts,
  companies,
  customers,
  inventoryItems,
  inventoryStock,
  loyaltyPointMovements,
  posCategories,
  posMenuItems,
  posOrderLines,
  posOrders,
  posSettings,
  posRecipeLines,
  posTables,
  warehouses,
} from "@nalara/db/schema";
import { requireSession, assertOutletAccess, requirePosOperate, requirePosManage, requireKitchenAdvance, requireAccountingApprove, canManagePosSetup } from "@nalara/auth";
import { logAudit, type Tx } from "@nalara/accounting-core";
import { postJournalEntry, voidJournalEntry, DEFAULT_PPN_RATE } from "@nalara/accounting-core";
import { getPosSettings, taxLabel } from "@/lib/pos-settings";
import { invalidateActiveOutlets } from "@/lib/outlets";
import { verifyManagerPin } from "./pin/actions";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import {
  distributeDiscountByRevenueAccount,
  posOrderNumber,
  splitOrderLines,
  canAdvanceKitchenStatus,
  pointsEarnedForSale,
  redemptionValueCents,
  type KitchenStatus,
} from "@/lib/pos";
import { applyStockMovement } from "@nalara/accounting-core/inventory";

/**
 * Point of Sale (Phase 22, Restaurant & Cafe). Phase 26 (Table/Floor
 * Management, Kitchen Display, Self-Order Kiosk, Multi-Outlet) turned
 * the single-shot "build a cart, pay immediately" flow into a running
 * tab: openPosOrderAction starts a tab (with or without a table),
 * addLineToOrderAction/removeLineFromOrderAction build it up,
 * sendOrderToKitchenAction/advanceKitchenLineStatusAction/
 * markLineServedAction move it through the kitchen, and
 * settlePosOrderAction is the old checkout math (discount, PPN,
 * journal entry, tracked-inventory issue) now applied at close time
 * instead of at order-creation time. quickSaleAction keeps the old
 * one-shot terminal flow for counter service with no table, it's
 * openPosOrderAction and settlePosOrderAction fused into one call so
 * a coffee-shop cashier doesn't need two round trips for a walk-up
 * sale. submitKioskOrderAction is the only action here with no
 * session, gated by warehouses.kioskToken instead.
 */

export type PosFormState = { error?: string; success?: string } | undefined;

/** Same "works inside a transaction or standalone" pattern as accounting-core's ledger.ts/ar.ts, recomputeOpenOrderTotal is called both ways (see quickSaleAction). */
type ReadableDb = Tx | typeof db;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

function revalidatePos() {
  // Pre-Phase-25-split leftover: this app has no /dashboard/* routes at
  // all (that's apps/erp), so those paths were dead no-ops. The whole
  // POS hub lives at "/".
  revalidatePath("/");
}

async function findAccountByCode(companyId: number, code: string): Promise<typeof chartOfAccounts.$inferSelect | null> {
  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, code)))
    .limit(1);
  return account ?? null;
}

/**
 * A table's live status is a convenience flag (see the schema header
 * comment on pos_tables), this recomputes it from what's actually true:
 * Occupied if the table still has an Open order, Available otherwise.
 * Call after any settle/cancel/move/split that could have emptied a
 * table.
 */
async function recomputeTableStatus(tx: ReadableDb, tableId: number) {
  const stillOpen = await tx.select({ id: posOrders.id }).from(posOrders).where(and(eq(posOrders.tableId, tableId), eq(posOrders.status, "Open"))).limit(1);
  await tx.update(posTables).set({ status: stillOpen.length > 0 ? "Occupied" : "Available" }).where(eq(posTables.id, tableId));
}

/** Recomputes and stores an order's running subtotal/total from its current lines, used at every add/remove while it's still Open (pre-discount, pre-PPN, see the schema header comment on pos_orders). */
async function recomputeOpenOrderTotal(tx: ReadableDb, orderId: number) {
  const lines = await tx.select({ amountCents: posOrderLines.amountCents }).from(posOrderLines).where(eq(posOrderLines.orderId, orderId));
  const subtotalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);
  await tx.update(posOrders).set({ subtotalCents, totalCents: subtotalCents }).where(eq(posOrders.id, orderId));
}

// ---------- Categories ----------

export async function createPosCategoryAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Category name is required." };
  // Kitchen Display station (Phase 31) -- free text, defaults to
  // "Kitchen" when left blank, see the schema header comment on
  // pos_categories.station.
  const station = String(formData.get("station") ?? "").trim() || "Kitchen";
  const course = String(formData.get("course") ?? "").trim() || "Main";

  await db.transaction(async (tx) => {
    await tx.insert(posCategories).values({ companyId, name, station, course });
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS category added", detail: `${name} (${station})` });
  });

  revalidatePos();
  return { success: "Category added." };
}

export async function toggleCategoryActiveAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const categoryId = Number(formData.get("categoryId"));
  if (!Number.isInteger(categoryId)) return { error: "Invalid request." };

  const [category] = await db.select().from(posCategories).where(and(eq(posCategories.id, categoryId), eq(posCategories.companyId, companyId))).limit(1);
  if (!category) return { error: "Category not found." };
  const nextActive = !category.isActive;

  await db.transaction(async (tx) => {
    await tx.update(posCategories).set({ isActive: nextActive }).where(eq(posCategories.id, category.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: nextActive ? "POS category reactivated" : "POS category deactivated",
      detail: category.name,
    });
  });

  revalidatePos();
}

// ---------- Menu items ----------

export async function createPosMenuItemAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const name = String(formData.get("name") ?? "").trim();
  const priceCents = parseAmountToCents(String(formData.get("price") ?? ""));
  const revenueAccountId = Number(formData.get("revenueAccountId"));
  const rawCategoryId = String(formData.get("categoryId") ?? "").trim();
  const categoryId = rawCategoryId ? Number(rawCategoryId) : null;
  const isTaxable = formData.get("isTaxable") === "on";
  const rawItemId = String(formData.get("itemId") ?? "").trim();
  const rawWarehouseId = String(formData.get("warehouseId") ?? "").trim();

  if (!name) return { error: "Item name is required." };
  if (priceCents === null || priceCents <= 0) return { error: "Enter a valid, positive price." };
  if (!Number.isInteger(revenueAccountId)) return { error: "Choose a revenue account." };
  if (categoryId !== null && !Number.isInteger(categoryId)) return { error: "Invalid category." };

  let itemId: number | null = null;
  let warehouseId: number | null = null;
  if (rawItemId) {
    itemId = Number(rawItemId);
    if (!Number.isInteger(itemId)) return { error: "Invalid inventory item." };
    if (!rawWarehouseId) return { error: "Choose a warehouse to deduct stock from for this tracked item." };
    warehouseId = Number(rawWarehouseId);
    if (!Number.isInteger(warehouseId)) return { error: "Invalid warehouse." };
  }

  try {
    await db.transaction(async (tx) => {
      await tx.insert(posMenuItems).values({
        companyId,
        categoryId,
        name,
        priceCents,
        revenueAccountId,
        isTaxable,
        itemId,
        warehouseId,
      });
      await logAudit(tx, { companyId, userName: actorName(session), action: "POS menu item added", detail: `${name}, ${formatCents(priceCents)}` });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not add this menu item." };
  }

  revalidatePos();
  return { success: "Menu item added." };
}

export async function toggleMenuItemActiveAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const menuItemId = Number(formData.get("menuItemId"));
  if (!Number.isInteger(menuItemId)) return { error: "Invalid request." };

  const [item] = await db.select().from(posMenuItems).where(and(eq(posMenuItems.id, menuItemId), eq(posMenuItems.companyId, companyId))).limit(1);
  if (!item) return { error: "Menu item not found." };
  const nextActive = !item.isActive;

  await db.transaction(async (tx) => {
    await tx.update(posMenuItems).set({ isActive: nextActive }).where(eq(posMenuItems.id, item.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: nextActive ? "POS menu item reactivated" : "POS menu item deactivated",
      detail: item.name,
    });
  });

  revalidatePos();
}

// ---------- Inventory & Purchasing (Phase 30) ----------
// POS-side mirror of apps/erp's createItemAction/adjustStockAction
// (inventory-actions.ts) — a POS-only client couldn't add an
// inventory item at all before this (createPosMenuItemAction only let
// you LINK a menu item to an inventory item that already existed),
// and had no way to record a purchase either. Gated by
// requirePosManage() same as the rest of the Menu tab. Deliberately
// increase-only ("Purchasing", per the request) — decrease/write-off
// stays an ERP-only capability (adjustStockAction there), since a
// stock correction is a different, more sensitive operation than
// recording a purchase and doesn't need a POS-side shortcut.

export async function createPosInventoryItemAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const sku = String(formData.get("sku") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const unit = String(formData.get("unit") ?? "pcs").trim() || "pcs";
  const category = String(formData.get("category") ?? "Food").trim() || "Food";
  const parLevel = Number(formData.get("parLevel") ?? 0);
  const reorderQuantity = Number(formData.get("reorderQuantity") ?? 0);
  const inventoryAccountId = Number(formData.get("inventoryAccountId"));
  const cogsAccountId = Number(formData.get("cogsAccountId"));
  if (!sku) return { error: "SKU is required." };
  if (!name) return { error: "Item name is required." };
  if (!Number.isInteger(inventoryAccountId)) return { error: "Choose an Inventory (Asset) account." };
  if (!Number.isInteger(cogsAccountId)) return { error: "Choose a Cost of Goods Sold account." };

  try {
    await db.transaction(async (tx) => {
      await tx.insert(inventoryItems).values({
        companyId,
        sku,
        name,
        unit,
        category,
        parLevel: Number.isInteger(parLevel) && parLevel > 0 ? parLevel : 0,
        reorderQuantity: Number.isInteger(reorderQuantity) && reorderQuantity > 0 ? reorderQuantity : 0,
        inventoryAccountId,
        cogsAccountId,
      });
      await logAudit(tx, { companyId, userName: actorName(session), action: "Inventory item added", detail: `${sku} — ${name}` });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add this item.";
    return { error: message.includes("uq_inventory_items_company_sku") ? "That SKU is already in use." : message };
  }

  revalidatePath("/");
  revalidatePath("/inventory");
  return { success: "Item added." };
}

export async function toggleInventoryItemActiveAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const itemId = Number(formData.get("itemId"));
  if (!Number.isInteger(itemId)) return { error: "Invalid request." };

  const [item] = await db.select().from(inventoryItems).where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.companyId, companyId))).limit(1);
  if (!item) return { error: "Item not found." };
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

  revalidatePath("/");
}

/** Increase-only mirror of ERP's adjustStockAction — books Dr Inventory / Cr whatever was paid from, then applyStockMovement raises quantityOnHand and rolls the weighted-average cost, same as ERP's "increase" branch. */
export async function purchasePosInventoryStockAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const itemId = Number(formData.get("itemId"));
  const warehouseId = Number(formData.get("warehouseId"));
  const offsetAccountId = Number(formData.get("offsetAccountId"));
  const purchaseDate = String(formData.get("purchaseDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(itemId)) return { error: "Choose an item." };
  if (!Number.isInteger(warehouseId)) return { error: "Choose an outlet." };
  if (!Number.isInteger(offsetAccountId)) return { error: "Choose an account to pay from." };
  if (!purchaseDate) return { error: "Date is required." };

  const quantity = Number(formData.get("quantity"));
  if (!Number.isInteger(quantity) || quantity <= 0) return { error: "Enter a valid positive quantity." };
  const unitCostCents = parseAmountToCents(String(formData.get("unitCost") ?? ""));
  if (unitCostCents === null || unitCostCents < 0) return { error: "Enter a valid unit cost." };

  const [item] = await db.select().from(inventoryItems).where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.companyId, companyId))).limit(1);
  if (!item) return { error: "Item not found." };
  const [outlet] = await db.select().from(warehouses).where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId))).limit(1);
  if (!outlet) return { error: "Outlet not found." };
  const [offsetAccount] = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.id, offsetAccountId), eq(chartOfAccounts.companyId, companyId))).limit(1);
  if (!offsetAccount) return { error: "Account not found." };

  try {
    await db.transaction(async (tx) => {
      const amountCents = quantity * unitCostCents;
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: purchaseDate,
        memo: memo || `Stock purchase — ${item.sku}`,
        lines: [
          { coaAccountId: item.inventoryAccountId, direction: "debit", amountCents },
          { coaAccountId: offsetAccountId, direction: "credit", amountCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });
      const movementResult = await applyStockMovement(tx, {
        companyId,
        itemId,
        warehouseId,
        quantity,
        unitCostCents,
        movementType: "Receipt",
        referenceType: "adjustment",
        journalEntryId: entryId,
        memo,
        createdByUserId: session.user.id,
      });
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "POS stock purchase posted",
        detail: `${item.sku} at ${outlet.name}: +${quantity} ${item.unit} at ${formatCents(movementResult.unitCostCents)}/unit.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not post this purchase." };
  }

  revalidatePath("/");
  return { success: "Purchase posted." };
}

// ---------- Tables (Phase 26) ----------

export async function createPosTableAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const warehouseId = Number(formData.get("warehouseId"));
  const name = String(formData.get("name") ?? "").trim();
  const section = String(formData.get("section") ?? "").trim() || null;
  const rawSeats = String(formData.get("seats") ?? "").trim();
  const seats = rawSeats ? Number(rawSeats) : null;
  // Visual-only (Phase 30) — which shape floor-grid.tsx renders this
  // table as, see the schema header comment on pos_tables.shape.
  const shapeInput = String(formData.get("shape") ?? "square").trim();
  const shape = (["square", "round", "rectangle"] as const).includes(shapeInput as "square" | "round" | "rectangle") ? (shapeInput as "square" | "round" | "rectangle") : "square";

  if (!Number.isInteger(warehouseId)) return { error: "Choose an outlet." };
  if (!name) return { error: "Table name is required." };
  if (seats !== null && (!Number.isInteger(seats) || seats <= 0)) return { error: "Enter a valid seat count." };

  const [outlet] = await db.select({ id: warehouses.id }).from(warehouses).where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId))).limit(1);
  if (!outlet) return { error: "Outlet not found." };

  await db.transaction(async (tx) => {
    await tx.insert(posTables).values({ companyId, warehouseId, name, section, seats, shape });
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS table added", detail: name });
  });

  revalidatePath("/");
  return { success: "Table added." };
}

export async function toggleTableActiveAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const tableId = Number(formData.get("tableId"));
  if (!Number.isInteger(tableId)) return { error: "Invalid request." };

  const [table] = await db.select().from(posTables).where(and(eq(posTables.id, tableId), eq(posTables.companyId, companyId))).limit(1);
  if (!table) return { error: "Table not found." };
  if (table.status === "Occupied") return { error: "This table has an open order, settle or cancel it first." };
  const nextActive = !table.isActive;

  await db.transaction(async (tx) => {
    await tx.update(posTables).set({ isActive: nextActive }).where(eq(posTables.id, tableId));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: nextActive ? "POS table reactivated" : "POS table deactivated",
      detail: table.name,
    });
  });

  revalidatePath("/");
}

// ---------- Store setup (outlets) ----------

/** POS-side outlet creation (Phase 29) — mirrors apps/erp's createWarehouseAction field-for-field, gated by requirePosManage() instead of requireAccountingWrite() so a POS-only client never has to touch the ERP app just to add their first outlet. */
export async function createOutletAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Outlet name is required." };

  await db.transaction(async (tx) => {
    await tx.insert(warehouses).values({ companyId, name });
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS outlet added", detail: name });
  });

  await invalidateActiveOutlets(companyId);
  revalidatePath("/");
  return { success: "Outlet added." };
}

export async function updateOutletDetailsAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const warehouseId = Number(formData.get("warehouseId"));
  if (!Number.isInteger(warehouseId)) return { error: "Invalid request." };
  const address = String(formData.get("address") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;

  const [outlet] = await db
    .select({ id: warehouses.id })
    .from(warehouses)
    .where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId)))
    .limit(1);
  if (!outlet) return { error: "Outlet not found." };

  await db.transaction(async (tx) => {
    await tx.update(warehouses).set({ address, phone }).where(eq(warehouses.id, warehouseId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS outlet details updated", detail: `Outlet #${warehouseId}` });
  });

  await invalidateActiveOutlets(companyId);
  revalidatePath("/");
  return { success: "Outlet details saved." };
}

export async function regenerateOutletKioskLinkAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const warehouseId = Number(formData.get("warehouseId"));
  if (!Number.isInteger(warehouseId)) return { error: "Invalid request." };

  const [outlet] = await db
    .select({ id: warehouses.id })
    .from(warehouses)
    .where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId)))
    .limit(1);
  if (!outlet) return { error: "Outlet not found." };

  const kioskToken = randomBytes(18).toString("base64url");

  await db.transaction(async (tx) => {
    await tx.update(warehouses).set({ kioskToken }).where(eq(warehouses.id, warehouseId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS outlet kiosk link regenerated", detail: `Outlet #${warehouseId}` });
  });

  await invalidateActiveOutlets(companyId);
  revalidatePath("/");
  return { success: "Kiosk link regenerated." };
}

// ---------- Running tabs (Phase 26) ----------

/** Opens a table's tab, or a tableless one for takeaway, then goes straight to its ticket screen. */
export async function openPosOrderAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const warehouseId = Number(formData.get("warehouseId"));
  const rawTableId = String(formData.get("tableId") ?? "").trim();
  const orderLabel = String(formData.get("orderLabel") ?? "").trim() || null;
  if (!Number.isInteger(warehouseId)) return { error: "Choose an outlet." };

  try {
    assertOutletAccess(session, warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  let tableId: number | null = null;
  if (rawTableId) {
    tableId = Number(rawTableId);
    if (!Number.isInteger(tableId)) return { error: "Invalid table." };
    const [table] = await db.select().from(posTables).where(and(eq(posTables.id, tableId), eq(posTables.companyId, companyId), eq(posTables.warehouseId, warehouseId))).limit(1);
    if (!table) return { error: "Table not found at this outlet." };
    const [existingOpen] = await db.select({ id: posOrders.id }).from(posOrders).where(and(eq(posOrders.tableId, tableId), eq(posOrders.status, "Open"))).limit(1);
    if (existingOpen) {
      // Someone already opened this table (a refresh race, or a stale
      // tile), go straight to the order that's already running rather
      // than erroring or creating a second one.
      redirect(`/floor/${existingOpen.id}`);
    }
  }

  const orderId = await db.transaction(async (tx) => {
    const [order] = await tx
      .insert(posOrders)
      .values({ companyId, warehouseId, tableId, orderLabel, orderNumber: "PENDING", source: "Terminal", createdByUserId: session.user.id })
      .returning({ id: posOrders.id });
    await tx.update(posOrders).set({ orderNumber: posOrderNumber(order.id) }).where(eq(posOrders.id, order.id));
    if (tableId) await tx.update(posTables).set({ status: "Occupied" }).where(eq(posTables.id, tableId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS tab opened", detail: orderLabel ?? `Order #${order.id}` });
    return order.id;
  });

  revalidatePath("/");
  redirect(`/floor/${orderId}`);
}

async function loadOperableOrder(companyId: number, orderId: number) {
  const [order] = await db.select().from(posOrders).where(and(eq(posOrders.id, orderId), eq(posOrders.companyId, companyId))).limit(1);
  return order ?? null;
}

/** Adds one menu item (or increments its quantity) to a still-open tab. */
export async function addLineToOrderAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const orderId = Number(formData.get("orderId"));
  const menuItemId = Number(formData.get("menuItemId"));
  const quantity = Number(formData.get("quantity") ?? "1");
  if (!Number.isInteger(orderId) || !Number.isInteger(menuItemId) || !Number.isInteger(quantity) || quantity <= 0) {
    return { error: "Invalid request." };
  }

  const order = await loadOperableOrder(companyId, orderId);
  if (!order) return { error: "Order not found." };
  if (order.status !== "Open") return { error: "This tab is already closed." };
  try {
    assertOutletAccess(session, order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const [item] = await db.select().from(posMenuItems).where(and(eq(posMenuItems.id, menuItemId), eq(posMenuItems.companyId, companyId), eq(posMenuItems.isActive, true), eq(posMenuItems.isImported, false))).limit(1);
  if (!item) return { error: "Menu item not found." };
  const [itemCategory] = item.categoryId
    ? await db.select({ course: posCategories.course }).from(posCategories).where(eq(posCategories.id, item.categoryId)).limit(1)
    : [];

  await db.transaction(async (tx) => {
    await tx.insert(posOrderLines).values({
      orderId,
      menuItemId: item.id,
      description: item.name,
      quantity,
      unitPriceCents: item.priceCents,
      amountCents: item.priceCents * quantity,
      revenueAccountId: item.revenueAccountId,
      itemId: item.itemId,
      warehouseId: item.warehouseId,
      kitchenStatus: "New",
      course: itemCategory?.course ?? "Main",
    });
    await recomputeOpenOrderTotal(tx, orderId);
  });

  revalidatePath(`/floor/${orderId}`);
}

/** Removes a line that hasn't been sent to the kitchen yet, once it's Sent this can't undo the ticket, see the schema header comment on pos_order_lines. */
export async function removeLineFromOrderAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const lineId = Number(formData.get("lineId"));
  if (!Number.isInteger(lineId)) return { error: "Invalid request." };

  const [line] = await db
    .select({ line: posOrderLines, order: posOrders })
    .from(posOrderLines)
    .innerJoin(posOrders, eq(posOrderLines.orderId, posOrders.id))
    .where(and(eq(posOrderLines.id, lineId), eq(posOrders.companyId, companyId)))
    .limit(1);
  if (!line) return { error: "Line not found." };
  if (line.line.kitchenStatus !== "New") return { error: "This item was already sent to the kitchen and can't be removed here." };
  try {
    assertOutletAccess(session, line.order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  await db.transaction(async (tx) => {
    await tx.delete(posOrderLines).where(eq(posOrderLines.id, lineId));
    await recomputeOpenOrderTotal(tx, line.order.id);
  });

  revalidatePath(`/floor/${line.order.id}`);
}

/** Fires every not-yet-sent line on this tab to the Kitchen Display at once. */
export async function sendOrderToKitchenAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const orderId = Number(formData.get("orderId"));
  if (!Number.isInteger(orderId)) return { error: "Invalid request." };

  const order = await loadOperableOrder(companyId, orderId);
  if (!order) return { error: "Order not found." };
  try {
    assertOutletAccess(session, order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const pendingLines = await db.select({ id: posOrderLines.id }).from(posOrderLines).where(and(eq(posOrderLines.orderId, orderId), eq(posOrderLines.kitchenStatus, "New")));
  if (pendingLines.length === 0) return { error: "Nothing new to send." };

  // Pax required: a dine-in tab must have its guest count before the kitchen
  // starts preparing food (reports use it for covers / average per cover).
  const sendSettings = await getPosSettings(companyId, order.warehouseId);
  if (sendSettings.paxRequired && order.tableId !== null && (!order.covers || order.covers < 1)) {
    return { error: "Enter the number of guests (pax) before sending to the kitchen." };
  }

  await db.transaction(async (tx) => {
    await tx.update(posOrderLines).set({ kitchenStatus: "Sent", sentAt: new Date() }).where(inArray(posOrderLines.id, pendingLines.map((l) => l.id)));
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS order sent to kitchen", detail: `${order.orderNumber}, ${pendingLines.length} item(s).` });
  });

  revalidatePath(`/floor/${orderId}`);
  revalidatePath("/kitchen");
  return { success: "Sent to kitchen." };
}

/** Kitchen-owned step: Sent to Preparing, Preparing to Ready. Never Served, that's the floor's call. */
export async function advanceKitchenLineStatusAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requireKitchenAdvance();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const lineId = Number(formData.get("lineId"));
  const toStatus = String(formData.get("toStatus") ?? "") as KitchenStatus;
  if (!Number.isInteger(lineId)) return { error: "Invalid request." };
  if (toStatus !== "Preparing" && toStatus !== "Ready") return { error: "Kitchen can only move a ticket to Preparing or Ready." };

  const [row] = await db
    .select({ line: posOrderLines, order: posOrders })
    .from(posOrderLines)
    .innerJoin(posOrders, eq(posOrderLines.orderId, posOrders.id))
    .where(and(eq(posOrderLines.id, lineId), eq(posOrders.companyId, companyId)))
    .limit(1);
  if (!row) return { error: "Ticket not found." };
  try {
    assertOutletAccess(session, row.order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }
  if (!canAdvanceKitchenStatus(row.line.kitchenStatus as KitchenStatus, toStatus)) {
    return { error: `Can't move a ${row.line.kitchenStatus} ticket straight to ${toStatus}.` };
  }

  await db.update(posOrderLines).set({ kitchenStatus: toStatus }).where(eq(posOrderLines.id, lineId));
  revalidatePath("/kitchen");
  revalidatePath(`/floor/${row.order.id}`);
}

/** Kitchen-owned bulk step: every Sent/Preparing line on a ticket becomes Ready at once. */
export async function markTicketReadyAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requireKitchenAdvance();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };
  const orderId = Number(formData.get("orderId"));
  if (!Number.isInteger(orderId)) return { error: "Invalid request." };

  const [order] = await db.select().from(posOrders).where(and(eq(posOrders.id, orderId), eq(posOrders.companyId, companyId))).limit(1);
  if (!order) return { error: "Order not found." };
  try {
    assertOutletAccess(session, order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(posOrderLines)
      .set({ kitchenStatus: "Ready" })
      .where(and(eq(posOrderLines.orderId, orderId), inArray(posOrderLines.kitchenStatus, ["Sent", "Preparing"])));
    await logAudit(tx, { companyId, userName: actorName(session), action: "Kitchen ticket marked ready", detail: order.orderNumber });
  });
  revalidatePath("/kitchen");
  revalidatePath(`/floor/${orderId}`);
  return { success: "Ticket ready." };
}

/** Floor-owned step: Ready to Served, once it's actually reached the table. */
export async function markLineServedAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const lineId = Number(formData.get("lineId"));
  if (!Number.isInteger(lineId)) return { error: "Invalid request." };

  const [row] = await db
    .select({ line: posOrderLines, order: posOrders })
    .from(posOrderLines)
    .innerJoin(posOrders, eq(posOrderLines.orderId, posOrders.id))
    .where(and(eq(posOrderLines.id, lineId), eq(posOrders.companyId, companyId)))
    .limit(1);
  if (!row) return { error: "Line not found." };
  try {
    assertOutletAccess(session, row.order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }
  if (!canAdvanceKitchenStatus(row.line.kitchenStatus as KitchenStatus, "Served")) {
    return { error: `Can't mark a ${row.line.kitchenStatus} item served, it needs to be Ready first.` };
  }

  await db.update(posOrderLines).set({ kitchenStatus: "Served" }).where(eq(posOrderLines.id, lineId));
  revalidatePath(`/floor/${row.order.id}`);
}

/** Moves an open tab to a different available table at the same outlet. */
export async function moveTableAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const orderId = Number(formData.get("orderId"));
  const newTableId = Number(formData.get("newTableId"));
  if (!Number.isInteger(orderId) || !Number.isInteger(newTableId)) return { error: "Invalid request." };

  const order = await loadOperableOrder(companyId, orderId);
  if (!order) return { error: "Order not found." };
  if (order.status !== "Open") return { error: "This tab is already closed." };
  try {
    assertOutletAccess(session, order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const [newTable] = await db.select().from(posTables).where(and(eq(posTables.id, newTableId), eq(posTables.companyId, companyId), eq(posTables.warehouseId, order.warehouseId))).limit(1);
  if (!newTable) return { error: "Table not found at this outlet." };
  const [clash] = await db.select({ id: posOrders.id }).from(posOrders).where(and(eq(posOrders.tableId, newTableId), eq(posOrders.status, "Open"))).limit(1);
  if (clash) return { error: "That table already has an open order." };

  const oldTableId = order.tableId;
  await db.transaction(async (tx) => {
    await tx.update(posOrders).set({ tableId: newTableId }).where(eq(posOrders.id, orderId));
    await tx.update(posTables).set({ status: "Occupied" }).where(eq(posTables.id, newTableId));
    if (oldTableId) await recomputeTableStatus(tx, oldTableId);
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS order moved", detail: `${order.orderNumber} -> ${newTable.name}.` });
  });

  revalidatePath(`/floor/${orderId}`);
  revalidatePath("/");
}

/** Splits selected lines off an open tab into a brand-new tab at the same table. */
export async function splitOrderAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const orderId = Number(formData.get("orderId"));
  if (!Number.isInteger(orderId)) return { error: "Invalid request." };
  let lineIdsToMove: number[];
  try {
    const raw = JSON.parse(String(formData.get("lineIdsJson") ?? "[]"));
    if (!Array.isArray(raw)) throw new Error();
    lineIdsToMove = raw.map((v) => {
      const n = Number(v);
      if (!Number.isInteger(n)) throw new Error();
      return n;
    });
  } catch {
    return { error: "Invalid selection." };
  }

  const order = await loadOperableOrder(companyId, orderId);
  if (!order) return { error: "Order not found." };
  if (order.status !== "Open") return { error: "This tab is already closed." };
  try {
    assertOutletAccess(session, order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const lines = await db.select().from(posOrderLines).where(eq(posOrderLines.orderId, orderId));
  let split: ReturnType<typeof splitOrderLines<typeof lines[number]>>;
  try {
    split = splitOrderLines(lines, lineIdsToMove);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not split this bill." };
  }

  await db.transaction(async (tx) => {
    const [newOrder] = await tx
      .insert(posOrders)
      .values({
        companyId,
        warehouseId: order.warehouseId,
        tableId: order.tableId,
        orderLabel: order.orderLabel ? `${order.orderLabel} (split)` : "Split bill",
        orderNumber: "PENDING",
        source: order.source,
        createdByUserId: session.user.id,
      })
      .returning({ id: posOrders.id });
    await tx.update(posOrders).set({ orderNumber: posOrderNumber(newOrder.id) }).where(eq(posOrders.id, newOrder.id));

    await tx.update(posOrderLines).set({ orderId: newOrder.id }).where(inArray(posOrderLines.id, split.moved.map((l) => l.id)));

    await recomputeOpenOrderTotal(tx, orderId);
    await recomputeOpenOrderTotal(tx, newOrder.id);
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS bill split", detail: `${order.orderNumber} -> new ${posOrderNumber(newOrder.id)}, ${split.moved.length} item(s).` });
  });

  revalidatePath(`/floor/${orderId}`);
  return { success: "Bill split." };
}

/**
 * Merges one open tab's lines into another still-open tab at the same
 * outlet (Phase 31) -- the party consolidated onto one table, or a bar
 * tab needs folding into a table's bill, matching Quinos's "merge
 * tables" flow. The source order closes as 'Merged' (see the schema
 * header comment on pos_orders.mergedIntoOrderId) and its table, if
 * any, goes back to Available via recomputeTableStatus; the target
 * keeps its own table and just gains the moved lines.
 */
export async function mergeTableAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const orderId = Number(formData.get("orderId"));
  const targetOrderId = Number(formData.get("targetOrderId"));
  if (!Number.isInteger(orderId) || !Number.isInteger(targetOrderId)) return { error: "Invalid request." };
  if (orderId === targetOrderId) return { error: "Choose a different tab to merge into." };

  const order = await loadOperableOrder(companyId, orderId);
  if (!order) return { error: "Order not found." };
  if (order.status !== "Open") return { error: "This tab is already closed." };
  try {
    assertOutletAccess(session, order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const target = await loadOperableOrder(companyId, targetOrderId);
  if (!target) return { error: "Target tab not found." };
  if (target.status !== "Open") return { error: "That tab is already closed." };
  if (target.warehouseId !== order.warehouseId) return { error: "Tabs must be at the same outlet to merge." };

  const oldTableId = order.tableId;
  await db.transaction(async (tx) => {
    await tx.update(posOrderLines).set({ orderId: targetOrderId }).where(eq(posOrderLines.orderId, orderId));
    await recomputeOpenOrderTotal(tx, targetOrderId);
    await tx.update(posOrders).set({ status: "Merged", closedAt: new Date(), mergedIntoOrderId: targetOrderId, subtotalCents: 0, totalCents: 0 }).where(eq(posOrders.id, orderId));
    if (oldTableId) await recomputeTableStatus(tx, oldTableId);
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS tables merged", detail: `${order.orderNumber} -> ${target.orderNumber}` });
  });

  revalidatePath("/");
  redirect(`/floor/${targetOrderId}`);
}

/** Cancels a tab that's still entirely New, nothing sent to the kitchen yet. */
export async function cancelOpenOrderAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const orderId = Number(formData.get("orderId"));
  if (!Number.isInteger(orderId)) return { error: "Invalid request." };

  const order = await loadOperableOrder(companyId, orderId);
  if (!order) return { error: "Order not found." };
  if (order.status !== "Open") return { error: "This tab is already closed." };
  try {
    assertOutletAccess(session, order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const [sentLine] = await db.select({ id: posOrderLines.id }).from(posOrderLines).where(and(eq(posOrderLines.orderId, orderId), ne(posOrderLines.kitchenStatus, "New"))).limit(1);
  if (sentLine) return { error: "This order already has items sent to the kitchen, it can't just be cancelled, settle it instead." };

  await db.transaction(async (tx) => {
    await tx.update(posOrders).set({ status: "Cancelled", closedAt: new Date() }).where(eq(posOrders.id, orderId));
    if (order.tableId) await recomputeTableStatus(tx, order.tableId);
    await logAudit(tx, { companyId, userName: actorName(session), action: "POS tab cancelled", detail: order.orderNumber });
  });

  revalidatePath("/");
}

// ---------- Loyalty program customer lookup (Phase 27) ----------

export type LoyaltyCustomerLookup = { id: number; name: string; phone: string | null; loyaltyPointsBalance: number };

/**
 * Looks up ERP customer records by phone or name for the loyalty
 * lookup at checkout — reuses the same customers table invoicing/AR
 * already uses, there is no separate POS-only customer directory. A
 * plain data-fetching action (not the FormData/useActionState shape
 * the rest of this file uses) since the terminal calls it as the user
 * types, not as a form submit.
 */
export async function searchLoyaltyCustomersAction(query: string): Promise<LoyaltyCustomerLookup[]> {
  const session = await requirePosOperate();
  const companyId = session.user.companyId;
  if (!companyId) return [];

  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  return db
    .select({ id: customers.id, name: customers.name, phone: customers.phone, loyaltyPointsBalance: customers.loyaltyPointsBalance })
    .from(customers)
    .where(
      and(
        eq(customers.companyId, companyId),
        eq(customers.isActive, true),
        or(ilike(customers.name, `%${trimmed}%`), ilike(customers.phone, `%${trimmed}%`)),
      ),
    )
    .orderBy(customers.name)
    .limit(8);
}

// ---------- Settling a tab (the Phase 22 checkout math, now applied at close) ----------

async function settleOrderCore(params: {
  session: Awaited<ReturnType<typeof requireSession>>;
  companyId: number;
  order: typeof posOrders.$inferSelect;
  discountCents: number;
  includePpn: boolean;
  paymentMethod: string;
  depositAccountId: number;
  // Loyalty program (Phase 27). Both optional: the overwhelming
  // majority of sales, at least until a company turns this on, pass
  // neither. Redemption always requires a customer, earning does too
  // (there's no one to credit points to otherwise), so customerId
  // gates both rather than each having its own on/off switch.
  customerId?: number | null;
  redeemPoints?: number;
}): Promise<PosFormState> {
  const { session, companyId, order, discountCents, includePpn, paymentMethod, depositAccountId, customerId = null, redeemPoints = 0 } = params;

  if (!["Cash", "Card", "QRIS", "Other"].includes(paymentMethod)) return { error: "Choose a payment method." };
  if (discountCents < 0) return { error: "Enter a valid discount amount." };
  if (redeemPoints < 0) return { error: "Enter a valid number of points to redeem." };

  const depositAccount = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.id, depositAccountId), eq(chartOfAccounts.companyId, companyId))).limit(1);
  if (depositAccount.length === 0) return { error: "Deposit account not found." };
  if (depositAccount[0].accountType !== "Asset") return { error: "Choose an Asset (Cash/Bank) account for the payment to land in." };

  const lines = await db.select().from(posOrderLines).where(eq(posOrderLines.orderId, order.id));
  if (lines.length === 0) return { error: "This order has no items to charge." };

  const subtotalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);
  if (discountCents > subtotalCents) return { error: "Discount can't exceed the order subtotal." };

  // ---------- Loyalty program (Phase 27) ----------
  // The customer is looked up by id, picked from
  // searchLoyaltyCustomersAction's results at checkout, never
  // re-resolved by phone/name here, so a sale never silently attaches
  // to the wrong "John". Reuses the ERP customers table (invoicing/AR
  // already uses it), there is no separate POS-only customer directory.
  let customer: typeof customers.$inferSelect | null = null;
  if (customerId !== null) {
    const [row] = await db.select().from(customers).where(and(eq(customers.id, customerId), eq(customers.companyId, companyId))).limit(1);
    if (!row) return { error: "Customer not found." };
    customer = row;
  }

  const [companyLoyalty] = await db
    .select({ loyaltyEnabled: companies.loyaltyEnabled, loyaltyEarnRateCents: companies.loyaltyEarnRateCents, loyaltyRedeemValueCents: companies.loyaltyRedeemValueCents })
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);

  // Redeemed points become extra discountCents fed into the same
  // distributeDiscountByRevenueAccount split as the manual discount
  // above, rather than a separate ledger treatment, that's the whole
  // point of "points as a flat discount".
  let redemptionCents = 0;
  if (redeemPoints > 0) {
    if (!customer) return { error: "Select a customer to redeem points." };
    if (!companyLoyalty?.loyaltyEnabled) return { error: "The loyalty program isn't enabled for this company." };
    if (redeemPoints > customer.loyaltyPointsBalance) return { error: `This customer only has ${customer.loyaltyPointsBalance} points.` };
    redemptionCents = redemptionValueCents(redeemPoints, companyLoyalty.loyaltyRedeemValueCents);
    const remainingAfterManualDiscount = subtotalCents - discountCents;
    if (redemptionCents > remainingAfterManualDiscount) {
      return { error: "Can't redeem more points than the remaining order total." };
    }
  }
  const totalDiscountCents = discountCents + redemptionCents;

  const menuItemIds = [...new Set(lines.map((l) => l.menuItemId))];
  const menuItemRows = await db.select().from(posMenuItems).where(inArray(posMenuItems.id, menuItemIds));
  const taxableByMenuItemId = new Map(menuItemRows.map((m) => [m.id, m.isTaxable]));

  let creditsByRevenueAccount: Map<number, number>;
  try {
    creditsByRevenueAccount = distributeDiscountByRevenueAccount(
      lines.map((l) => ({ revenueAccountId: l.revenueAccountId, amountCents: l.amountCents })),
      totalDiscountCents,
    );
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not apply this discount." };
  }
  const discountedSubtotalCents = subtotalCents - totalDiscountCents;

  // Earn on what the customer actually paid for the goods, post-discount
  // (manual and redeemed both) but pre-PPN, never on tax collected on
  // the state's behalf.
  const pointsEarned = customer && companyLoyalty?.loyaltyEnabled ? pointsEarnedForSale(discountedSubtotalCents, companyLoyalty.loyaltyEarnRateCents) : 0;

  // Tax comes from the outlet's POS settings (PB1 restaurant tax / PPN / none),
  // always applied at settlement so a bill is never printed without it.
  const taxSettings = await getPosSettings(companyId, order.warehouseId);
  let ppnCents = 0;
  let ppnAccount: Awaited<ReturnType<typeof findAccountByCode>> = null;
  if (taxSettings.taxMode !== "NONE") {
    ppnAccount = await findAccountByCode(companyId, "2103");
    if (!ppnAccount) return { error: 'No tax payable account found on your Chart of Accounts (code 2103).' };
    const taxableSubtotal = lines.filter((l) => taxableByMenuItemId.get(l.menuItemId) !== false).reduce((sum, l) => sum + l.amountCents, 0);
    const taxableShare = subtotalCents > 0 ? taxableSubtotal / subtotalCents : 0;
    const taxableDiscounted = Math.round(discountedSubtotalCents * taxableShare);
    ppnCents = Math.round(taxableDiscounted * (taxSettings.taxRateBps / 10000));
  }
  const totalCents = discountedSubtotalCents + ppnCents;

  const today = new Date().toISOString().slice(0, 10);
  const memo = order.orderLabel ? `POS sale, ${order.orderLabel}` : `POS sale ${order.orderNumber}`;
  const journalLines = [
    { coaAccountId: depositAccountId, direction: "debit" as const, amountCents: totalCents, memo },
    ...[...creditsByRevenueAccount.entries()]
      .filter(([, amount]) => amount > 0)
      .map(([revenueAccountId, amount]) => ({ coaAccountId: revenueAccountId, direction: "credit" as const, amountCents: amount, memo: "POS sale revenue" })),
  ];
  if (ppnCents > 0 && ppnAccount) {
    journalLines.push({ coaAccountId: ppnAccount.id, direction: "credit" as const, amountCents: ppnCents, memo: taxLabel(taxSettings) });
  }
  if (journalLines.length < 2) return { error: "This order has nothing to charge." };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: today,
        memo,
        lines: journalLines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx
        .update(posOrders)
        .set({
          subtotalCents,
          discountCents: totalDiscountCents,
          ppnCents,
          totalCents,
          paymentMethod,
          depositAccountId,
          journalEntryId: entryId,
          status: "Completed",
          closedAt: new Date(),
          customerId: customer?.id ?? null,
          loyaltyPointsEarned: pointsEarned,
          loyaltyPointsRedeemed: redeemPoints > 0 ? redeemPoints : 0,
        })
        .where(eq(posOrders.id, order.id));

      if (order.tableId) await recomputeTableStatus(tx, order.tableId);

      // Loyalty program (Phase 27). Re-reads the customer's balance
      // inside the transaction, rather than trusting the pre-transaction
      // read above, before debiting/crediting it — same "don't trust a
      // check made before the transaction started" discipline as the
      // tracked-inventory stock check below. balanceAfter on each
      // movement row is a snapshot, so a history read never has to
      // replay the whole log to show a running balance.
      if (customer && (redeemPoints > 0 || pointsEarned > 0)) {
        const [freshCustomer] = await tx.select().from(customers).where(eq(customers.id, customer.id)).limit(1);
        if (!freshCustomer) throw new Error("Customer not found.");
        if (redeemPoints > freshCustomer.loyaltyPointsBalance) {
          throw new Error(`This customer only has ${freshCustomer.loyaltyPointsBalance} points.`);
        }
        let runningBalance = freshCustomer.loyaltyPointsBalance;
        if (redeemPoints > 0) {
          runningBalance -= redeemPoints;
          await tx.insert(loyaltyPointMovements).values({
            companyId,
            customerId: customer.id,
            orderId: order.id,
            movementType: "Redeem",
            points: -redeemPoints,
            balanceAfter: runningBalance,
            memo: `Redeemed on ${order.orderNumber}`,
            createdByUserId: session.user.id,
          });
        }
        if (pointsEarned > 0) {
          runningBalance += pointsEarned;
          await tx.insert(loyaltyPointMovements).values({
            companyId,
            customerId: customer.id,
            orderId: order.id,
            movementType: "Earn",
            points: pointsEarned,
            balanceAfter: runningBalance,
            memo: `Earned on ${order.orderNumber}`,
            createdByUserId: session.user.id,
          });
        }
        await tx.update(customers).set({ loyaltyPointsBalance: runningBalance }).where(eq(customers.id, customer.id));
      }

      // ---------- Stock issues (recipe/BOM first, then legacy single-item links) ----------
      // A menu item with a recipe issues every ingredient (recipe quantity × sold
      // quantity) from the sale's outlet; a menu item without a recipe but with a
      // direct inventory link keeps the original Phase 30 behaviour. Costs come
      // from each ingredient's moving-average cost and are posted as one COGS
      // journal entry (Dr COGS accounts / Cr Inventory accounts), balanced per
      // account, before the append-only issue movements are written.
      const recipeMenuItemIds = [...new Set(lines.map((l) => l.menuItemId))];
      const recipeRows = recipeMenuItemIds.length
        ? await tx
            .select()
            .from(posRecipeLines)
            .where(and(eq(posRecipeLines.companyId, companyId), inArray(posRecipeLines.menuItemId, recipeMenuItemIds)))
        : [];
      const recipeByMenuItemId = new Map<number, { inventoryItemId: number; quantity: number }[]>();
      for (const row of recipeRows) {
        const list = recipeByMenuItemId.get(row.menuItemId) ?? [];
        list.push({ inventoryItemId: row.inventoryItemId, quantity: row.quantity });
        recipeByMenuItemId.set(row.menuItemId, list);
      }

      const issues = new Map<string, { itemId: number; warehouseId: number; quantity: number }>();
      const addIssue = (itemId: number, warehouseId: number, quantity: number) => {
        const key = `${itemId}:${warehouseId}`;
        const existing = issues.get(key);
        if (existing) existing.quantity += quantity;
        else issues.set(key, { itemId, warehouseId, quantity });
      };
      for (const line of lines) {
        const recipe = recipeByMenuItemId.get(line.menuItemId);
        if (recipe && recipe.length > 0) {
          for (const ingredient of recipe) {
            addIssue(ingredient.inventoryItemId, order.warehouseId, ingredient.quantity * line.quantity);
          }
        } else if (line.itemId !== null && line.warehouseId !== null) {
          addIssue(line.itemId, line.warehouseId, line.quantity);
        }
      }

      if (issues.size > 0) {
        const itemIds = [...new Set([...issues.values()].map((issue) => issue.itemId))];
        const itemRows = await tx
          .select()
          .from(inventoryItems)
          .where(and(eq(inventoryItems.companyId, companyId), inArray(inventoryItems.id, itemIds)));
        const itemById = new Map(itemRows.map((it) => [it.id, it]));

        const costLines: { itemId: number; warehouseId: number; quantity: number; item: (typeof itemRows)[number]; totalCost: number }[] = [];
        const reserved = new Map<string, number>();
        for (const issue of issues.values()) {
          const item = itemById.get(issue.itemId);
          if (!item) throw new Error("Inventory item not found.");
          const key = `${issue.itemId}:${issue.warehouseId}`;
          const [stock] = await tx
            .select()
            .from(inventoryStock)
            .where(and(eq(inventoryStock.itemId, issue.itemId), eq(inventoryStock.warehouseId, issue.warehouseId)))
            .limit(1);
          const onHand = (stock?.quantityOnHand ?? 0) - (reserved.get(key) ?? 0);
          if (issue.quantity > onHand) {
            throw new Error(`Not enough stock for ${item.sku}, ${item.name} (${onHand} on hand, ${issue.quantity} requested).`);
          }
          reserved.set(key, (reserved.get(key) ?? 0) + issue.quantity);
          costLines.push({
            itemId: issue.itemId,
            warehouseId: issue.warehouseId,
            quantity: issue.quantity,
            item,
            totalCost: (stock?.averageCostCents ?? 0) * issue.quantity,
          });
        }

        const positiveCostLines = costLines.filter((cl) => cl.totalCost > 0);
        let cogsEntryId: number | null = null;
        if (positiveCostLines.length > 0) {
          const debitByAccount = new Map<number, number>();
          const creditByAccount = new Map<number, number>();
          for (const line of positiveCostLines) {
            debitByAccount.set(line.item.cogsAccountId, (debitByAccount.get(line.item.cogsAccountId) ?? 0) + line.totalCost);
            creditByAccount.set(line.item.inventoryAccountId, (creditByAccount.get(line.item.inventoryAccountId) ?? 0) + line.totalCost);
          }
          cogsEntryId = await postJournalEntry(tx, {
            companyId,
            entryDate: today,
            memo: `Cost of goods sold, ${order.orderNumber}`,
            lines: [
              ...[...debitByAccount.entries()].map(([coaAccountId, amountCents]) => ({
                coaAccountId,
                direction: "debit" as const,
                amountCents,
                memo: "COGS, POS sale",
              })),
              ...[...creditByAccount.entries()].map(([coaAccountId, amountCents]) => ({
                coaAccountId,
                direction: "credit" as const,
                amountCents,
                memo: "Inventory issued, POS sale",
              })),
            ],
            source: "manual",
            createdByUserId: session.user.id,
            actorName: actorName(session),
          });
        }
        for (const costLine of costLines) {
          await applyStockMovement(tx, {
            companyId,
            itemId: costLine.itemId,
            warehouseId: costLine.warehouseId,
            quantity: -costLine.quantity,
            movementType: "Issue",
            referenceType: "invoice",
            referenceId: order.id,
            journalEntryId: cogsEntryId ?? entryId,
            memo: `${order.orderNumber}, ${costLine.item.sku}`,
            createdByUserId: session.user.id,
          });
        }
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "POS sale completed",
        detail: `${order.orderNumber}${order.orderLabel ? ` (${order.orderLabel})` : ""}, ${formatCents(totalCents)} via ${paymentMethod}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not complete this sale." };
  }

  revalidatePos();
  revalidatePath(`/floor/${order.id}`);
  return { success: "Sale completed." };
}

/** Settles an already-open tab (from the Floor, or a takeaway/kiosk ticket picked up from History). */
export async function settlePosOrderAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const orderId = Number(formData.get("orderId"));
  if (!Number.isInteger(orderId)) return { error: "Invalid request." };
  const order = await loadOperableOrder(companyId, orderId);
  if (!order) return { error: "Order not found." };
  if (order.status !== "Open") return { error: "This tab is already closed." };
  try {
    assertOutletAccess(session, order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const discountInput = String(formData.get("discount") ?? "").trim();
  const discountCents = discountInput ? parseAmountToCents(discountInput) ?? 0 : 0;
  const customerIdInput = String(formData.get("customerId") ?? "").trim();
  const customerId = customerIdInput ? Number(customerIdInput) : null;
  const redeemPointsInput = String(formData.get("redeemPoints") ?? "").trim();
  const redeemPoints = redeemPointsInput ? Number(redeemPointsInput) : 0;

  return settleOrderCore({
    session,
    companyId,
    order,
    discountCents,
    includePpn: formData.get("includePpn") === "on",
    paymentMethod: String(formData.get("paymentMethod") ?? ""),
    depositAccountId: Number(formData.get("depositAccountId")),
    customerId,
    redeemPoints,
  });
}

// ---------- Quick sale (Terminal tab, unchanged one-shot counter service) ----------

export type CartLineInput = { menuItemId: number; quantity: number };

/** The original Phase 22 flow: build a cart, pay immediately, no table. Open + settle in one call for a fast counter sale. */
export async function quickSaleAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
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

  const orderLabel = String(formData.get("orderLabel") ?? "").trim() || null;

  let cart: CartLineInput[];
  try {
    const raw = JSON.parse(String(formData.get("cartJson") ?? "[]"));
    if (!Array.isArray(raw)) throw new Error();
    cart = raw.map((row: unknown) => {
      const r = row as { menuItemId?: unknown; quantity?: unknown };
      const menuItemId = Number(r.menuItemId);
      const quantity = Number(r.quantity);
      if (!Number.isInteger(menuItemId) || !Number.isInteger(quantity) || quantity <= 0) throw new Error();
      return { menuItemId, quantity };
    });
  } catch {
    return { error: "The cart is invalid, please rebuild the order." };
  }
  if (cart.length === 0) return { error: "The cart is empty, add at least one item." };

  const mergedQuantities = new Map<number, number>();
  for (const line of cart) mergedQuantities.set(line.menuItemId, (mergedQuantities.get(line.menuItemId) ?? 0) + line.quantity);
  const menuItemIds = [...mergedQuantities.keys()];

  const menuItemRows = await db.select().from(posMenuItems).where(and(eq(posMenuItems.companyId, companyId), inArray(posMenuItems.id, menuItemIds)));
  const menuItemById = new Map(menuItemRows.map((m) => [m.id, m]));
  for (const id of menuItemIds) {
    if (!menuItemById.get(id)) return { error: "One or more items in the cart no longer exist." };
  }

  const orderId = await db.transaction(async (tx) => {
    const [order] = await tx
      .insert(posOrders)
      .values({ companyId, warehouseId, tableId: null, orderLabel, orderNumber: "PENDING", source: "Terminal", createdByUserId: session.user.id })
      .returning({ id: posOrders.id });
    await tx.update(posOrders).set({ orderNumber: posOrderNumber(order.id) }).where(eq(posOrders.id, order.id));
    await tx.insert(posOrderLines).values(
      [...mergedQuantities.entries()].map(([menuItemId, quantity], index) => {
        const item = menuItemById.get(menuItemId)!;
        return {
          orderId: order.id,
          menuItemId,
          description: item.name,
          quantity,
          unitPriceCents: item.priceCents,
          amountCents: item.priceCents * quantity,
          revenueAccountId: item.revenueAccountId,
          itemId: item.itemId,
          warehouseId: item.warehouseId,
          sortOrder: index,
          kitchenStatus: "New" as const,
        };
      }),
    );
    return order.id;
  });
  await recomputeOpenOrderTotal(db, orderId);

  const [order] = await db.select().from(posOrders).where(eq(posOrders.id, orderId)).limit(1);
  const discountInput = String(formData.get("discount") ?? "").trim();
  const discountCents = discountInput ? parseAmountToCents(discountInput) ?? 0 : 0;
  const customerIdInput = String(formData.get("customerId") ?? "").trim();
  const customerId = customerIdInput ? Number(customerIdInput) : null;
  const redeemPointsInput = String(formData.get("redeemPoints") ?? "").trim();
  const redeemPoints = redeemPointsInput ? Number(redeemPointsInput) : 0;

  return settleOrderCore({
    session,
    companyId,
    order,
    discountCents,
    includePpn: formData.get("includePpn") === "on",
    paymentMethod: String(formData.get("paymentMethod") ?? ""),
    depositAccountId: Number(formData.get("depositAccountId")),
    customerId,
    redeemPoints,
  });
}

// ---------- Void (unchanged from Phase 22) ----------

/**
 * Voids a completed order: reverses only the sale's revenue-side journal
 * entry (Dr Cash/Bank / Cr Revenue / Cr PPN) via the shared
 * voidJournalEntry helper, same as voidInvoiceAction. Deliberately does
 * NOT reverse any COGS entry or restore stock, matching the existing,
 * already-accepted limitation on invoice void. Requires the Accountant/
 * Client Admin role, same tier as every other void/approve action in
 * this app, deliberately above requirePosOperate's tier, a Waiter can
 * settle a bill but not undo an already-settled one.
 */
export async function voidPosOrderAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requireSession();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };
  // Manager approval: a valid owner/manager 4-digit PIN is required for every void.
  const managerPin = String(formData.get("managerPin") ?? "");
  if (!(await verifyManagerPin(companyId, managerPin))) return { error: "Manager PIN required to void this sale." };

  const orderId = Number(formData.get("orderId"));
  if (!Number.isInteger(orderId)) return { error: "Invalid request." };

  const [order] = await db.select().from(posOrders).where(and(eq(posOrders.id, orderId), eq(posOrders.companyId, companyId))).limit(1);
  if (!order) return { error: "Order not found." };
  if (order.status === "Voided") return { error: "This order is already voided." };
  if (order.status !== "Completed" || !order.journalEntryId) return { error: "Only a completed sale can be voided." };

  try {
    await db.transaction(async (tx) => {
      await voidJournalEntry(tx, {
        entryId: order.journalEntryId!,
        companyId,
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });
      await tx.update(posOrders).set({ status: "Voided" }).where(eq(posOrders.id, orderId));
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "POS sale voided",
        detail: `${order.orderNumber}, ${formatCents(order.totalCents)}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not void this sale." };
  }

  revalidatePos();
  return { success: "Sale voided." };
}

// ---------- Self-order kiosk (Phase 26, no session, gated by kioskToken) ----------

export type KioskFormState = { error?: string; success?: { orderNumber: string; totalCents: number; tableName?: string; joined?: boolean } } | undefined;

/**
 * A customer at a kiosk submits a cart with no login at all, gated
 * entirely by the outlet's random kioskToken rather than a session.
 * Order-only per this pass' scope: it opens the tab and sends every
 * line straight to the kitchen (no waiter re-entry needed, that's the
 * point of a kiosk), but never settles it, a staff member collects
 * payment at the till from the Open list in History. PPN is always
 * applied (a customer ordering themselves needs to see the price
 * they'll actually be charged), no self-serve discount.
 */
export async function submitKioskOrderAction(_prevState: KioskFormState, formData: FormData): Promise<KioskFormState> {
  const kioskToken = String(formData.get("kioskToken") ?? "").trim();
  if (!kioskToken) return { error: "Invalid kiosk link." };

  const [outlet] = await db.select().from(warehouses).where(and(eq(warehouses.kioskToken, kioskToken), eq(warehouses.isActive, true))).limit(1);
  if (!outlet) return { error: "This kiosk link is no longer active, ask a staff member." };

  // Table-linked scan-to-order (Phase 31) — a per-table QR is just this
  // same per-outlet kiosk link with a ?table= param (see
  // kiosk/[kioskToken]/page.tsx), so scanning at a specific table tags
  // the order with it instead of leaving it tableless. Matches Quinos's
  // "scan a table's QR, order routes to the kitchen automatically" flow.
  let table: typeof posTables.$inferSelect | null = null;
  const rawTableId = String(formData.get("tableId") ?? "").trim();
  if (rawTableId) {
    const tableId = Number(rawTableId);
    if (!Number.isInteger(tableId)) return { error: "Invalid table." };
    const [row] = await db.select().from(posTables).where(and(eq(posTables.id, tableId), eq(posTables.companyId, outlet.companyId), eq(posTables.warehouseId, outlet.id), eq(posTables.isActive, true))).limit(1);
    if (!row) return { error: "This table's link is no longer active, ask a staff member." };
    table = row;
  }

  let cart: CartLineInput[];
  try {
    const raw = JSON.parse(String(formData.get("cartJson") ?? "[]"));
    if (!Array.isArray(raw)) throw new Error();
    cart = raw.map((row: unknown) => {
      const r = row as { menuItemId?: unknown; quantity?: unknown };
      const menuItemId = Number(r.menuItemId);
      const quantity = Number(r.quantity);
      if (!Number.isInteger(menuItemId) || !Number.isInteger(quantity) || quantity <= 0) throw new Error();
      return { menuItemId, quantity };
    });
  } catch {
    return { error: "The cart is invalid, please rebuild the order." };
  }
  if (cart.length === 0) return { error: "Add at least one item first." };

  const mergedQuantities = new Map<number, number>();
  for (const line of cart) mergedQuantities.set(line.menuItemId, (mergedQuantities.get(line.menuItemId) ?? 0) + line.quantity);
  const menuItemIds = [...mergedQuantities.keys()];

  const menuItemRows = await db.select().from(posMenuItems).where(and(eq(posMenuItems.companyId, outlet.companyId), eq(posMenuItems.isActive, true), eq(posMenuItems.isImported, false), inArray(posMenuItems.id, menuItemIds)));
  const menuItemById = new Map(menuItemRows.map((m) => [m.id, m]));
  for (const id of menuItemIds) {
    if (!menuItemById.get(id)) return { error: "One or more items are no longer on the menu, please rebuild the order." };
  }

  const lineValues = [...mergedQuantities.entries()].map(([menuItemId, quantity], index) => {
    const item = menuItemById.get(menuItemId)!;
    return {
      menuItemId,
      description: item.name,
      quantity,
      unitPriceCents: item.priceCents,
      amountCents: item.priceCents * quantity,
      revenueAccountId: item.revenueAccountId,
      itemId: item.itemId,
      warehouseId: item.warehouseId,
      sortOrder: index,
      isTaxable: item.isTaxable,
      kitchenStatus: "Sent" as const,
      sentAt: new Date(),
    };
  });
  const addedSubtotalCents = lineValues.reduce((sum, l) => sum + l.amountCents, 0);

  // If this table already has a running tab open, join it (another
  // round for the same table) instead of opening a second, competing
  // order — exactly how a waiter re-adding items to an open tab works
  // (addLineToOrderAction), just triggered from the kiosk. A fresh
  // table, or no table at all (counter/takeaway self-order, the
  // pre-Phase-31 behavior), still opens a brand-new order below.
  const existingOpenOrder = table ? await db.select().from(posOrders).where(and(eq(posOrders.tableId, table.id), eq(posOrders.status, "Open"))).limit(1) : [];

  if (existingOpenOrder.length > 0) {
    const order = existingOpenOrder[0];
    await db.transaction(async (tx) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      await tx.insert(posOrderLines).values(lineValues.map(({ isTaxable, ...rest }) => ({ ...rest, orderId: order.id })));
      await recomputeOpenOrderTotal(tx, order.id);
      await logAudit(tx, { companyId: outlet.companyId, userName: "Self-order kiosk", action: "POS kiosk order added to tab", detail: `${order.orderNumber}, ${table!.name}, ${formatCents(addedSubtotalCents)}.` });
    });

    revalidatePath("/kitchen");
    revalidatePath(`/floor/${order.id}`);
    revalidatePath("/");
    return { success: { orderNumber: order.orderNumber, totalCents: addedSubtotalCents, tableName: table!.name, joined: true } };
  }

  const ppnAccount = await findAccountByCode(outlet.companyId, "2103");

  const result = await db.transaction(async (tx) => {
    const [order] = await tx
      .insert(posOrders)
      .values({ companyId: outlet.companyId, warehouseId: outlet.id, tableId: table?.id ?? null, orderLabel: null, orderNumber: "PENDING", source: "Kiosk", createdByUserId: null })
      .returning({ id: posOrders.id });
    const orderNumber = posOrderNumber(order.id);

    // isTaxable lives on lineValues only to compute PPN below — posOrderLines
    // has no such column, so it's destructured out here to keep the insert in sync with
    // the table automatically as fields are added, rather than listing every column by hand.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    await tx.insert(posOrderLines).values(lineValues.map(({ isTaxable, ...rest }) => ({ ...rest, orderId: order.id })));

    let ppnCents = 0;
    if (ppnAccount) {
      const taxableSubtotal = lineValues.filter((l) => l.isTaxable).reduce((sum, l) => sum + l.amountCents, 0);
      ppnCents = Math.round(taxableSubtotal * DEFAULT_PPN_RATE);
    }
    const totalCents = addedSubtotalCents + ppnCents;
    await tx.update(posOrders).set({ orderNumber, subtotalCents: addedSubtotalCents, ppnCents, totalCents }).where(eq(posOrders.id, order.id));
    if (table) await tx.update(posTables).set({ status: "Occupied" }).where(eq(posTables.id, table.id));

    await logAudit(tx, { companyId: outlet.companyId, userName: "Self-order kiosk", action: "POS kiosk order submitted", detail: `${orderNumber}, ${outlet.name}${table ? `, ${table.name}` : ""}, ${formatCents(totalCents)}.` });

    return { orderNumber, totalCents };
  });

  revalidatePath("/kitchen");
  revalidatePath("/");
  return { success: { ...result, tableName: table?.name } };
}


/** Number of guests on a dine-in tab (pax). */
export async function setOrderCoversAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };
  const orderId = Number(formData.get("orderId"));
  const covers = Number(formData.get("covers"));
  if (!Number.isInteger(orderId)) return { error: "Invalid request." };
  if (!Number.isInteger(covers) || covers < 1 || covers > 100) return { error: "Guests must be between 1 and 100." };

  const order = await loadOperableOrder(companyId, orderId);
  if (!order) return { error: "Order not found." };
  try {
    assertOutletAccess(session, order.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }
  await db.update(posOrders).set({ covers }).where(and(eq(posOrders.id, orderId), eq(posOrders.companyId, companyId)));
  revalidatePath(`/floor/${orderId}`);
  return { success: "Guests saved." };
}

/** Saves the outlet's POS settings (tax mode/rate, pax, shift mode, receipt profile). */
export async function savePosSettingsAction(_prevState: PosFormState, formData: FormData): Promise<PosFormState> {
  let session;
  try {
    session = await requireSession();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  if (!canManagePosSetup(session.user.role)) return { error: "Only an owner or manager can change POS settings." };
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const warehouseId = Number(formData.get("warehouseId"));
  const taxMode = String(formData.get("taxMode") ?? "PB1");
  const taxRatePercent = Number(String(formData.get("taxRatePercent") ?? "10").replace(",", "."));
  const pricesIncludeTax = formData.get("pricesIncludeTax") === "on";
  const paxRequired = formData.get("paxRequired") === "on";
  const shiftMode = String(formData.get("shiftMode") ?? "daily");
  const receiptHeader = String(formData.get("receiptHeader") ?? "").trim() || null;
  const receiptFooter = String(formData.get("receiptFooter") ?? "").trim() || null;
  const receiptMapsUrl = String(formData.get("receiptMapsUrl") ?? "").trim() || null;

  if (!Number.isInteger(warehouseId)) return { error: "Invalid outlet." };
  if (!["PB1", "PPN", "NONE"].includes(taxMode)) return { error: "Invalid tax mode." };
  if (!["daily", "per_shift"].includes(shiftMode)) return { error: "Invalid shift mode." };
  if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0 || taxRatePercent > 100) return { error: "Tax rate must be between 0 and 100." };

  const [outlet] = await db
    .select({ id: warehouses.id })
    .from(warehouses)
    .where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId)))
    .limit(1);
  if (!outlet) return { error: "Outlet not found." };

  const values = {
    companyId,
    warehouseId,
    taxMode,
    taxRateBps: Math.round(taxRatePercent * 100),
    pricesIncludeTax,
    serviceChargeBps: 0,
    paxRequired,
    shiftMode,
    receiptHeader,
    receiptFooter,
    receiptMapsUrl,
    updatedAt: new Date(),
  };
  try {
    await db.insert(posSettings).values(values).onConflictDoUpdate({ target: posSettings.warehouseId, set: values });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save the settings." };
  }
  revalidatePath("/");
  return { success: "POS settings saved." };
}


type OfflineOpInput = {
  id?: string;
  type: string;
  orderId?: number;
  menuItemId?: number;
  quantity?: number;
  lineId?: number;
  toStatus?: string;
  discount?: string;
  paymentMethod?: string;
  depositAccountId?: number;
  covers?: number;
  newTableId?: number;
  warehouseId?: number;
  tableId?: number | null;
  orderLabel?: string;
  lineIds?: number[];
  targetOrderId?: number;
};

/**
 * Replays floor-ticket / KDS actions captured while offline (see
 * lib/offline-outbox.ts). Runs them in order, collecting per-action errors so
 * one stale action does not block the rest of the queue.
 */
export async function syncOfflineOrderActionsAction(input: {
  ops?: OfflineOpInput[];
}): Promise<{ ok: boolean; applied: number; errors: string[]; succeededIds: string[] }> {
  let session;
  try {
    session = await requirePosOperate();
  } catch {
    try {
      session = await requireKitchenAdvance();
    } catch {
      return { ok: false, applied: 0, errors: ["Not authorized."], succeededIds: [] };
    }
  }
  const companyId = session.user.companyId;
  if (!companyId) return { ok: false, applied: 0, errors: ["Your account isn't linked to a company."], succeededIds: [] };

  const ops = Array.isArray(input?.ops) ? input.ops : [];
  let applied = 0;
  const errors: string[] = [];
  const succeededIds: string[] = [];

  for (const op of ops) {
    const appliedBefore = applied;
    try {
      if (op.type === "addLine") {
        const orderId = Number(op.orderId);
        const menuItemId = Number(op.menuItemId);
        const quantity = Number(op.quantity ?? 1);
        if (!Number.isInteger(orderId) || !Number.isInteger(menuItemId) || !Number.isInteger(quantity) || quantity <= 0) throw new Error("Invalid add-line action.");
        const order = await loadOperableOrder(companyId, orderId);
        if (!order || order.status !== "Open") throw new Error("Tab sudah ditutup.");
        assertOutletAccess(session, order.warehouseId);
        const [item] = await db.select().from(posMenuItems).where(and(eq(posMenuItems.id, menuItemId), eq(posMenuItems.companyId, companyId), eq(posMenuItems.isActive, true), eq(posMenuItems.isImported, false))).limit(1);
        if (!item) throw new Error("Menu tidak ditemukan.");
        const [itemCategory] = item.categoryId
          ? await db.select({ course: posCategories.course }).from(posCategories).where(eq(posCategories.id, item.categoryId)).limit(1)
          : [];
        await db.transaction(async (tx) => {
          await tx.insert(posOrderLines).values({
            orderId,
            menuItemId: item.id,
            description: item.name,
            quantity,
            unitPriceCents: item.priceCents,
            amountCents: item.priceCents * quantity,
            revenueAccountId: item.revenueAccountId,
            itemId: item.itemId,
            warehouseId: item.warehouseId,
            kitchenStatus: "New",
            course: itemCategory?.course ?? "Main",
          });
          await recomputeOpenOrderTotal(tx, orderId);
        });
        revalidatePath(`/floor/${orderId}`);
        applied += 1;
      } else if (op.type === "sendKitchen") {
        const orderId = Number(op.orderId);
        if (!Number.isInteger(orderId)) throw new Error("Invalid send action.");
        const order = await loadOperableOrder(companyId, orderId);
        if (!order) throw new Error("Tab tidak ditemukan.");
        assertOutletAccess(session, order.warehouseId);
        const settings = await getPosSettings(companyId, order.warehouseId);
        if (settings.paxRequired && order.tableId !== null && (!order.covers || order.covers < 1)) throw new Error("Isi jumlah tamu sebelum kirim ke dapur.");
        await db.transaction(async (tx) => {
          await tx.update(posOrderLines).set({ kitchenStatus: "Sent", sentAt: new Date() }).where(and(eq(posOrderLines.orderId, orderId), eq(posOrderLines.kitchenStatus, "New")));
          await logAudit(tx, { companyId, userName: actorName(session), action: "POS order sent to kitchen (offline sync)", detail: order.orderNumber });
        });
        revalidatePath(`/floor/${orderId}`);
        revalidatePath("/kitchen");
        applied += 1;
      } else if (op.type === "advanceLine") {
        const lineId = Number(op.lineId);
        const toStatus = String(op.toStatus ?? "");
        if (!Number.isInteger(lineId) || (toStatus !== "Preparing" && toStatus !== "Ready")) throw new Error("Invalid kitchen action.");
        const [row] = await db
          .select({ line: posOrderLines, order: posOrders })
          .from(posOrderLines)
          .innerJoin(posOrders, eq(posOrderLines.orderId, posOrders.id))
          .where(and(eq(posOrderLines.id, lineId), eq(posOrders.companyId, companyId)))
          .limit(1);
        if (!row) throw new Error("Tiket tidak ditemukan.");
        assertOutletAccess(session, row.order.warehouseId);
        if (!canAdvanceKitchenStatus(row.line.kitchenStatus as KitchenStatus, toStatus)) throw new Error("Status tiket sudah berubah.");
        await db.update(posOrderLines).set({ kitchenStatus: toStatus }).where(eq(posOrderLines.id, lineId));
        revalidatePath("/kitchen");
        revalidatePath(`/floor/${row.order.id}`);
        applied += 1;
      } else if (op.type === "openOrder") {
        const warehouseId = Number(op.warehouseId);
        const tableId = op.tableId === null || op.tableId === undefined ? null : Number(op.tableId);
        const orderLabel = String(op.orderLabel ?? "").trim() || null;
        if (!Number.isInteger(warehouseId)) throw new Error("Outlet tidak valid.");
        assertOutletAccess(session, warehouseId);
        if (tableId !== null) {
          if (!Number.isInteger(tableId)) throw new Error("Meja tidak valid.");
          const [table] = await db.select().from(posTables).where(and(eq(posTables.id, tableId), eq(posTables.companyId, companyId), eq(posTables.warehouseId, warehouseId))).limit(1);
          if (!table) throw new Error("Meja tidak ditemukan.");
          const [existingOpen] = await db.select({ id: posOrders.id }).from(posOrders).where(and(eq(posOrders.tableId, tableId), eq(posOrders.status, "Open"))).limit(1);
          if (existingOpen) throw new Error("Meja sudah punya tab terbuka.");
        }
        await db.transaction(async (tx) => {
          const [created] = await tx
            .insert(posOrders)
            .values({ companyId, warehouseId, tableId, orderLabel, orderNumber: "PENDING", source: "Terminal", createdByUserId: session.user.id })
            .returning({ id: posOrders.id });
          await tx.update(posOrders).set({ orderNumber: posOrderNumber(created.id) }).where(eq(posOrders.id, created.id));
          if (tableId !== null) await tx.update(posTables).set({ status: "Occupied" }).where(eq(posTables.id, tableId));
          await logAudit(tx, { companyId, userName: actorName(session), action: "POS tab opened (offline sync)", detail: orderLabel ?? `Order #${created.id}` });
        });
        revalidatePath("/");
        applied += 1;
      } else if (op.type === "splitOrder") {
        const orderId = Number(op.orderId);
        const lineIds = Array.isArray(op.lineIds) ? op.lineIds.map(Number).filter((n) => Number.isInteger(n)) : [];
        if (!Number.isInteger(orderId) || lineIds.length === 0) throw new Error("Aksi split tidak valid.");
        const order = await loadOperableOrder(companyId, orderId);
        if (!order || order.status !== "Open") throw new Error("Tab sudah ditutup.");
        assertOutletAccess(session, order.warehouseId);
        const lines = await db.select().from(posOrderLines).where(eq(posOrderLines.orderId, orderId));
        const split = splitOrderLines(lines, lineIds);
        await db.transaction(async (tx) => {
          const [newOrder] = await tx
            .insert(posOrders)
            .values({
              companyId,
              warehouseId: order.warehouseId,
              tableId: order.tableId,
              orderLabel: order.orderLabel ? `${order.orderLabel} (split)` : "Split bill",
              orderNumber: "PENDING",
              source: order.source,
              createdByUserId: session.user.id,
            })
            .returning({ id: posOrders.id });
          await tx.update(posOrders).set({ orderNumber: posOrderNumber(newOrder.id) }).where(eq(posOrders.id, newOrder.id));
          await tx.update(posOrderLines).set({ orderId: newOrder.id }).where(inArray(posOrderLines.id, split.moved.map((l) => l.id)));
          await recomputeOpenOrderTotal(tx, orderId);
          await recomputeOpenOrderTotal(tx, newOrder.id);
          await logAudit(tx, { companyId, userName: actorName(session), action: "POS bill split (offline sync)", detail: `${order.orderNumber}, ${split.moved.length} item(s).` });
        });
        revalidatePath(`/floor/${orderId}`);
        revalidatePath("/");
        applied += 1;
      } else if (op.type === "mergeTable") {
        const orderId = Number(op.orderId);
        const targetOrderId = Number(op.targetOrderId);
        if (!Number.isInteger(orderId) || !Number.isInteger(targetOrderId) || orderId === targetOrderId) throw new Error("Aksi merge tidak valid.");
        const order = await loadOperableOrder(companyId, orderId);
        const target = await loadOperableOrder(companyId, targetOrderId);
        if (!order || !target || order.status !== "Open" || target.status !== "Open") throw new Error("Tab tidak bisa digabung.");
        assertOutletAccess(session, order.warehouseId);
        if (target.warehouseId !== order.warehouseId) throw new Error("Tab harus satu outlet.");
        const oldTableId = order.tableId;
        await db.transaction(async (tx) => {
          await tx.update(posOrderLines).set({ orderId: targetOrderId }).where(eq(posOrderLines.orderId, orderId));
          await recomputeOpenOrderTotal(tx, targetOrderId);
          await tx.update(posOrders).set({ status: "Merged", closedAt: new Date(), mergedIntoOrderId: targetOrderId, subtotalCents: 0, totalCents: 0 }).where(eq(posOrders.id, orderId));
          if (oldTableId) await recomputeTableStatus(tx, oldTableId);
          await logAudit(tx, { companyId, userName: actorName(session), action: "POS tables merged (offline sync)", detail: `${order.orderNumber} -> ${target.orderNumber}` });
        });
        revalidatePath("/");
        revalidatePath(`/floor/${targetOrderId}`);
        applied += 1;
      } else if (op.type === "setCovers") {
        const orderId = Number(op.orderId);
        const covers = Number(op.covers);
        if (!Number.isInteger(orderId) || !Number.isInteger(covers) || covers < 1 || covers > 100) throw new Error("Jumlah tamu tidak valid.");
        const order = await loadOperableOrder(companyId, orderId);
        if (!order || order.status !== "Open") throw new Error("Tab sudah ditutup.");
        assertOutletAccess(session, order.warehouseId);
        await db.update(posOrders).set({ covers }).where(and(eq(posOrders.id, orderId), eq(posOrders.companyId, companyId)));
        revalidatePath(`/floor/${orderId}`);
        applied += 1;
      } else if (op.type === "removeLine") {
        const lineId = Number(op.lineId);
        if (!Number.isInteger(lineId)) throw new Error("Invalid remove-line action.");
        const [row] = await db
          .select({ line: posOrderLines, order: posOrders })
          .from(posOrderLines)
          .innerJoin(posOrders, eq(posOrderLines.orderId, posOrders.id))
          .where(and(eq(posOrderLines.id, lineId), eq(posOrders.companyId, companyId)))
          .limit(1);
        if (!row) throw new Error("Item tidak ditemukan.");
        if (row.line.kitchenStatus !== "New") throw new Error("Item sudah dikirim ke dapur, tidak bisa dihapus.");
        assertOutletAccess(session, row.order.warehouseId);
        await db.transaction(async (tx) => {
          await tx.delete(posOrderLines).where(eq(posOrderLines.id, lineId));
          await recomputeOpenOrderTotal(tx, row.order.id);
        });
        revalidatePath(`/floor/${row.order.id}`);
        applied += 1;
      } else if (op.type === "moveTable") {
        const orderId = Number(op.orderId);
        const newTableId = Number(op.newTableId);
        if (!Number.isInteger(orderId) || !Number.isInteger(newTableId)) throw new Error("Invalid move-table action.");
        const order = await loadOperableOrder(companyId, orderId);
        if (!order || order.status !== "Open") throw new Error("Tab sudah ditutup.");
        assertOutletAccess(session, order.warehouseId);
        const [newTable] = await db.select().from(posTables).where(and(eq(posTables.id, newTableId), eq(posTables.companyId, companyId), eq(posTables.warehouseId, order.warehouseId))).limit(1);
        if (!newTable) throw new Error("Meja tidak ditemukan.");
        const [clash] = await db.select({ id: posOrders.id }).from(posOrders).where(and(eq(posOrders.tableId, newTableId), eq(posOrders.status, "Open"))).limit(1);
        if (clash) throw new Error("Meja tujuan sudah dipakai.");
        const oldTableId = order.tableId;
        await db.transaction(async (tx) => {
          await tx.update(posOrders).set({ tableId: newTableId }).where(eq(posOrders.id, orderId));
          await tx.update(posTables).set({ status: "Occupied" }).where(eq(posTables.id, newTableId));
          if (oldTableId) await recomputeTableStatus(tx, oldTableId);
          await logAudit(tx, { companyId, userName: actorName(session), action: "POS order moved (offline sync)", detail: `${order.orderNumber} -> ${newTable.name}.` });
        });
        revalidatePath(`/floor/${orderId}`);
        revalidatePath("/");
        applied += 1;
      } else if (op.type === "settleOrder") {
        const orderId = Number(op.orderId);
        const depositAccountId = Number(op.depositAccountId);
        const paymentMethod = String(op.paymentMethod ?? "Cash");
        const discountCents = parseAmountToCents(String(op.discount ?? "0")) ?? 0;
        if (!Number.isInteger(orderId) || !Number.isInteger(depositAccountId)) throw new Error("Invalid settlement action.");
        const [, companyIdForSettle] = [null, companyId];
        const order = await loadOperableOrder(companyIdForSettle, orderId);
        if (!order || order.status !== "Open") throw new Error("Tab sudah ditutup.");
        assertOutletAccess(session, order.warehouseId);
        const result = await settleOrderCore({
          session,
          companyId,
          order,
          discountCents,
          includePpn: true,
          paymentMethod,
          depositAccountId,
        });
        if (result?.error) throw new Error(result.error);
        applied += 1;
      } else if (op.type === "ticketReady") {
        const orderId = Number(op.orderId);
        if (!Number.isInteger(orderId)) throw new Error("Invalid ticket action.");
        const [order] = await db.select().from(posOrders).where(and(eq(posOrders.id, orderId), eq(posOrders.companyId, companyId))).limit(1);
        if (!order) throw new Error("Tiket tidak ditemukan.");
        assertOutletAccess(session, order.warehouseId);
        await db
          .update(posOrderLines)
          .set({ kitchenStatus: "Ready" })
          .where(and(eq(posOrderLines.orderId, orderId), inArray(posOrderLines.kitchenStatus, ["Sent", "Preparing"])));
        revalidatePath("/kitchen");
        revalidatePath(`/floor/${orderId}`);
        applied += 1;
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "Aksi offline gagal.");
    }
    if (applied > appliedBefore && op.id) succeededIds.push(op.id);
  }

  return { ok: errors.length === 0, applied, errors, succeededIds };
}
