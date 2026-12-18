import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import { inventoryItems, inventoryStock, inventoryMovements, posCategories, posMenuItems, posOrderLines, posOrders, posShifts } from "@nalara/db/schema";
import { getDayClose, rangeStart, todayInBusinessTimeZone } from "@/lib/pos-reports";
import { edgeGet, edgeSet } from "@/lib/edge-cache";

const BUSINESS_TIME_ZONE = "Asia/Jakarta";
const DASHBOARD_FRESH_MS = 20_000;
// Serve a stale snapshot immediately while a background refresh runs. Data is
// refreshed as soon as it is older than DASHBOARD_FRESH_MS; this cap only limits
// how old a snapshot may be when the background refresh keeps failing.
const DASHBOARD_STALE_MAX_MS = 5 * 60_000;
const DASHBOARD_REFRESH_RETRY_MS = 10_000;
const DASHBOARD_EDGE_TTL_SECONDS = 15 * 60;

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

type DashboardCacheEnvelope = { at: number; data: DashboardData };

const cache = new Map<string, { at: number; data: DashboardData }>();
const refreshInFlight = new Map<string, Promise<DashboardData>>();
const refreshAttemptAt = new Map<string, number>();

const dashboardVersionKey = (companyId: number) => `dashboard-version:${companyId}`;

/** Makes the next dashboard load skip the old memory/edge snapshot (after a Recopos sync). */
export async function invalidateDashboardCache(companyId: number) {
  await edgeSet(dashboardVersionKey(companyId), Date.now(), 86_400);
}

/** Keep a background refresh alive after the Worker response is sent (when running on Cloudflare). */
function queueBackground(task: Promise<unknown>) {
  try {
    const context = (globalThis as unknown as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")] as
      | { ctx?: { waitUntil?: (promise: Promise<unknown>) => void } }
      | undefined;
    if (context?.ctx && typeof context.ctx.waitUntil === "function") {
      context.ctx.waitUntil(task);
      return;
    }
  } catch {
    // fall through to the floating promise below
  }
  void task;
}

type OrderAggregateRow = {
  g_day: number | string;
  g_hour: number | string;
  g_method: number | string;
  day: string | null;
  hour: string | null;
  method: string | null;
  revenue_cents: number | string;
  order_count: number | string;
  discount_cents: number | string;
  ppn_cents: number | string;
  covers: number | string;
  native_revenue_cents: number | string;
  native_order_count: number | string;
};

/**
 * One scan of the scoped orders returns all four aggregates the dashboard
 * needs: totals, per-day, per-payment-method and per-hour. GROUPING SETS lets
 * Postgres share the scan instead of running four separate Supabase round
 * trips, and the native totals use conditional aggregates over the same rows.
 */
function loadOrderAggregates(companyId: number, outletId: number, start: Date, source: DashboardSource) {
  const sourceFilter = source === "native" ? sql`and is_imported = false` : source === "imported" ? sql`and is_imported = true` : sql``;
  // Drizzle replaces postgres.js's timestamptz serializer with an identity
  // function, so a raw `Date` passed to db.execute() is never converted and
  // makes postgres.js throw. Typed Drizzle columns handle this themselves; in
  // this raw SQL we must send the ISO string ourselves.
  const startIso = start.toISOString();
  return db.execute(sql`
    with scoped as (
      select
        to_char(closed_at at time zone '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM-DD') as day,
        to_char(closed_at at time zone '${sql.raw(BUSINESS_TIME_ZONE)}', 'HH24') as hour,
        coalesce(payment_method, 'Other') as method,
        total_cents,
        discount_cents,
        ppn_cents,
        covers,
        is_imported
      from pos_orders
      where company_id = ${companyId}
        and warehouse_id = ${outletId}
        and status = 'Completed'
        and closed_at >= ${startIso}
        ${sourceFilter}
    )
    select
      grouping(day) as g_day,
      grouping(hour) as g_hour,
      grouping(method) as g_method,
      day,
      hour,
      method,
      coalesce(sum(total_cents), 0) as revenue_cents,
      count(*) as order_count,
      coalesce(sum(discount_cents), 0) as discount_cents,
      coalesce(sum(ppn_cents), 0) as ppn_cents,
      coalesce(sum(covers), 0) as covers,
      coalesce(sum(total_cents) filter (where is_imported = false), 0) as native_revenue_cents,
      count(*) filter (where is_imported = false) as native_order_count
    from scoped
    group by grouping sets ((day), (hour), (method), ())
  `);
}

/**
 * Everything the owner dashboard needs, in one parallel query batch per cold
 * miss. Snapshots are fresh for 20s, then served immediately from memory/edge
 * while one background refresh runs (up to 5 minutes stale if refreshes keep
 * failing). The dashboard supports a data source:
 *   - "all"      : Recopos historical + native Nalara POS sales (default, so the
 *                  owner sees real performance while Recopos is still the till)
 *   - "native"   : Nalara POS orders only (exact HPP / margin)
 *   - "imported" : Recopos historical orders only (no HPP available)
 * HPP/gross profit are only meaningful for native orders; imported history has no
 * COGS, so the page shows "—" for those cards when no native sales exist.
 */
export async function getDashboardData(companyId: number, outletId: number, days: number, source: DashboardSource = "all"): Promise<DashboardData> {
  const todayStr = todayInBusinessTimeZone();
  const version = (await edgeGet<number>(dashboardVersionKey(companyId))) ?? 0;
  const cacheKey = `${companyId}:${outletId}:${days}:${source}:${todayStr}:${version}`;
  const edgeKey = `dashboard:v2:${cacheKey}`;

  const memory = cache.get(cacheKey);
  if (memory && Date.now() - memory.at < DASHBOARD_FRESH_MS) return memory.data;

  // Shared snapshot so loads are fast from ANY Worker isolate/colo. The
  // envelope keeps its real computation time so we can serve it stale while
  // one background refresh updates both cache layers.
  const edge = await edgeGet<DashboardCacheEnvelope>(edgeKey);
  if (edge && edge.at >= (memory?.at ?? 0)) {
    cache.set(cacheKey, { at: edge.at, data: edge.data });
    const age = Date.now() - edge.at;
    if (age < DASHBOARD_FRESH_MS) return edge.data;
    if (age < DASHBOARD_STALE_MAX_MS) {
      scheduleDashboardRefresh(cacheKey, edgeKey, companyId, outletId, days, source, todayStr);
      return edge.data;
    }
  } else if (memory && Date.now() - memory.at < DASHBOARD_STALE_MAX_MS) {
    scheduleDashboardRefresh(cacheKey, edgeKey, companyId, outletId, days, source, todayStr);
    return memory.data;
  }

  const inflight = refreshInFlight.get(cacheKey);
  if (inflight) return inflight;
  return refreshDashboard(cacheKey, edgeKey, companyId, outletId, days, source, todayStr);
}

function refreshDashboard(
  cacheKey: string,
  edgeKey: string,
  companyId: number,
  outletId: number,
  days: number,
  source: DashboardSource,
  todayStr: string,
): Promise<DashboardData> {
  const existing = refreshInFlight.get(cacheKey);
  if (existing) return existing;
  const task = (async () => {
    const data = await computeDashboardData(companyId, outletId, days, source, todayStr);
    const at = Date.now();
    cache.set(cacheKey, { at, data });
    await edgeSet(edgeKey, { at, data }, DASHBOARD_EDGE_TTL_SECONDS);
    if (cache.size > 80) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    return data;
  })().finally(() => {
    if (refreshInFlight.get(cacheKey) === task) refreshInFlight.delete(cacheKey);
  });
  refreshInFlight.set(cacheKey, task);
  return task;
}

function scheduleDashboardRefresh(
  cacheKey: string,
  edgeKey: string,
  companyId: number,
  outletId: number,
  days: number,
  source: DashboardSource,
  todayStr: string,
) {
  if (refreshInFlight.has(cacheKey)) return;
  const now = Date.now();
  if (now - (refreshAttemptAt.get(cacheKey) ?? 0) < DASHBOARD_REFRESH_RETRY_MS) return;
  refreshAttemptAt.set(cacheKey, now);
  if (refreshAttemptAt.size > 200) {
    const oldest = refreshAttemptAt.keys().next().value;
    if (oldest) refreshAttemptAt.delete(oldest);
  }
  const task = refreshDashboard(cacheKey, edgeKey, companyId, outletId, days, source, todayStr);
  queueBackground(task.then(() => undefined, () => undefined));
}

async function computeDashboardData(
  companyId: number,
  outletId: number,
  days: number,
  source: DashboardSource,
  todayStr: string,
): Promise<DashboardData> {
  const start = rangeStart(days);
  const base = and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outletId), eq(posOrders.status, "Completed"), gte(posOrders.closedAt, start));
  const scope =
    source === "native"
      ? and(base, eq(posOrders.isImported, false))
      : source === "imported"
        ? and(base, eq(posOrders.isImported, true))
        : base;
  const importedScope = and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outletId), eq(posOrders.isImported, true));

  const importedMonthExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM')`;
  const cogsDayExpr = sql<string>`to_char(${inventoryMovements.createdAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM-DD')`;

  // Every independent query runs in ONE parallel batch. Related aggregates are
  // derived from one grouped result instead of re-scanning the same table:
  //   - totals + native totals (conditional aggregate)
  //   - top items + category mix (one line breakdown grouped by description/category)
  //   - low stock + stock summary (one active-items query)
  //   - open shift + shift count (one pos_shifts aggregate)
  //   - imported row + monthly history (one grouped-by-month query)
  // The four order aggregates are one GROUPING SETS query. This replaces 15
  // queries in 3 waves + a second sequential 2-query batch with 9 queries in a
  // single batch (2 connection waves at max 5 connections).
  const [
    orderAggregateResult,
    cogsRows,
    lineRows,
    inventoryRows,
    openRows,
    shiftRows,
    importedMonthlyRows,
    importedTopRows,
    todayClose,
  ] = await Promise.all([
    loadOrderAggregates(companyId, outletId, start, source),
    source === "imported"
      ? Promise.resolve([])
      : db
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
      .select({
        name: posOrderLines.description,
        category: sql<string>`coalesce(${posCategories.name}, 'Tanpa kategori')`,
        quantity: sql<number>`coalesce(sum(${posOrderLines.quantity}), 0)`,
        revenueCents: sql<number>`coalesce(sum(${posOrderLines.amountCents}), 0)`,
      })
      .from(posOrderLines)
      .innerJoin(posOrders, eq(posOrders.id, posOrderLines.orderId))
      .leftJoin(posMenuItems, eq(posMenuItems.id, posOrderLines.menuItemId))
      .leftJoin(posCategories, eq(posCategories.id, posMenuItems.categoryId))
      .where(scope)
      .groupBy(posOrderLines.description, sql`coalesce(${posCategories.name}, 'Tanpa kategori')`),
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
      .where(and(eq(inventoryItems.companyId, companyId), eq(inventoryItems.isActive, true))),
    db
      .select({ count: sql<number>`count(*)`, totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)` })
      .from(posOrders)
      .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outletId), eq(posOrders.status, "Open"))),
    db
      .select({
        total: sql<number>`count(*)`,
        openCount: sql<number>`count(*) filter (where ${posShifts.status} = 'Open')`,
        openName: sql<string | null>`min(${posShifts.openedByName}) filter (where ${posShifts.status} = 'Open')`,
      })
      .from(posShifts)
      .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, outletId))),
    db
      .select({
        month: importedMonthExpr,
        totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        orderCount: sql<number>`count(*)`,
        lastDate: sql<string | null>`max(${posOrders.closedAt})::text`,
      })
      .from(posOrders)
      .where(importedScope)
      .groupBy(importedMonthExpr)
      .orderBy(sql`${importedMonthExpr} desc`),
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
    getDayClose(companyId, outletId, todayStr),
  ]);

  const orderAggregateRows = orderAggregateResult as unknown as OrderAggregateRow[];
  const totalsRow = orderAggregateRows.find(
    (row) => Number(row.g_day) === 1 && Number(row.g_hour) === 1 && Number(row.g_method) === 1,
  );
  const dailyRows = orderAggregateRows
    .filter((row) => Number(row.g_day) === 0)
    .map((row) => ({ day: row.day ?? "", salesCents: Number(row.revenue_cents), orderCount: Number(row.order_count) }))
    .sort((a, b) => a.day.localeCompare(b.day));
  const hourlyRows = orderAggregateRows
    .filter((row) => Number(row.g_hour) === 0)
    .map((row) => ({ hour: row.hour ?? "", totalCents: Number(row.revenue_cents), orderCount: Number(row.order_count) }));
  const paymentRows = orderAggregateRows
    .filter((row) => Number(row.g_method) === 0)
    .map((row) => ({ method: row.method ?? "Other", totalCents: Number(row.revenue_cents), orderCount: Number(row.order_count) }));

  const totals = totalsRow
    ? {
        revenueCents: Number(totalsRow.revenue_cents),
        orderCount: Number(totalsRow.order_count),
        discountCents: Number(totalsRow.discount_cents),
        ppnCents: Number(totalsRow.ppn_cents),
        covers: Number(totalsRow.covers),
        nativeRevenueCents: Number(totalsRow.native_revenue_cents),
        nativeOrderCount: Number(totalsRow.native_order_count),
      }
    : {
        revenueCents: 0,
        orderCount: 0,
        discountCents: 0,
        ppnCents: 0,
        covers: 0,
        nativeRevenueCents: 0,
        nativeOrderCount: 0,
      };
  const nativeRevenueCents = Number(totals.nativeRevenueCents ?? 0);
  const nativeOrderCount = Number(totals.nativeOrderCount ?? 0);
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

  const lowStock = inventoryRows
    .map((row) => ({ ...row, quantityOnHand: Number(row.quantityOnHand), parLevel: Number(row.parLevel) }))
    .filter((row) => row.parLevel > 0 && row.quantityOnHand < row.parLevel)
    .sort((a, b) => a.quantityOnHand - a.parLevel - (b.quantityOnHand - b.parLevel))
    .slice(0, 10);

  const stockRow = {
    items: inventoryRows.length,
    qty: inventoryRows.reduce((sum, row) => sum + Number(row.quantityOnHand), 0),
  };
  const shiftAgg = shiftRows[0];
  const shift = Number(shiftAgg?.openCount ?? 0) > 0 ? { openedByName: shiftAgg?.openName ?? null } : undefined;
  const shiftCount = { n: Number(shiftAgg?.total ?? 0) };
  const openRow = openRows[0];
  const totalCovers = Number(totals.covers ?? 0);
  const avgPerCoverCents = totalCovers > 0 ? Math.round(revenueCents / totalCovers) : 0;

  const topByName = new Map<string, { name: string; quantity: number; revenueCents: number }>();
  const categoryByName = new Map<string, { name: string; totalCents: number; quantity: number }>();
  for (const row of lineRows) {
    const quantity = Number(row.quantity);
    const revenueCents = Number(row.revenueCents);
    const item = topByName.get(row.name);
    if (item) {
      item.quantity += quantity;
      item.revenueCents += revenueCents;
    } else {
      topByName.set(row.name, { name: row.name, quantity, revenueCents });
    }
    const category = categoryByName.get(row.category);
    if (category) {
      category.totalCents += revenueCents;
      category.quantity += quantity;
    } else {
      categoryByName.set(row.category, { name: row.category, totalCents: revenueCents, quantity });
    }
  }
  const topRows = [...topByName.values()].sort((a, b) => b.revenueCents - a.revenueCents).slice(0, 8);
  const categoryRows = [...categoryByName.values()].sort((a, b) => b.totalCents - a.totalCents).slice(0, 7);

  const importedRow =
    importedMonthlyRows.length === 0
      ? undefined
      : {
          count: importedMonthlyRows.reduce((sum, row) => sum + Number(row.orderCount), 0),
          totalCents: importedMonthlyRows.reduce((sum, row) => sum + Number(row.totalCents), 0),
          lastDate: importedMonthlyRows.reduce<string>((latest, row) => {
            const value = row.lastDate;
            if (!value) return latest;
            return !latest || new Date(value).getTime() > new Date(latest).getTime() ? value : latest;
          }, ""),
        };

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

  const importedMonthly = importedMonthlyRows.slice(0, 6).reverse().map((row) => ({ month: row.month, totalCents: Number(row.totalCents), orderCount: Number(row.orderCount) }));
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
  return data;
}
