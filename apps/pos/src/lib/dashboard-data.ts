import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import { inventoryItems, inventoryStock, inventoryMovements, posCategories, posMenuItems, posOrderLines, posOrders, posShifts } from "@nalara/db/schema";
import { getDayClose, rangeStart, todayInBusinessTimeZone } from "@/lib/pos-reports";
import { edgeGet, edgeSet } from "@/lib/edge-cache";

const BUSINESS_TIME_ZONE = "Asia/Jakarta";
const DASHBOARD_CACHE_TTL_MS = 20_000;

export type DashboardSource = "all" | "native" | "imported";

export type DashboardData = {
  source: DashboardSource;
  sourceLabel: string;
  todayStr: string;
  financialsAvailable: boolean;
  overview: {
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
  };
  todayClose: Awaited<ReturnType<typeof getDayClose>>;
  shift: { openedByName?: string | null } | undefined;
  shiftCount: { n: number } | undefined;
  hourly: { hour: number; totalCents: number; orderCount: number }[];
  peakHour: { hour: number; totalCents: number; orderCount: number };
  categoryRows: { name: string; totalCents: number; quantity: number }[];
  importedRow: { count: number; totalCents: number; lastDate: string } | undefined;
  stockRow: { items: number; qty: number } | undefined;
  importedMonthly: { month: string; totalCents: number; orderCount: number }[];
  maxImportedMonth: number;
  importedTopRows: { name: string; quantity: number; revenueCents: number }[];
  totalCovers: number;
  avgPerCoverCents: number;
  lowStockCount: number;
  marginPct: number;
  maxDaily: number;
  maxHour: number;
  maxCategory: number;
  todaySalesCents: number;
  wowDelta: number | null;
  weekdayLabel: string;
};

const cache = new Map<string, { at: number; data: DashboardData }>();

/**
 * Everything the owner dashboard needs, in parallel batches and cached in-process
 * for 20 seconds. The dashboard supports a data source:
 *   - "all"      : Recopos historical + native Nalara POS sales (default, so the
 *                  owner sees real performance while Recopos is still the till)
 *   - "native"   : Nalara POS orders only (exact HPP / margin)
 *   - "imported" : Recopos historical orders only (no HPP available)
 * HPP/gross profit are only meaningful for native orders; imported history has no
 * COGS, so the page shows "—" for those cards when no native sales exist.
 */
export async function getDashboardData(companyId: number, outletId: number, days: number, source: DashboardSource = "all"): Promise<DashboardData> {
  const todayStr = todayInBusinessTimeZone();
  const cacheKey = `${companyId}:${outletId}:${days}:${source}:${todayStr}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < DASHBOARD_CACHE_TTL_MS) return cached.data;
  // Shared edge cache (60s) so loads are fast from ANY Worker isolate/colo.
  const edge = await edgeGet<DashboardData>(`dashboard:${cacheKey}`);
  if (edge) {
    cache.set(cacheKey, { at: Date.now(), data: edge });
    return edge;
  }

  const start = rangeStart(days);
  const base = and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outletId), eq(posOrders.status, "Completed"), gte(posOrders.closedAt, start));
  const scope =
    source === "native"
      ? and(base, eq(posOrders.isImported, false))
      : source === "imported"
        ? and(base, eq(posOrders.isImported, true))
        : base;
  const nativeScope = and(base, eq(posOrders.isImported, false));
  const importedScope = and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outletId), eq(posOrders.isImported, true));

  const dayExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM-DD')`;
  const hourExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'HH24')`;
  const cogsDayExpr = sql<string>`to_char(${inventoryMovements.createdAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM-DD')`;

  const [
    totalsRows,
    dailyRows,
    cogsRows,
    paymentRows,
    topRows,
    categoryRows,
    hourlyRows,
    lowStockRows,
    openRows,
    shiftRows,
    shiftCountRows,
    importedRows,
    stockRows,
    nativeTotalsRows,
    todayClose,
  ] = await Promise.all([
    db
      .select({
        revenueCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        orderCount: sql<number>`count(*)`,
        discountCents: sql<number>`coalesce(sum(${posOrders.discountCents}), 0)`,
        ppnCents: sql<number>`coalesce(sum(${posOrders.ppnCents}), 0)`,
        covers: sql<number>`coalesce(sum(${posOrders.covers}), 0)`,
      })
      .from(posOrders)
      .where(scope),
    db
      .select({ day: dayExpr, salesCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`, orderCount: sql<number>`count(*)` })
      .from(posOrders)
      .where(scope)
      .groupBy(dayExpr)
      .orderBy(dayExpr),
    db
      .select({ day: cogsDayExpr, cogsCents: sql<number>`coalesce(sum(${inventoryMovements.totalCostCents}), 0)` })
      .from(inventoryMovements)
      .where(
        and(
          eq(inventoryMovements.companyId, companyId),
          eq(inventoryMovements.warehouseId, outletId),
          eq(inventoryMovements.movementType, "Issue"),
          eq(inventoryMovements.referenceType, "invoice"),
          gte(inventoryMovements.createdAt, start),
        ),
      )
      .groupBy(cogsDayExpr),
    db
      .select({ method: sql<string>`coalesce(${posOrders.paymentMethod}, 'Other')`, totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`, orderCount: sql<number>`count(*)` })
      .from(posOrders)
      .where(scope)
      .groupBy(sql`coalesce(${posOrders.paymentMethod}, 'Other')`),
    db
      .select({
        name: posOrderLines.description,
        quantity: sql<number>`coalesce(sum(${posOrderLines.quantity}), 0)`,
        revenueCents: sql<number>`coalesce(sum(${posOrderLines.amountCents}), 0)`,
      })
      .from(posOrderLines)
      .innerJoin(posOrders, eq(posOrders.id, posOrderLines.orderId))
      .where(scope)
      .groupBy(posOrderLines.description)
      .orderBy(sql`coalesce(sum(${posOrderLines.amountCents}), 0) desc`)
      .limit(8),
    db
      .select({
        name: sql<string>`coalesce(${posCategories.name}, 'Tanpa kategori')`,
        totalCents: sql<number>`coalesce(sum(${posOrderLines.amountCents}), 0)`,
        quantity: sql<number>`coalesce(sum(${posOrderLines.quantity}), 0)`,
      })
      .from(posOrderLines)
      .innerJoin(posOrders, eq(posOrders.id, posOrderLines.orderId))
      .leftJoin(posMenuItems, eq(posMenuItems.id, posOrderLines.menuItemId))
      .leftJoin(posCategories, eq(posCategories.id, posMenuItems.categoryId))
      .where(scope)
      .groupBy(sql`coalesce(${posCategories.name}, 'Tanpa kategori')`)
      .orderBy(sql`coalesce(sum(${posOrderLines.amountCents}), 0) desc`)
      .limit(7),
    db
      .select({ hour: hourExpr, totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`, orderCount: sql<number>`count(*)` })
      .from(posOrders)
      .where(scope)
      .groupBy(hourExpr)
      .orderBy(hourExpr),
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
      .leftJoin(inventoryStock, and(eq(inventoryStock.itemId, inventoryItems.id), eq(inventoryStock.warehouseId, outletId)))
      .where(and(eq(inventoryItems.companyId, companyId), eq(inventoryItems.isActive, true), sql`${inventoryItems.parLevel} > 0`))
      .orderBy(sql`(coalesce(${inventoryStock.quantityOnHand}, 0) - ${inventoryItems.parLevel}) asc`)
      .limit(10),
    db
      .select({ count: sql<number>`count(*)`, totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)` })
      .from(posOrders)
      .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outletId), eq(posOrders.status, "Open"))),
    db
      .select()
      .from(posShifts)
      .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, outletId), eq(posShifts.status, "Open")))
      .limit(1),
    db
      .select({ n: sql<number>`count(*)` })
      .from(posShifts)
      .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, outletId))),
    db
      .select({
        count: sql<number>`count(*)`,
        totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        lastDate: sql<string>`max(${posOrders.closedAt})`,
      })
      .from(posOrders)
      .where(importedScope),
    db
      .select({ items: sql<number>`count(*)`, qty: sql<number>`coalesce(sum(${inventoryStock.quantityOnHand}), 0)` })
      .from(inventoryItems)
      .leftJoin(inventoryStock, and(eq(inventoryStock.itemId, inventoryItems.id), eq(inventoryStock.warehouseId, outletId)))
      .where(and(eq(inventoryItems.companyId, companyId), eq(inventoryItems.isActive, true))),
    db
      .select({
        revenueCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        orderCount: sql<number>`count(*)`,
      })
      .from(posOrders)
      .where(nativeScope),
    getDayClose(companyId, outletId, todayStr),
  ]);

  const importedMonthExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM')`;
  const [importedMonthlyRows, importedTopRows] = await Promise.all([
    db
      .select({ month: importedMonthExpr, totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`, orderCount: sql<number>`count(*)` })
      .from(posOrders)
      .where(importedScope)
      .groupBy(importedMonthExpr)
      .orderBy(sql`${importedMonthExpr} desc`)
      .limit(6),
    db
      .select({
        name: posOrderLines.description,
        quantity: sql<number>`coalesce(sum(${posOrderLines.quantity}), 0)`,
        revenueCents: sql<number>`coalesce(sum(${posOrderLines.amountCents}), 0)`,
      })
      .from(posOrderLines)
      .innerJoin(posOrders, eq(posOrders.id, posOrderLines.orderId))
      .where(importedScope)
      .groupBy(posOrderLines.description)
      .orderBy(sql`coalesce(sum(${posOrderLines.quantity}), 0) desc`)
      .limit(5),
  ]);

  const totals = totalsRows[0] ?? { revenueCents: 0, orderCount: 0, discountCents: 0, ppnCents: 0, covers: 0 };
  const nativeTotals = nativeTotalsRows[0] ?? { revenueCents: 0, orderCount: 0 };
  const nativeRevenueCents = Number(nativeTotals.revenueCents);
  const nativeOrderCount = Number(nativeTotals.orderCount);
  const financialsAvailable = source !== "imported" && nativeOrderCount > 0;
  const cogsByDay = new Map(cogsRows.map((row) => [row.day, Number(row.cogsCents)]));
  const cogsCents = financialsAvailable ? cogsRows.reduce((sum, row) => sum + Number(row.cogsCents), 0) : 0;
  const revenueCents = Number(totals.revenueCents);
  const orderCount = Number(totals.orderCount);

  const daily = dailyRows.map((row) => ({
    day: row.day,
    salesCents: Number(row.salesCents),
    orderCount: Number(row.orderCount),
    cogsCents: financialsAvailable ? cogsByDay.get(row.day) ?? 0 : 0,
  }));

  const lowStock = lowStockRows
    .map((row) => ({ ...row, quantityOnHand: Number(row.quantityOnHand), parLevel: Number(row.parLevel) }))
    .filter((row) => row.quantityOnHand < row.parLevel);

  const importedRow = importedRows[0];
  const stockRow = stockRows[0];
  const shiftCount = shiftCountRows[0];
  const shift = shiftRows[0];
  const openRow = openRows[0];
  const totalCovers = Number(totals.covers ?? 0);
  const avgPerCoverCents = totalCovers > 0 ? Math.round(revenueCents / totalCovers) : 0;

  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const key = String(hour).padStart(2, "0");
    const row = hourlyRows.find((item) => item.hour === key);
    return { hour, totalCents: Number(row?.totalCents ?? 0), orderCount: Number(row?.orderCount ?? 0) };
  });
  const peakHour = hourly.reduce((best, current) => (current.totalCents > best.totalCents ? current : best), hourly[0]);

  const lowStockCount = lowStock.length;
  const marginPct = financialsAvailable && nativeRevenueCents > 0 ? Math.round(((nativeRevenueCents - cogsCents) / nativeRevenueCents) * 100) : 0;
  const maxDaily = Math.max(1, ...daily.map((row) => row.salesCents));
  const maxHour = Math.max(1, ...hourly.map((row) => row.totalCents));
  const maxCategory = Math.max(1, ...categoryRows.map((row) => Number(row.totalCents)));

  const importedMonthly = importedMonthlyRows.slice().reverse().map((row) => ({ month: row.month, totalCents: Number(row.totalCents), orderCount: Number(row.orderCount) }));
  const maxImportedMonth = Math.max(1, ...importedMonthly.map((row) => row.totalCents));

  const weekdayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const [todayY, todayM, todayD] = todayStr.split("-").map(Number);
  const todayDate = new Date(Date.UTC(todayY, todayM - 1, todayD));
  const lastWeekDate = new Date(todayDate.getTime() - 7 * 24 * 60 * 60 * 1000);
  const lastWeekKey = lastWeekDate.toISOString().slice(0, 10);
  const lastWeekRevenue = daily.find((row) => row.day === lastWeekKey)?.salesCents ?? 0;
  const todayRevenue = daily.find((row) => row.day === todayStr)?.salesCents ?? 0;
  const wowDelta = lastWeekRevenue > 0 ? Math.round(((todayRevenue - lastWeekRevenue) / lastWeekRevenue) * 100) : null;
  const todaySalesCents = todayRevenue;

  const data: DashboardData = {
    source,
    sourceLabel: source === "all" ? "Recopos + Nalara POS" : source === "imported" ? "Recopos (histori)" : "Nalara POS (native)",
    todayStr,
    financialsAvailable,
    overview: {
      days,
      revenueCents,
      orderCount,
      avgTicketCents: orderCount > 0 ? Math.round(revenueCents / orderCount) : 0,
      cogsCents,
      grossProfitCents: financialsAvailable ? nativeRevenueCents - cogsCents : 0,
      discountCents: Number(totals.discountCents ?? 0),
      ppnCents: Number(totals.ppnCents ?? 0),
      covers: totalCovers,
      daily,
      paymentMix: paymentRows.map((row) => ({ method: row.method, totalCents: Number(row.totalCents), orderCount: Number(row.orderCount) })),
      topItems: topRows.map((row) => ({ name: row.name, quantity: Number(row.quantity), revenueCents: Number(row.revenueCents) })),
      lowStock,
      openTabs: { count: Number(openRow?.count ?? 0), totalCents: Number(openRow?.totalCents ?? 0) },
    },
    todayClose,
    shift,
    shiftCount,
    hourly,
    peakHour,
    categoryRows: categoryRows.map((row) => ({ name: row.name, totalCents: Number(row.totalCents), quantity: Number(row.quantity) })),
    importedRow,
    stockRow,
    importedMonthly,
    maxImportedMonth,
    importedTopRows,
    totalCovers,
    avgPerCoverCents,
    lowStockCount,
    marginPct,
    maxDaily,
    maxHour,
    maxCategory,
    todaySalesCents,
    wowDelta,
    weekdayLabel: weekdayNames[todayDate.getDay()],
  };
  cache.set(cacheKey, { at: Date.now(), data });
  await edgeSet(`dashboard:${cacheKey}`, data, 60);
  if (cache.size > 80) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return data;
}
