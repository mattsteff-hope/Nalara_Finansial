import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import { inventoryItems, inventoryStock, posCategories, posMenuItems, posOrderLines, posOrders, posShifts } from "@nalara/db/schema";
import { getDayClose, getManagerOverview, rangeStart, todayInBusinessTimeZone } from "@/lib/pos-reports";

const BUSINESS_TIME_ZONE = "Asia/Jakarta";
const DASHBOARD_CACHE_TTL_MS = 20_000;

export type DashboardData = {
  todayStr: string;
  overview: Awaited<ReturnType<typeof getManagerOverview>>;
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
 * Everything the owner dashboard needs, in one parallel batch, cached in-process
 * for 20 seconds. First load ~2.5s; repeat visits/reloads within 20s skip all
 * DB queries and render immediately. Numbers stay live-to-the-minute (20s max).
 */
export async function getDashboardData(companyId: number, outletId: number, days: number): Promise<DashboardData> {
  const todayStr = todayInBusinessTimeZone();
  const cacheKey = `${companyId}:${outletId}:${days}:${todayStr}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < DASHBOARD_CACHE_TTL_MS) return cached.data;

  const start = rangeStart(days);
  const nativeInRange = and(
    eq(posOrders.companyId, companyId),
    eq(posOrders.warehouseId, outletId),
    eq(posOrders.status, "Completed"),
    eq(posOrders.isImported, false),
    gte(posOrders.closedAt, start),
  );
  const hourExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'HH24')`;

  const [overview, todayClose, coversRows, hourlyRows, categoryRows, shiftRows, shiftCountRows, importedRows, stockRows] = await Promise.all([
    getManagerOverview(companyId, outletId, days),
    getDayClose(companyId, outletId, todayStr),
    db
      .select({ covers: sql<number>`coalesce(sum(${posOrders.covers}), 0)`, withCovers: sql<number>`count(${posOrders.covers})` })
      .from(posOrders)
      .where(nativeInRange),
    db
      .select({ hour: hourExpr, totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`, orderCount: sql<number>`count(*)` })
      .from(posOrders)
      .where(nativeInRange)
      .groupBy(hourExpr)
      .orderBy(hourExpr),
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
      .where(nativeInRange)
      .groupBy(sql`coalesce(${posCategories.name}, 'Tanpa kategori')`)
      .orderBy(sql`coalesce(sum(${posOrderLines.amountCents}), 0) desc`)
      .limit(7),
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
      .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outletId), eq(posOrders.isImported, true))),
    db
      .select({ items: sql<number>`count(*)`, qty: sql<number>`coalesce(sum(${inventoryStock.quantityOnHand}), 0)` })
      .from(inventoryItems)
      .leftJoin(inventoryStock, and(eq(inventoryStock.itemId, inventoryItems.id), eq(inventoryStock.warehouseId, outletId)))
      .where(and(eq(inventoryItems.companyId, companyId), eq(inventoryItems.isActive, true))),
  ]);

  const importedMonthExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM')`;
  const importedWhere = and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outletId), eq(posOrders.isImported, true));
  const [importedMonthlyRows, importedTopRows] = await Promise.all([
    db
      .select({ month: importedMonthExpr, totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`, orderCount: sql<number>`count(*)` })
      .from(posOrders)
      .where(importedWhere)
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
      .where(importedWhere)
      .groupBy(posOrderLines.description)
      .orderBy(sql`coalesce(sum(${posOrderLines.quantity}), 0) desc`)
      .limit(5),
  ]);

  const coversRow = coversRows[0];
  const shift = shiftRows[0];
  const shiftCount = shiftCountRows[0];
  const importedRow = importedRows[0];
  const stockRow = stockRows[0];
  const totalCovers = Number(coversRow?.covers ?? 0);
  const avgPerCoverCents = totalCovers > 0 ? Math.round(overview.revenueCents / totalCovers) : 0;

  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const key = String(hour).padStart(2, "0");
    const row = hourlyRows.find((item) => item.hour === key);
    return { hour, totalCents: Number(row?.totalCents ?? 0), orderCount: Number(row?.orderCount ?? 0) };
  });
  const peakHour = hourly.reduce((best, current) => (current.totalCents > best.totalCents ? current : best), hourly[0]);

  const lowStockCount = overview.lowStock.length;
  const marginPct = overview.revenueCents > 0 ? Math.round((overview.grossProfitCents / overview.revenueCents) * 100) : 0;
  const maxDaily = Math.max(1, ...overview.daily.map((row) => row.salesCents));
  const maxHour = Math.max(1, ...hourly.map((row) => row.totalCents));
  const maxCategory = Math.max(1, ...categoryRows.map((row) => Number(row.totalCents)));

  const importedMonthly = importedMonthlyRows.reverse().map((row) => ({ month: row.month, totalCents: Number(row.totalCents), orderCount: Number(row.orderCount) }));
  const maxImportedMonth = Math.max(1, ...importedMonthly.map((row) => row.totalCents));

  const weekdayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const [todayY, todayM, todayD] = todayStr.split("-").map(Number);
  const todayDate = new Date(Date.UTC(todayY, todayM - 1, todayD));
  const lastWeekDate = new Date(todayDate.getTime() - 7 * 24 * 60 * 60 * 1000);
  const lastWeekKey = lastWeekDate.toISOString().slice(0, 10);
  const lastWeekRevenue = overview.daily.find((row) => row.day === lastWeekKey)?.salesCents ?? 0;
  const todayRevenue = overview.daily.find((row) => row.day === todayStr)?.salesCents ?? 0;
  const wowDelta = lastWeekRevenue > 0 ? Math.round(((todayRevenue - lastWeekRevenue) / lastWeekRevenue) * 100) : null;
  const todaySalesCents = overview.daily.find((row) => row.day === todayStr)?.salesCents ?? 0;

  const data: DashboardData = {
    todayStr,
    overview,
    todayClose,
    shift,
    shiftCount,
    hourly,
    peakHour,
    categoryRows,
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
  if (cache.size > 60) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return data;
}
