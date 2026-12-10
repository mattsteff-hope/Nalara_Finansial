import { and, eq } from "drizzle-orm";
import type { Tx } from "./budgeting";
import { inventoryMovements, inventoryStock } from "@nalara/db/schema";

/**
 * Applies one stock movement (in the caller's transaction): upserts the
 * item/warehouse's running quantity + moving-average cost, and inserts
 * the append-only inventory_movements audit row. Returns the unit cost
 * actually used (the input cost for a receipt, the pre-movement moving
 * average for an issue) and the total cost moved, so the caller can use
 * those figures for its own journal posting.
 *
 * `quantity` is signed: positive for stock in (Receipt), negative for
 * stock out (Issue). Throws if an Issue would take quantityOnHand below
 * zero — this app doesn't allow negative stock.
 *
 * Pulled out of the ERP app's inventory-actions.ts (Phase 25, the
 * ERP/POS app split) into this shared package — a POS sale that issues
 * tracked stock needs this exact same logic, and a "use server" Server
 * Action file belongs to one Next.js app's build, so it can't be
 * imported across the apps/erp <-> apps/pos boundary. inventory-actions.ts
 * now re-exports this function so its own Server Actions can still call
 * it without every caller needing to know it moved.
 */
export async function applyStockMovement(
  tx: Tx,
  params: {
    companyId: number;
    itemId: number;
    warehouseId: number;
    quantity: number;
    unitCostCents?: number; // required for a Receipt (quantity > 0); ignored for an Issue
    movementType: "Receipt" | "Issue" | "Adjustment";
    referenceType?: "bill" | "invoice" | "adjustment" | "pos_receipt" | null;
    referenceId?: number | null;
    journalEntryId: number;
    memo?: string | null;
    createdByUserId: string;
  },
): Promise<{ unitCostCents: number; totalCostCents: number }> {
  const { companyId, itemId, warehouseId, quantity } = params;
  if (quantity === 0) throw new Error("A stock movement can't be for zero quantity.");

  const [existing] = await tx
    .select()
    .from(inventoryStock)
    .where(and(eq(inventoryStock.itemId, itemId), eq(inventoryStock.warehouseId, warehouseId)))
    .limit(1);

  const oldQty = existing?.quantityOnHand ?? 0;
  const oldAvgCost = existing?.averageCostCents ?? 0;

  let unitCostUsed: number;
  let newQty: number;
  let newAvgCost: number;

  if (quantity > 0) {
    // Receipt: blend the new lot into the moving average.
    if (params.unitCostCents === undefined || params.unitCostCents < 0) {
      throw new Error("A stock receipt needs a valid unit cost.");
    }
    unitCostUsed = params.unitCostCents;
    newQty = oldQty + quantity;
    newAvgCost = newQty === 0 ? 0 : Math.round((oldQty * oldAvgCost + quantity * unitCostUsed) / newQty);
  } else {
    // Issue: cost basis is whatever the moving average already is —
    // issuing stock never changes the average cost of what's left.
    const issueQty = Math.abs(quantity);
    if (issueQty > oldQty) {
      throw new Error(`Not enough stock on hand (${oldQty} available, ${issueQty} requested).`);
    }
    unitCostUsed = oldAvgCost;
    newQty = oldQty - issueQty;
    newAvgCost = oldAvgCost;
  }

  if (existing) {
    await tx
      .update(inventoryStock)
      .set({ quantityOnHand: newQty, averageCostCents: newAvgCost })
      .where(eq(inventoryStock.id, existing.id));
  } else {
    await tx.insert(inventoryStock).values({ itemId, warehouseId, quantityOnHand: newQty, averageCostCents: newAvgCost });
  }

  const totalCostCents = Math.abs(quantity) * unitCostUsed;

  await tx.insert(inventoryMovements).values({
    companyId,
    itemId,
    warehouseId,
    movementType: params.movementType,
    quantity,
    unitCostCents: unitCostUsed,
    totalCostCents,
    referenceType: params.referenceType ?? null,
    referenceId: params.referenceId ?? null,
    journalEntryId: params.journalEntryId,
    memo: params.memo ?? null,
    createdByUserId: params.createdByUserId,
  });

  return { unitCostCents: unitCostUsed, totalCostCents };
}
