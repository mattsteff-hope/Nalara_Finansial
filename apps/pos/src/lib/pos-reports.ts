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

  // All three aggregates are independent: run them together and let Postgres
  // sum in one pass instead of streaming every order row into the Worker.
  const [ordersRows, cogsRows, varianceRows] = await Promise.all([
    db
      .select({
        orderCount: sql<number>`count(*)`,
        salesCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        cashSalesCents: sql<number>`coalesce(sum(${posOrders.totalCents}) filter (where ${posOrders.paymentMethod} = 'Cash'), 0)`,
        cardSalesCents: sql<number>`coalesce(sum(${posOrders.totalCents}) filter (where ${posOrders.paymentMethod} = 'Card'), 0)`,
        qrisSalesCents: sql<number>`coalesce(sum(${posOrders.totalCents}) filter (where ${posOrders.paymentMethod} = 'QRIS'), 0)`,
        otherSalesCents: sql<number>`coalesce(sum(${posOrders.totalCents}) filter (where ${posOrders.paymentMethod} is null or ${posOrders.paymentMethod} not in ('Cash','Card','QRIS')), 0)`,
        discountCents: sql<number>`coalesce(sum(${posOrders.discountCents}), 0)`,
        ppnCents: sql<number>`coalesce(sum(${posOrders.ppnCents}), 0)`,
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
      ),
    db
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
      ),
    db
      .select({ total: sql<number>`coalesce(sum(${posStockTakes.netVarianceCents}), 0)` })
      .from(posStockTakes)
      .where(
        and(
          eq(posStockTakes.companyId, companyId),
          eq(posStockTakes.warehouseId, warehouseId),
          gte(posStockTakes.createdAt, start),
          lt(posStockTakes.createdAt, end),
        ),
      ),
  ]);
  const ordersRow = ordersRows[0];

  return {
    businessDate,
    orderCount: number(ordersRow?.orderCount),
    salesCents: number(ordersRow?.salesCents),
    cashSalesCents: number(ordersRow?.cashSalesCents),
    cardSalesCents: number(ordersRow?.cardSalesCents),
    qrisSalesCents: number(ordersRow?.qrisSalesCents),
    otherSalesCents: number(ordersRow?.otherSalesCents),
    discountCents: number(ordersRow?.discountCents),
    ppnCents: number(ordersRow?.ppnCents),
    cogsCents: number(cogsRows[0]?.total),
    stockVarianceCents: number(varianceRows[0]?.total),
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
  // Sold items, recipes and stock costs are independent — load all three in one
  // parallel batch instead of waiting for the sales query first.
  const [soldRows, recipeRows, stockRows] = await Promise.all([
    db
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
      .orderBy(sql`coalesce(sum(${posOrderLines.amountCents}), 0) desc`),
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
  const recentTakeIds = db
    .select({ id: posStockTakes.id })
    .from(posStockTakes)
    .where(and(eq(posStockTakes.companyId, companyId), eq(posStockTakes.warehouseId, warehouseId)))
    .orderBy(sql`${posStockTakes.id} desc`)
    .limit(limit);
  const rows = await db
    .select({
      takeId: posStockTakes.id,
      memo: posStockTakes.memo,
      netVarianceCents: posStockTakes.netVarianceCents,
      createdAt: posStockTakes.createdAt,
      id: posStockTakeLines.id,
      sku: inventoryItems.sku,
      name: inventoryItems.name,
      unit: inventoryItems.unit,
      expectedQuantity: posStockTakeLines.expectedQuantity,
      countedQuantity: posStockTakeLines.countedQuantity,
      varianceQuantity: posStockTakeLines.varianceQuantity,
      varianceCents: posStockTakeLines.varianceCents,
    })
    .from(posStockTakes)
    .leftJoin(posStockTakeLines, eq(posStockTakeLines.takeId, posStockTakes.id))
    .leftJoin(inventoryItems, eq(inventoryItems.id, posStockTakeLines.inventoryItemId))
    .where(inArray(posStockTakes.id, recentTakeIds))
    .orderBy(sql`${posStockTakes.id} desc`);

  type TakeRow = StockVarianceReport["takes"][number];
  const byId = new Map<number, TakeRow>();
  for (const row of rows) {
    let take = byId.get(row.takeId);
    if (!take) {
      take = {
        id: row.takeId,
        businessDateLabel: new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE }).format(row.createdAt),
        memo: row.memo,
        netVarianceCents: number(row.netVarianceCents),
        createdAt: row.createdAt.toISOString(),
        lines: [],
      };
      byId.set(row.takeId, take);
    }
    if (row.id !== null) {
      take.lines.push({
        id: row.id,
        sku: row.sku ?? "",
        name: row.name ?? "",
        unit: row.unit ?? "",
        expectedQuantity: row.expectedQuantity ?? 0,
        countedQuantity: row.countedQuantity ?? 0,
        varianceQuantity: row.varianceQuantity ?? 0,
        varianceCents: number(row.varianceCents),
      });
    }
  }
  return { takes: [...byId.values()] };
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
  const recentReceiptIds = db
    .select({ id: posStockReceipts.id })
    .from(posStockReceipts)
    .where(and(eq(posStockReceipts.companyId, companyId), eq(posStockReceipts.warehouseId, warehouseId)))
    .orderBy(sql`${posStockReceipts.id} desc`)
    .limit(limit);
  const rows = await db
    .select({
      receiptId: posStockReceipts.id,
      memo: posStockReceipts.memo,
      totalCents: posStockReceipts.totalCents,
      createdAt: posStockReceipts.createdAt,
      id: posStockReceiptLines.id,
      sku: inventoryItems.sku,
      name: inventoryItems.name,
      unit: inventoryItems.unit,
      quantity: posStockReceiptLines.quantity,
      unitCostCents: posStockReceiptLines.unitCostCents,
      totalCostCents: posStockReceiptLines.totalCostCents,
    })
    .from(posStockReceipts)
    .leftJoin(posStockReceiptLines, eq(posStockReceiptLines.receiptId, posStockReceipts.id))
    .leftJoin(inventoryItems, eq(inventoryItems.id, posStockReceiptLines.inventoryItemId))
    .where(inArray(posStockReceipts.id, recentReceiptIds))
    .orderBy(sql`${posStockReceipts.id} desc`);

  type ReceiptRow = ReceivingReport["receipts"][number];
  const byId = new Map<number, ReceiptRow>();
  for (const row of rows) {
    let receipt = byId.get(row.receiptId);
    if (!receipt) {
      receipt = {
        id: row.receiptId,
        label: row.memo || `#${row.receiptId}`,
        memo: row.memo,
        totalCents: number(row.totalCents),
        createdAt: row.createdAt.toISOString(),
        lines: [],
      };
      byId.set(row.receiptId, receipt);
    }
    if (row.id !== null) {
      receipt.lines.push({
        id: row.id,
        sku: row.sku ?? "",
        name: row.name ?? "",
        unit: row.unit ?? "",
        quantity: row.quantity ?? 0,
        unitCostCents: number(row.unitCostCents),
        totalCostCents: number(row.totalCostCents),
      });
    }
  }
  return { receipts: [...byId.values()] };
}
