import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import {
  inventoryItems,
  inventoryMovements,
  inventoryStock,
  posCategories,
  posDayCloses,
  posMenuItems,
  posOrderLines,
  posOrders,
  posRecipeLines,
  posStockReceiptLines,
  posStockReceipts,
  posStockTakeLines,
  posStockTakes,
} from "@nalara/db/schema";

/** Business-day boundaries are Asia/Bangkok, independent of the Worker's UTC clock. */
export const BUSINESS_TIME_ZONE = "Asia/Bangkok";

export function todayInBusinessTimeZone(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE }).format(new Date());
}

export function dayRange(businessDate: string): { start: Date; end: Date } {
  const start = new Date(`${businessDate}T00:00:00+07:00`);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

export function rangeStart(days: number): Date {
  const today = todayInBusinessTimeZone();
  const { start } = dayRange(today);
  return new Date(start.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
}

function number(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export type DaySummary = {
  businessDate: string;
  orderCount: number;
  salesCents: number;
  cashSalesCents: number;
  cardSalesCents: number;
  qrisSalesCents: number;
  otherSalesCents: number;
  discountCents: number;
  ppnCents: number;
  cogsCents: number;
  stockVarianceCents: number;
};

/** Snapshot of one outlet's completed sales for a business date. */
export async function getDaySummary(companyId: number, warehouseId: number, businessDate: string): Promise<DaySummary> {
  const { start, end } = dayRange(businessDate);

  const orders = await db
    .select({
      totalCents: posOrders.totalCents,
      discountCents: posOrders.discountCents,
      ppnCents: posOrders.ppnCents,
      paymentMethod: posOrders.paymentMethod,
    })
    .from(posOrders)
    .where(
      and(
        eq(posOrders.companyId, companyId),
        eq(posOrders.warehouseId, warehouseId),
        eq(posOrders.status, "Completed"),
        eq(posOrders.isImported, false),
        gte(posOrders.closedAt, start),
        lt(posOrders.closedAt, end),
      ),
    );

  let salesCents = 0;
  let cashSalesCents = 0;
  let cardSalesCents = 0;
  let qrisSalesCents = 0;
  let otherSalesCents = 0;
  let discountCents = 0;
  let ppnCents = 0;
  for (const order of orders) {
    salesCents += number(order.totalCents);
    discountCents += number(order.discountCents);
    ppnCents += number(order.ppnCents);
    if (order.paymentMethod === "Cash") cashSalesCents += number(order.totalCents);
    else if (order.paymentMethod === "Card") cardSalesCents += number(order.totalCents);
    else if (order.paymentMethod === "QRIS") qrisSalesCents += number(order.totalCents);
    else otherSalesCents += number(order.totalCents);
  }

  const [cogsRow] = await db
    .select({ total: sql<number>`coalesce(sum(${inventoryMovements.totalCostCents}), 0)` })
    .from(inventoryMovements)
    .where(
      and(
        eq(inventoryMovements.companyId, companyId),
        eq(inventoryMovements.warehouseId, warehouseId),
        eq(inventoryMovements.movementType, "Issue"),
        eq(inventoryMovements.referenceType, "invoice"),
        gte(inventoryMovements.createdAt, start),
        lt(inventoryMovements.createdAt, end),
      ),
    );

  const [varianceRow] = await db
    .select({ total: sql<number>`coalesce(sum(${posStockTakes.netVarianceCents}), 0)` })
    .from(posStockTakes)
    .where(
      and(
        eq(posStockTakes.companyId, companyId),
        eq(posStockTakes.warehouseId, warehouseId),
        gte(posStockTakes.createdAt, start),
        lt(posStockTakes.createdAt, end),
      ),
    );

  return {
    businessDate,
    orderCount: orders.length,
    salesCents,
    cashSalesCents,
    cardSalesCents,
    qrisSalesCents,
    otherSalesCents,
    discountCents,
    ppnCents,
    cogsCents: number(cogsRow?.total),
    stockVarianceCents: number(varianceRow?.total),
  };
}

export async function getDayClose(companyId: number, warehouseId: number, businessDate: string) {
  const [close] = await db
    .select()
    .from(posDayCloses)
    .where(
      and(
        eq(posDayCloses.companyId, companyId),
        eq(posDayCloses.warehouseId, warehouseId),
        eq(posDayCloses.businessDate, businessDate),
      ),
    )
    .limit(1);
  return close ?? null;
}

export async function listRecentDayCloses(companyId: number, warehouseId: number, limit = 10) {
  return db
    .select()
    .from(posDayCloses)
    .where(and(eq(posDayCloses.companyId, companyId), eq(posDayCloses.warehouseId, warehouseId)))
    .orderBy(sql`${posDayCloses.businessDate} desc`)
    .limit(limit);
}

export type ManagerOverview = {
  days: number;
  revenueCents: number;
  orderCount: number;
  avgTicketCents: number;
  cogsCents: number;
  grossProfitCents: number;
  discountCents: number;
  ppnCents: number;
  covers: number;
  daily: { day: string; salesCents: number; cogsCents: number; orderCount: number }[];
  paymentMix: { method: string; totalCents: number; orderCount: number }[];
  topItems: { name: string; quantity: number; revenueCents: number }[];
  lowStock: { id: number; sku: string; name: string; unit: string; quantityOnHand: number; parLevel: number }[];
  openTabs: { count: number; totalCents: number };
  recentCloses: (typeof posDayCloses.$inferSelect)[];
};

export async function getManagerOverview(
  companyId: number,
  warehouseId: number,
  days: number,
  options?: { includeRecentCloses?: boolean },
): Promise<ManagerOverview> {
  const start = rangeStart(days);
  const dayExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM-DD')`;

  const ordersInRange = and(
    eq(posOrders.companyId, companyId),
    eq(posOrders.warehouseId, warehouseId),
    eq(posOrders.status, "Completed"),
    eq(posOrders.isImported, false),
    gte(posOrders.closedAt, start),
  );

  const cogsDayExpr = sql<string>`to_char(${inventoryMovements.createdAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM-DD')`;

  // All report queries are independent — run them in one parallel batch so the
  // dashboard does not pay 8 sequential Supabase round trips.
  const [dailyRows, cogsRows, paymentRows, topRows, totalsRow, lowStockRows, openRows, recentCloses] = await Promise.all([
    db
      .select({
        day: dayExpr,
        salesCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        orderCount: sql<number>`count(*)`,
      })
      .from(posOrders)
      .where(ordersInRange)
      .groupBy(dayExpr)
      .orderBy(dayExpr),
    db
      .select({ day: cogsDayExpr, cogsCents: sql<number>`coalesce(sum(${inventoryMovements.totalCostCents}), 0)` })
      .from(inventoryMovements)
      .where(
        and(
          eq(inventoryMovements.companyId, companyId),
          eq(inventoryMovements.warehouseId, warehouseId),
          eq(inventoryMovements.movementType, "Issue"),
          eq(inventoryMovements.referenceType, "invoice"),
          gte(inventoryMovements.createdAt, start),
        ),
      )
      .groupBy(cogsDayExpr),
    db
      .select({
        method: sql<string>`coalesce(${posOrders.paymentMethod}, 'Other')`,
        totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        orderCount: sql<number>`count(*)`,
      })
      .from(posOrders)
      .where(ordersInRange)
      .groupBy(sql`coalesce(${posOrders.paymentMethod}, 'Other')`),
    db
      .select({
        name: posOrderLines.description,
        quantity: sql<number>`coalesce(sum(${posOrderLines.quantity}), 0)`,
        revenueCents: sql<number>`coalesce(sum(${posOrderLines.amountCents}), 0)`,
      })
      .from(posOrderLines)
      .innerJoin(posOrders, eq(posOrders.id, posOrderLines.orderId))
      .where(ordersInRange)
      .groupBy(posOrderLines.description)
      .orderBy(sql`coalesce(sum(${posOrderLines.amountCents}), 0) desc`)
      .limit(8),
    db
      .select({
        revenueCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        orderCount: sql<number>`count(*)`,
        discountCents: sql<number>`coalesce(sum(${posOrders.discountCents}), 0)`,
        ppnCents: sql<number>`coalesce(sum(${posOrders.ppnCents}), 0)`,
        covers: sql<number>`coalesce(sum(${posOrders.covers}), 0)`,
      })
      .from(posOrders)
      .where(ordersInRange),
    db
      .select({
        id: inventoryItems.id,
        sku: inventoryItems.sku,
        name: inventoryItems.name,
        unit: inventoryItems.unit,
        quantityOnHand: sql<number>`coalesce(${inventoryStock.quantityOnHand}, 0)`,
        parLevel: inventoryItems.parLevel,
      })
      .from(inventoryItems)
      .leftJoin(inventoryStock, and(eq(inventoryStock.itemId, inventoryItems.id), eq(inventoryStock.warehouseId, warehouseId)))
      .where(and(eq(inventoryItems.companyId, companyId), eq(inventoryItems.isActive, true), sql`${inventoryItems.parLevel} > 0`))
      .orderBy(sql`(coalesce(${inventoryStock.quantityOnHand}, 0) - ${inventoryItems.parLevel}) asc`)
      .limit(10),
    db
      .select({
        count: sql<number>`count(*)`,
        totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
      })
      .from(posOrders)
      .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, warehouseId), eq(posOrders.status, "Open"))),
    options?.includeRecentCloses === false ? Promise.resolve([]) : listRecentDayCloses(companyId, warehouseId, 5),
  ]);

  const cogsByDay = new Map(cogsRows.map((row) => [row.day, number(row.cogsCents)]));
  const daily = dailyRows.map((row) => ({
    day: row.day,
    salesCents: number(row.salesCents),
    orderCount: number(row.orderCount),
    cogsCents: cogsByDay.get(row.day) ?? 0,
  }));

  const totals = totalsRow[0] ?? { revenueCents: 0, orderCount: 0, discountCents: 0, ppnCents: 0, covers: 0 };
  const revenueCents = number(totals.revenueCents);
  const orderCount = number(totals.orderCount);
  const cogsCents = daily.reduce((sum, row) => sum + row.cogsCents, 0);

  const lowStock = lowStockRows
    .map((row) => ({ ...row, quantityOnHand: number(row.quantityOnHand), parLevel: number(row.parLevel) }))
    .filter((row) => row.quantityOnHand < row.parLevel);
  const openRow = openRows[0];

  return {
    days,
    revenueCents,
    orderCount,
    avgTicketCents: orderCount > 0 ? Math.round(revenueCents / orderCount) : 0,
    cogsCents,
    grossProfitCents: revenueCents - cogsCents,
    discountCents: number(totals.discountCents),
    ppnCents: number(totals.ppnCents),
    covers: number(totals.covers),
    daily,
    paymentMix: paymentRows.map((row) => ({ method: row.method, totalCents: number(row.totalCents), orderCount: number(row.orderCount) })),
    topItems: topRows.map((row) => ({ name: row.name, quantity: number(row.quantity), revenueCents: number(row.revenueCents) })),
    lowStock,
    openTabs: { count: number(openRow?.count), totalCents: number(openRow?.totalCents) },
    recentCloses,
  };
}

/** Used by the closing action to make sure the day's orders are all loaded. */
export async function getCompletedOrderIds(companyId: number, warehouseId: number, businessDate: string): Promise<number[]> {
  const { start, end } = dayRange(businessDate);
  const rows = await db
    .select({ id: posOrders.id })
    .from(posOrders)
    .where(
      and(
        eq(posOrders.companyId, companyId),
        eq(posOrders.warehouseId, warehouseId),
        eq(posOrders.status, "Completed"),
        gte(posOrders.closedAt, start),
        lt(posOrders.closedAt, end),
      ),
    );
  return rows.map((row) => row.id);
}

// ---------- P3 operational reports ----------

export type SalesGroup = "day" | "category" | "item" | "payment";

export type SalesReportRow = {
  key: string;
  label: string;
  quantity: number;
  revenueCents: number;
  orderCount: number;
};

export async function getSalesReport(companyId: number, warehouseId: number, days: number, groupBy: SalesGroup): Promise<SalesReportRow[]> {
  const start = rangeStart(days);
  const whereCompleted = and(
    eq(posOrders.companyId, companyId),
    eq(posOrders.warehouseId, warehouseId),
    eq(posOrders.status, "Completed"),
    gte(posOrders.closedAt, start),
  );

  if (groupBy === "payment") {
    const rows = await db
      .select({
        key: sql<string>`coalesce(${posOrders.paymentMethod}, 'Other')`,
        revenueCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        orderCount: sql<number>`count(*)`,
      })
      .from(posOrders)
      .where(whereCompleted)
      .groupBy(sql`coalesce(${posOrders.paymentMethod}, 'Other')`)
      .orderBy(sql`coalesce(sum(${posOrders.totalCents}), 0) desc`);
    return rows.map((row) => ({ key: row.key, label: row.key, quantity: 0, revenueCents: number(row.revenueCents), orderCount: number(row.orderCount) }));
  }

  if (groupBy === "day") {
    const dayExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM-DD')`;
    const rows = await db
      .select({
        day: dayExpr,
        revenueCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        orderCount: sql<number>`count(*)`,
      })
      .from(posOrders)
      .where(whereCompleted)
      .groupBy(dayExpr)
      .orderBy(dayExpr);
    return rows.map((row) => ({ key: row.day, label: row.day, quantity: 0, revenueCents: number(row.revenueCents), orderCount: number(row.orderCount) }));
  }

  const lineJoin = db
    .select({
      key: groupBy === "category" ? sql<string>`coalesce(${posCategories.name}, 'Uncategorised')` : posOrderLines.description,
      quantity: sql<number>`coalesce(sum(${posOrderLines.quantity}), 0)`,
      revenueCents: sql<number>`coalesce(sum(${posOrderLines.amountCents}), 0)`,
    })
    .from(posOrderLines)
    .innerJoin(posOrders, eq(posOrders.id, posOrderLines.orderId))
    .leftJoin(posMenuItems, eq(posMenuItems.id, posOrderLines.menuItemId))
    .leftJoin(posCategories, eq(posCategories.id, posMenuItems.categoryId))
    .where(whereCompleted)
    .groupBy(groupBy === "category" ? sql`coalesce(${posCategories.name}, 'Uncategorised')` : posOrderLines.description)
    .orderBy(sql`coalesce(sum(${posOrderLines.amountCents}), 0) desc`);
  const rows = await lineJoin;
  return rows.map((row) => ({ key: row.key, label: row.key, quantity: number(row.quantity), revenueCents: number(row.revenueCents), orderCount: 0 }));
}

export type MarginReportRow = {
  menuItemId: number;
  name: string;
  quantity: number;
  revenueCents: number;
  costCents: number;
  marginCents: number;
  marginPercent: number;
  hasRecipe: boolean;
};

export async function getMarginReport(companyId: number, warehouseId: number, days: number): Promise<MarginReportRow[]> {
  const start = rangeStart(days);
  const soldRows = await db
    .select({
      menuItemId: posOrderLines.menuItemId,
      name: posOrderLines.description,
      quantity: sql<number>`coalesce(sum(${posOrderLines.quantity}), 0)`,
      revenueCents: sql<number>`coalesce(sum(${posOrderLines.amountCents}), 0)`,
    })
    .from(posOrderLines)
    .innerJoin(posOrders, eq(posOrders.id, posOrderLines.orderId))
    .where(
      and(
        eq(posOrders.companyId, companyId),
        eq(posOrders.warehouseId, warehouseId),
        eq(posOrders.status, "Completed"),
        eq(posOrders.isImported, false),
        gte(posOrders.closedAt, start),
      ),
    )
    .groupBy(posOrderLines.menuItemId, posOrderLines.description)
    .orderBy(sql`coalesce(sum(${posOrderLines.amountCents}), 0) desc`);

  const [recipeRows, stockRows] = await Promise.all([
    db
      .select({ menuItemId: posRecipeLines.menuItemId, inventoryItemId: posRecipeLines.inventoryItemId, quantity: posRecipeLines.quantity })
      .from(posRecipeLines)
      .where(eq(posRecipeLines.companyId, companyId)),
    db
      .select({ itemId: inventoryStock.itemId, averageCostCents: inventoryStock.averageCostCents })
      .from(inventoryStock)
      .where(eq(inventoryStock.warehouseId, warehouseId)),
  ]);
  const costByItem = new Map(stockRows.map((row) => [row.itemId, number(row.averageCostCents)]));
  const recipeByMenu = new Map<number, { inventoryItemId: number; quantity: number }[]>();
  for (const line of recipeRows) {
    const list = recipeByMenu.get(line.menuItemId) ?? [];
    list.push({ inventoryItemId: line.inventoryItemId, quantity: line.quantity });
    recipeByMenu.set(line.menuItemId, list);
  }

  return soldRows.map((row) => {
    const recipe = recipeByMenu.get(row.menuItemId) ?? [];
    const unitCostCents = recipe.reduce((sum, ingredient) => sum + ingredient.quantity * (costByItem.get(ingredient.inventoryItemId) ?? 0), 0);
    const quantity = number(row.quantity);
    const revenueCents = number(row.revenueCents);
    const costCents = unitCostCents * quantity;
    const marginCents = revenueCents - costCents;
    return {
      menuItemId: row.menuItemId,
      name: row.name,
      quantity,
      revenueCents,
      costCents,
      marginCents,
      marginPercent: revenueCents > 0 ? Math.round((marginCents / revenueCents) * 100) : 0,
      hasRecipe: recipe.length > 0,
    };
  });
}

export type StockVarianceReport = {
  takes: {
    id: number;
    businessDateLabel: string;
    memo: string | null;
    netVarianceCents: number;
    createdAt: string;
    lines: { id: number; sku: string; name: string; unit: string; expectedQuantity: number; countedQuantity: number; varianceQuantity: number; varianceCents: number }[];
  }[];
};

export async function getStockVarianceReport(companyId: number, warehouseId: number, limit = 15): Promise<StockVarianceReport> {
  const takes = await db
    .select()
    .from(posStockTakes)
    .where(and(eq(posStockTakes.companyId, companyId), eq(posStockTakes.warehouseId, warehouseId)))
    .orderBy(sql`${posStockTakes.id} desc`)
    .limit(limit);
  if (takes.length === 0) return { takes: [] };
  const lines = await db
    .select({
      id: posStockTakeLines.id,
      takeId: posStockTakeLines.takeId,
      sku: inventoryItems.sku,
      name: inventoryItems.name,
      unit: inventoryItems.unit,
      expectedQuantity: posStockTakeLines.expectedQuantity,
      countedQuantity: posStockTakeLines.countedQuantity,
      varianceQuantity: posStockTakeLines.varianceQuantity,
      varianceCents: posStockTakeLines.varianceCents,
    })
    .from(posStockTakeLines)
    .innerJoin(inventoryItems, eq(inventoryItems.id, posStockTakeLines.inventoryItemId))
    .where(inArray(posStockTakeLines.takeId, takes.map((take) => take.id)));
  return {
    takes: takes.map((take) => ({
      id: take.id,
      businessDateLabel: new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE }).format(take.createdAt),
      memo: take.memo,
      netVarianceCents: number(take.netVarianceCents),
      createdAt: take.createdAt.toISOString(),
      lines: lines
        .filter((line) => line.takeId === take.id)
        .map((line) => ({
          id: line.id,
          sku: line.sku,
          name: line.name,
          unit: line.unit,
          expectedQuantity: line.expectedQuantity,
          countedQuantity: line.countedQuantity,
          varianceQuantity: line.varianceQuantity,
          varianceCents: number(line.varianceCents),
        })),
    })),
  };
}

export type ReceivingReport = {
  receipts: {
    id: number;
    label: string;
    memo: string | null;
    totalCents: number;
    createdAt: string;
    lines: { id: number; sku: string; name: string; unit: string; quantity: number; unitCostCents: number; totalCostCents: number }[];
  }[];
};

export async function getReceivingReport(companyId: number, warehouseId: number, limit = 15): Promise<ReceivingReport> {
  const receipts = await db
    .select()
    .from(posStockReceipts)
    .where(and(eq(posStockReceipts.companyId, companyId), eq(posStockReceipts.warehouseId, warehouseId)))
    .orderBy(sql`${posStockReceipts.id} desc`)
    .limit(limit);
  if (receipts.length === 0) return { receipts: [] };
  const lines = await db
    .select({
      id: posStockReceiptLines.id,
      receiptId: posStockReceiptLines.receiptId,
      sku: inventoryItems.sku,
      name: inventoryItems.name,
      unit: inventoryItems.unit,
      quantity: posStockReceiptLines.quantity,
      unitCostCents: posStockReceiptLines.unitCostCents,
      totalCostCents: posStockReceiptLines.totalCostCents,
    })
    .from(posStockReceiptLines)
    .innerJoin(inventoryItems, eq(inventoryItems.id, posStockReceiptLines.inventoryItemId))
    .where(inArray(posStockReceiptLines.receiptId, receipts.map((receipt) => receipt.id)));
  return {
    receipts: receipts.map((receipt) => ({
      id: receipt.id,
      label: receipt.memo || `#${receipt.id}`,
      memo: receipt.memo,
      totalCents: number(receipt.totalCents),
      createdAt: receipt.createdAt.toISOString(),
      lines: lines
        .filter((line) => line.receiptId === receipt.id)
        .map((line) => ({
          id: line.id,
          sku: line.sku,
          name: line.name,
          unit: line.unit,
          quantity: line.quantity,
          unitCostCents: number(line.unitCostCents),
          totalCostCents: number(line.totalCostCents),
        })),
    })),
  };
}

