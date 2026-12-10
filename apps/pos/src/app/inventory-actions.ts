"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import {
  chartOfAccounts,
  inventoryItems,
  inventoryStock,
  posMenuItems,
  posRecipeLines,
  posStockReceiptLines,
  posStockReceipts,
  posStockTakeLines,
  posStockTakes,
  vendors,
  warehouses,
} from "@nalara/db/schema";
import { assertOutletAccess, requirePosManage, requireSession } from "@nalara/auth";
import { logAudit, formatCents, parseAmountToCents, postJournalEntry } from "@nalara/accounting-core";
import { applyStockMovement } from "@nalara/accounting-core/inventory";

/**
 * Phase 32 — HoReCa parity, P1: stock management for Nalara POS.
 *
 * The ERP/POS split already shipped a single-item stock link on a menu item
 * (menu_items.item_id) plus one-item purchase. These actions add the HoReCa
 * product's core: ingredient recipes (BOM), multi-line receiving with a
 * journal entry, and physical stock takes with variance adjustment.
 *
 * Everything posts through the same accounting module the POS already uses
 * (postJournalEntry) and the shared moving-average ledger
 * (applyStockMovement), so the ERP ledger stays the single source of truth.
 */

export type InventoryFormState = { error?: string; success?: string } | undefined;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

function revalidateInventory() {
  revalidatePath("/inventory");
  revalidatePath("/");
}

function readLines<T>(raw: unknown): T[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) throw new Error("Invalid line data.");
  return parsed as T[];
}

// ---------- Recipes / BOM ----------

type RecipeLineInput = { inventoryItemId: number; quantity: number };

/**
 * Replaces a menu item's whole recipe in one go (empty list clears it).
 * Quantities are base units per one sold menu item — 200 g of rice is
 * { quantity: 200 } with the ingredient's unit "g", not 0.2 kg.
 */
export async function saveRecipeAction(_prevState: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  let session;
  try {
    session = await requirePosManage();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const menuItemId = Number(formData.get("menuItemId"));
  if (!Number.isInteger(menuItemId)) return { error: "Choose a menu item." };

  let lines: RecipeLineInput[];
  try {
    lines = readLines<RecipeLineInput>(formData.get("linesJson"));
  } catch {
    return { error: "The ingredient list is invalid, please try again." };
  }

  const seen = new Set<number>();
  for (const line of lines) {
    const id = Number(line.inventoryItemId);
    const quantity = Number(line.quantity);
    if (!Number.isInteger(id) || id <= 0) return { error: "Choose an ingredient for every line." };
    if (!Number.isInteger(quantity) || quantity <= 0) return { error: "Every ingredient needs a whole number quantity above zero." };
    if (seen.has(id)) return { error: "The same ingredient is listed twice." };
    seen.add(id);
  }

  try {
    await db.transaction(async (tx) => {
      const [menuItem] = await tx
        .select()
        .from(posMenuItems)
        .where(and(eq(posMenuItems.id, menuItemId), eq(posMenuItems.companyId, companyId)))
        .limit(1);
      if (!menuItem) throw new Error("Menu item not found.");

      if (lines.length > 0) {
        const itemRows = await tx
          .select({ id: inventoryItems.id })
          .from(inventoryItems)
          .where(and(eq(inventoryItems.companyId, companyId), inArray(inventoryItems.id, lines.map((l) => Number(l.inventoryItemId)))));
        if (itemRows.length !== lines.length) throw new Error("One or more ingredients no longer exist.");
      }

      await tx.delete(posRecipeLines).where(eq(posRecipeLines.menuItemId, menuItemId));
      if (lines.length > 0) {
        await tx.insert(posRecipeLines).values(
          lines.map((line) => ({
            companyId,
            menuItemId,
            inventoryItemId: Number(line.inventoryItemId),
            quantity: Number(line.quantity),
          })),
        );
      }
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: lines.length > 0 ? "Menu recipe saved" : "Menu recipe cleared",
        detail: `${menuItem.name}${lines.length > 0 ? `, ${lines.length} ingredient(s)` : ""}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save this recipe." };
  }

  revalidateInventory();
  return { success: lines.length > 0 ? "Recipe saved." : "Recipe cleared." };
}

// ---------- Receiving (stock in) ----------

type ReceiptLineInput = { inventoryItemId: number; quantity: number; unitCost: string };

/**
 * Book a multi-line receiving: Dr each item's Inventory account / Cr the
 * chosen payment account, then one Receipt movement per line (moving-average
 * cost rolls once per line), all in a single transaction.
 */
export async function createStockReceiptAction(_prevState: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  let session;
  try {
    session = await requirePosManage();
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

  const paymentAccountId = Number(formData.get("paymentAccountId"));
  if (!Number.isInteger(paymentAccountId)) return { error: "Choose where the payment came from." };

  const vendorIdInput = String(formData.get("vendorId") ?? "").trim();
  const vendorId = vendorIdInput ? Number(vendorIdInput) : null;
  const memo = String(formData.get("memo") ?? "").trim() || null;

  let rawLines: ReceiptLineInput[];
  try {
    rawLines = readLines<ReceiptLineInput>(formData.get("linesJson"));
  } catch {
    return { error: "The receiving lines are invalid, please try again." };
  }
  if (rawLines.length === 0) return { error: "Add at least one item to receive." };

  const parsedLines: { inventoryItemId: number; quantity: number; unitCostCents: number; totalCents: number }[] = [];
  for (const raw of rawLines) {
    const inventoryItemId = Number(raw.inventoryItemId);
    const quantity = Number(raw.quantity);
    const unitCostCents = parseAmountToCents(String(raw.unitCost ?? "").trim());
    if (!Number.isInteger(inventoryItemId) || inventoryItemId <= 0) return { error: "Choose an item for every line." };
    if (!Number.isInteger(quantity) || quantity <= 0) return { error: "Every quantity must be a whole number above zero." };
    if (unitCostCents === null || unitCostCents < 0) return { error: "Every line needs a valid unit cost." };
    parsedLines.push({ inventoryItemId, quantity, unitCostCents, totalCents: quantity * unitCostCents });
  }
  const totalCents = parsedLines.reduce((sum, line) => sum + line.totalCents, 0);
  if (totalCents <= 0) return { error: "The receipt total must be above zero." };

  try {
    await db.transaction(async (tx) => {
      const [paymentAccount] = await tx
        .select()
        .from(chartOfAccounts)
        .where(and(eq(chartOfAccounts.id, paymentAccountId), eq(chartOfAccounts.companyId, companyId)))
        .limit(1);
      if (!paymentAccount) throw new Error("Payment account not found.");
      if (paymentAccount.accountType !== "Asset") throw new Error("Choose an Asset (Cash/Bank) account as the payment source.");

      if (vendorId !== null) {
        const [vendor] = await tx
          .select({ id: vendors.id })
          .from(vendors)
          .where(and(eq(vendors.id, vendorId), eq(vendors.companyId, companyId)))
          .limit(1);
        if (!vendor) throw new Error("Supplier not found.");
      }

      const itemIds = [...new Set(parsedLines.map((l) => l.inventoryItemId))];
      const itemRows = await tx
        .select()
        .from(inventoryItems)
        .where(and(eq(inventoryItems.companyId, companyId), inArray(inventoryItems.id, itemIds)));
      const itemById = new Map(itemRows.map((item) => [item.id, item]));
      for (const id of itemIds) {
        if (!itemById.get(id)) throw new Error("One or more inventory items no longer exist.");
      }

      const debitByAccount = new Map<number, number>();
      for (const line of parsedLines) {
        const item = itemById.get(line.inventoryItemId)!;
        debitByAccount.set(item.inventoryAccountId, (debitByAccount.get(item.inventoryAccountId) ?? 0) + line.totalCents);
      }

      const journalLines = [
        ...[...debitByAccount.entries()].map(([accountId, amountCents]) => ({
          coaAccountId: accountId,
          direction: "debit" as const,
          amountCents,
          memo: "Stock received",
        })),
        { coaAccountId: paymentAccountId, direction: "credit" as const, amountCents: totalCents, memo: "Stock received, payment" },
      ];

      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: new Date().toISOString().slice(0, 10),
        memo: memo ? `Stock received, ${memo}` : "Stock received",
        lines: journalLines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      const [receipt] = await tx
        .insert(posStockReceipts)
        .values({ companyId, warehouseId, vendorId, paymentAccountId, memo, totalCents, journalEntryId: entryId, createdByUserId: session.user.id })
        .returning({ id: posStockReceipts.id });

      await tx.insert(posStockReceiptLines).values(
        parsedLines.map((line) => ({
          receiptId: receipt.id,
          inventoryItemId: line.inventoryItemId,
          quantity: line.quantity,
          unitCostCents: line.unitCostCents,
          totalCostCents: line.totalCents,
        })),
      );

      for (const line of parsedLines) {
        const item = itemById.get(line.inventoryItemId)!;
        await applyStockMovement(tx, {
          companyId,
          itemId: line.inventoryItemId,
          warehouseId,
          quantity: line.quantity,
          unitCostCents: line.unitCostCents,
          movementType: "Receipt",
          referenceType: "pos_receipt",
          referenceId: receipt.id,
          journalEntryId: entryId,
          memo: memo ?? `Received ${item.sku}`,
          createdByUserId: session.user.id,
        });
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Stock received",
        detail: `${parsedLines.length} item(s), ${formatCents(totalCents)}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not post this receiving." };
  }

  revalidateInventory();
  return { success: "Stock received and posted." };
}

// ---------- Stock take / count ----------

type StockTakeLineInput = { inventoryItemId: number; countedQuantity: number };

/**
 * Posts a physical count: variance = counted - system. Losses go Dr COGS /
 * Cr Inventory, overages the other way, valued at the item's moving-average
 * cost, plus one Adjustment movement per line so the ledger stays append-only.
 */
export async function createStockTakeAction(_prevState: InventoryFormState, formData: FormData): Promise<InventoryFormState> {
  let session;
  try {
    session = await requirePosManage();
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

  const memo = String(formData.get("memo") ?? "").trim() || null;

  let rawLines: StockTakeLineInput[];
  try {
    rawLines = readLines<StockTakeLineInput>(formData.get("linesJson"));
  } catch {
    return { error: "The count data is invalid, please try again." };
  }
  const countedById = new Map<number, number>();
  for (const raw of rawLines) {
    const inventoryItemId = Number(raw.inventoryItemId);
    const countedQuantity = Number(raw.countedQuantity);
    if (!Number.isInteger(inventoryItemId) || inventoryItemId <= 0) return { error: "Invalid item in the count." };
    if (!Number.isInteger(countedQuantity) || countedQuantity < 0) return { error: "Counted quantities must be whole numbers of zero or more." };
    countedById.set(inventoryItemId, countedQuantity);
  }
  if (countedById.size === 0) return { error: "Enter at least one counted quantity." };

  try {
    await db.transaction(async (tx) => {
      const itemIds = [...countedById.keys()];
      const itemRows = await tx
        .select()
        .from(inventoryItems)
        .where(and(eq(inventoryItems.companyId, companyId), inArray(inventoryItems.id, itemIds)));
      const itemById = new Map(itemRows.map((item) => [item.id, item]));
      if (itemRows.length !== itemIds.length) throw new Error("One or more inventory items no longer exist.");

      const stockRows = await tx
        .select()
        .from(inventoryStock)
        .where(and(eq(inventoryStock.warehouseId, warehouseId), inArray(inventoryStock.itemId, itemIds)));
      const stockByItem = new Map(stockRows.map((row) => [row.itemId, row]));

      const takeLines: {
        itemId: number;
        expectedQuantity: number;
        countedQuantity: number;
        varianceQuantity: number;
        unitCostCents: number;
        varianceCents: number;
        item: (typeof itemRows)[number];
      }[] = [];

      let netVarianceCents = 0;
      for (const [itemId, countedQuantity] of countedById) {
        const item = itemById.get(itemId)!;
        const stock = stockByItem.get(itemId);
        const expectedQuantity = stock?.quantityOnHand ?? 0;
        const unitCostCents = stock?.averageCostCents ?? 0;
        const varianceQuantity = countedQuantity - expectedQuantity;
        if (varianceQuantity === 0) continue;
        const varianceCents = varianceQuantity * unitCostCents;
        netVarianceCents += varianceCents;
        takeLines.push({ itemId, expectedQuantity, countedQuantity, varianceQuantity, unitCostCents, varianceCents, item });
      }

      if (takeLines.length === 0) throw new Error("Counts match the system — nothing to post.");

      const journalLines: { coaAccountId: number; direction: "debit" | "credit"; amountCents: number; memo: string }[] = [];
      for (const line of takeLines) {
        const value = Math.abs(line.varianceCents);
        if (value === 0) continue;
        if (line.varianceQuantity < 0) {
          journalLines.push({ coaAccountId: line.item.cogsAccountId, direction: "debit", amountCents: value, memo: `Stock variance loss, ${line.item.sku}` });
          journalLines.push({ coaAccountId: line.item.inventoryAccountId, direction: "credit", amountCents: value, memo: `Stock variance loss, ${line.item.sku}` });
        } else {
          journalLines.push({ coaAccountId: line.item.inventoryAccountId, direction: "debit", amountCents: value, memo: `Stock variance gain, ${line.item.sku}` });
          journalLines.push({ coaAccountId: line.item.cogsAccountId, direction: "credit", amountCents: value, memo: `Stock variance gain, ${line.item.sku}` });
        }
      }

      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: new Date().toISOString().slice(0, 10),
        memo: memo ? `Stock take, ${memo}` : "Stock take variance",
        lines: journalLines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      const [take] = await tx
        .insert(posStockTakes)
        .values({ companyId, warehouseId, memo, netVarianceCents, journalEntryId: entryId, createdByUserId: session.user.id })
        .returning({ id: posStockTakes.id });

      await tx.insert(posStockTakeLines).values(
        takeLines.map((line) => ({
          takeId: take.id,
          inventoryItemId: line.itemId,
          expectedQuantity: line.expectedQuantity,
          countedQuantity: line.countedQuantity,
          varianceQuantity: line.varianceQuantity,
          unitCostCents: line.unitCostCents,
          varianceCents: line.varianceCents,
        })),
      );

      for (const line of takeLines) {
        await applyStockMovement(tx, {
          companyId,
          itemId: line.itemId,
          warehouseId,
          quantity: line.varianceQuantity,
          movementType: "Adjustment",
          referenceType: "adjustment",
          referenceId: take.id,
          journalEntryId: entryId,
          memo: memo ?? `Stock take, ${line.item.sku}`,
          createdByUserId: session.user.id,
        });
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Stock take posted",
        detail: `${takeLines.length} item(s) counted, net variance ${formatCents(netVarianceCents)}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not post this stock take." };
  }

  revalidateInventory();
  return { success: "Stock take posted." };
}

/** Lookup helper for the UI: items with current on-hand for one outlet. */
export async function listInventoryForOutletAction(formData: FormData) {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("No company.");
  const warehouseId = Number(formData.get("warehouseId"));
  if (!Number.isInteger(warehouseId)) throw new Error("Invalid outlet.");
  assertOutletAccess(session, warehouseId);
  const [outlet] = await db.select({ id: warehouses.id }).from(warehouses).where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId))).limit(1);
  if (!outlet) throw new Error("Outlet not found.");
  return db
    .select({
      itemId: inventoryItems.id,
      sku: inventoryItems.sku,
      name: inventoryItems.name,
      unit: inventoryItems.unit,
      quantityOnHand: inventoryStock.quantityOnHand,
      averageCostCents: inventoryStock.averageCostCents,
    })
    .from(inventoryItems)
    .leftJoin(inventoryStock, and(eq(inventoryStock.itemId, inventoryItems.id), eq(inventoryStock.warehouseId, warehouseId)))
    .where(and(eq(inventoryItems.companyId, companyId), eq(inventoryItems.isActive, true)))
    .orderBy(inventoryItems.sku);
}
