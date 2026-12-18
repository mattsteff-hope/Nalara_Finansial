import { redirect } from "next/navigation";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import {
  chartOfAccounts,
  inventoryItems,
  inventoryMovements,
  inventoryStock,
  posMenuItems,
  posRecipeLines,
  posStockReceipts,
  posStockReceiptLines,
  posStockTakes,
  vendors,
} from "@nalara/db/schema";
import { isKitchenOnlyRole, canManageInventory } from "@nalara/auth";
import { requireSession } from "@nalara/auth";
import { getActiveOutlets } from "@/lib/outlets";
import { InventoryWorkspace } from "./inventory-workspace";

export default async function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) {
    return (
      <main className="flex flex-col gap-2 p-6">
        <h1 className="font-heading text-xl font-bold">Inventory</h1>
        <p className="text-sm text-muted-foreground">Your account isn&apos;t linked to a company yet.</p>
      </main>
    );
  }
  if (isKitchenOnlyRole(session.user.role)) {
    redirect("/kitchen");
  }
  if (!canManageInventory(session.user.role)) redirect("/?tab=floor");

  const allOutlets = (await getActiveOutlets(companyId)).map((outlet) => ({ id: outlet.id, name: outlet.name }));
  if (allOutlets.length === 0) {
    return (
      <main className="flex flex-col gap-2 p-6">
        <h1 className="font-heading text-xl font-bold">Inventory</h1>
        <p className="text-sm text-muted-foreground">Create an outlet first (Setup tab), then add inventory items.</p>
      </main>
    );
  }

  const params = await searchParams;
  const requestedOutletId = Number(params.outlet);
  const outletScoped = session.user.role === "Waiter" || session.user.role === "Kitchen";
  let warehouseId: number;
  if (outletScoped && session.user.warehouseId) {
    warehouseId = session.user.warehouseId;
  } else if (Number.isInteger(requestedOutletId) && allOutlets.some((o) => o.id === requestedOutletId)) {
    warehouseId = requestedOutletId;
  } else {
    warehouseId = allOutlets[0].id;
  }

  const [items, stockRows, movementRows, receiptRows, receiptLineRows, takeRows, recipeRows, menuItemRows, vendorRows, accountRows] =
    await Promise.all([
      db.select().from(inventoryItems).where(eq(inventoryItems.companyId, companyId)).orderBy(inventoryItems.sku),
      db
        .select()
        .from(inventoryStock)
        .where(and(eq(inventoryStock.warehouseId, warehouseId))),
      db
        .select({
          id: inventoryMovements.id,
          movementType: inventoryMovements.movementType,
          quantity: inventoryMovements.quantity,
          unitCostCents: inventoryMovements.unitCostCents,
          totalCostCents: inventoryMovements.totalCostCents,
          memo: inventoryMovements.memo,
          referenceType: inventoryMovements.referenceType,
          createdAt: inventoryMovements.createdAt,
          itemName: inventoryItems.name,
          sku: inventoryItems.sku,
        })
        .from(inventoryMovements)
        .innerJoin(inventoryItems, eq(inventoryItems.id, inventoryMovements.itemId))
        .where(and(eq(inventoryMovements.companyId, companyId), eq(inventoryMovements.warehouseId, warehouseId)))
        .orderBy(desc(inventoryMovements.id))
        .limit(80),
      db
        .select({ id: posStockReceipts.id, memo: posStockReceipts.memo, totalCents: posStockReceipts.totalCents, createdAt: posStockReceipts.createdAt })
        .from(posStockReceipts)
        .where(and(eq(posStockReceipts.companyId, companyId), eq(posStockReceipts.warehouseId, warehouseId)))
        .orderBy(desc(posStockReceipts.id))
        .limit(10),
      db
        .select({ receiptId: posStockReceiptLines.receiptId, lines: sql<number>`count(*)` })
        .from(posStockReceiptLines)
        .innerJoin(posStockReceipts, eq(posStockReceipts.id, posStockReceiptLines.receiptId))
        .where(and(eq(posStockReceipts.companyId, companyId), eq(posStockReceipts.warehouseId, warehouseId)))
        .groupBy(posStockReceiptLines.receiptId),
      db
        .select({ id: posStockTakes.id, memo: posStockTakes.memo, netVarianceCents: posStockTakes.netVarianceCents, createdAt: posStockTakes.createdAt })
        .from(posStockTakes)
        .where(and(eq(posStockTakes.companyId, companyId), eq(posStockTakes.warehouseId, warehouseId)))
        .orderBy(desc(posStockTakes.id))
        .limit(10),
      db
        .select({
          menuItemId: posRecipeLines.menuItemId,
          inventoryItemId: posRecipeLines.inventoryItemId,
          quantity: posRecipeLines.quantity,
          menuItemName: posMenuItems.name,
          itemName: inventoryItems.name,
          unit: inventoryItems.unit,
        })
        .from(posRecipeLines)
        .innerJoin(posMenuItems, eq(posMenuItems.id, posRecipeLines.menuItemId))
        .innerJoin(inventoryItems, eq(inventoryItems.id, posRecipeLines.inventoryItemId))
        .where(eq(posRecipeLines.companyId, companyId)),
      db
        .select({ id: posMenuItems.id, name: posMenuItems.name, priceCents: posMenuItems.priceCents, isActive: posMenuItems.isActive })
        .from(posMenuItems)
        .where(eq(posMenuItems.companyId, companyId))
        .orderBy(posMenuItems.name),
      db
        .select({ id: vendors.id, name: vendors.name })
        .from(vendors)
        .where(and(eq(vendors.companyId, companyId), eq(vendors.isActive, true)))
        .orderBy(vendors.name),
      db
        .select()
        .from(chartOfAccounts)
        .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.isActive, true)))
        .orderBy(chartOfAccounts.code),
    ]);

  const stockByItemId = new Map(stockRows.map((row) => [row.itemId, row]));
  const receiptLineCount = new Map(receiptLineRows.map((row) => [row.receiptId, Number(row.lines)]));

  const recipeByMenuItem = new Map<number, typeof recipeRows>();
  for (const recipe of recipeRows) {
    const list = recipeByMenuItem.get(recipe.menuItemId) ?? [];
    list.push(recipe);
    recipeByMenuItem.set(recipe.menuItemId, list);
  }

  const menuRows = menuItemRows.map((item) => {
    const recipe = recipeByMenuItem.get(item.id) ?? [];
    const costCents = recipe.reduce((sum, line) => {
      const stock = stockByItemId.get(line.inventoryItemId);
      return sum + line.quantity * (stock?.averageCostCents ?? 0);
    }, 0);
    const marginCents = item.priceCents - costCents;
    return {
      id: item.id,
      name: item.name,
      priceCents: item.priceCents,
      costCents,
      marginCents,
      marginPercent: item.priceCents > 0 ? Math.round((marginCents / item.priceCents) * 100) : 0,
      hasRecipe: recipe.length > 0,
      recipe: recipe.map((line) => ({ inventoryItemId: line.inventoryItemId, quantity: line.quantity })),
    };
  });

  const accounts = accountRows.map((account) => ({
    id: account.id,
    code: account.code,
    nameEn: account.nameEn,
    accountType: account.accountType as "Asset" | "Liability" | "Equity" | "Revenue" | "Expense",
  }));

  return (
    <main className="flex flex-col gap-4">
      <InventoryWorkspace
        outlets={allOutlets}
        warehouseId={warehouseId}
        items={items.map((item) => ({
          id: item.id,
          sku: item.sku,
          name: item.name,
          unit: item.unit,
          category: item.category,
          parLevel: item.parLevel,
          reorderQuantity: item.reorderQuantity,
          isActive: item.isActive,
          inventoryAccountId: item.inventoryAccountId,
          cogsAccountId: item.cogsAccountId,
          quantityOnHand: stockByItemId.get(item.id)?.quantityOnHand ?? 0,
          averageCostCents: stockByItemId.get(item.id)?.averageCostCents ?? 0,
          valueCents: (stockByItemId.get(item.id)?.quantityOnHand ?? 0) * (stockByItemId.get(item.id)?.averageCostCents ?? 0),
        }))}
        menuItems={menuRows}
        receipts={receiptRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString(), lineCount: receiptLineCount.get(row.id) ?? 0 }))}
        takes={takeRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))}
        movements={movementRows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))}
        vendors={vendorRows}
        accounts={accounts}
        defaultInventoryAccountId={accountRows.find((a) => a.code === "1105" && a.accountType === "Asset")?.id ?? null}
        defaultCogsAccountId={accountRows.find((a) => a.code === "5101" && a.accountType === "Expense")?.id ?? null}
      />
    </main>
  );
}
