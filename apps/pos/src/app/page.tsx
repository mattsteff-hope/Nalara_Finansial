import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@nalara/db";
import {
  chartOfAccounts,
  companies,
  inventoryItems,
  posCategories,
  posMenuItems,
  posOrderLines,
  posOrders,
  posFloorLayouts,
  posTables,
  users,
  warehouses,
} from "@nalara/db/schema";
import { requireSession, canApproveAccounting, canOperatePos, canManagePosSetup, canViewKitchenDisplay, isKitchenOnlyRole, isOutletScopedRole, canViewOwnerDashboard, canManageInventory, isManagerRole } from "@nalara/auth";
import { formatCents } from "@nalara/accounting-core";
import { getPosSettings } from "@/lib/pos-settings";
import { PosChrome, PosNotLinked, PosOutletUnassigned, PosNoOutlets } from "./pos-chrome";
import { PosWorkspace } from "./pos-workspace";
import type { OutletRow } from "./store-setup-panel";

/**
 * The main POS hub (Phase 22) plus Phase 26's outlet resolution: a
 * Waiter/Kitchen account is pinned to its own outlet (users.warehouseId,
 * see the schema header comment on that column) with no switcher, while
 * Client Admin/Accountant/Bookkeeper can work any of the company's
 * outlets and switch between them with the ?outlet= query param (see
 * outlet-switcher.tsx). Kitchen is a single-purpose role with nothing to
 * do on this page at all, it's sent straight to /kitchen. Everything
 * below (tables for the Floor tab, today's stat, Sales History) is
 * scoped to whichever single outlet was resolved, this is a
 * multi-outlet company's till, not a company-wide report.
 */
export default async function PosPage({ searchParams }: PageProps<"/">) {
  const session = await requireSession();
  const companyId = session.user.companyId;

  if (!companyId) {
    return <PosNotLinked />;
  }
  if (isKitchenOnlyRole(session.user.role)) {
    redirect("/kitchen");
  }

  const allOutlets = await db
    .select({ id: warehouses.id, name: warehouses.name, address: warehouses.address, phone: warehouses.phone, kioskToken: warehouses.kioskToken })
    .from(warehouses)
    .where(and(eq(warehouses.companyId, companyId), eq(warehouses.isActive, true)))
    .orderBy(warehouses.name);

  // Store Setup (Phase 29) — the same outlet rows, reshaped for
  // store-setup-panel.tsx's "manage my outlets from inside POS" tab, and
  // for PosNoOutlets' create-first-outlet form when there are none yet.
  // NEXT_PUBLIC_APP_URL is apps/pos's own self-referential public URL
  // (see .env.local), used server-side so kiosk links are correct
  // without any client-side origin lookup.
  const posAppUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? "http://localhost:3001";
  const outletSetupRows: OutletRow[] = allOutlets.map((o) => ({
    id: o.id,
    name: o.name,
    address: o.address,
    phone: o.phone,
    kioskLink: o.kioskToken ? `${posAppUrl}/kiosk/${o.kioskToken}` : null,
  }));

  const outletScoped = isOutletScopedRole(session.user.role);
  const params = await searchParams;

  // Owner/manager landing page: the dashboard is the home screen for people who
  // manage the restaurant; the till is one click away via "Kasir" (?tab=terminal).
  if (canManagePosSetup(session.user.role) && params.tab === undefined) {
    const requestedOutlet = Number(params.outlet);
    const requestedOutletQuery = Number.isInteger(requestedOutlet) && requestedOutlet > 0 ? `?outlet=${requestedOutlet}` : "";
    if (canViewOwnerDashboard(session.user.role)) redirect(`/dashboard${requestedOutletQuery}`);
    if (isManagerRole(session.user.role)) redirect(`/?tab=floor${requestedOutletQuery ? `&${requestedOutletQuery.slice(1)}` : ""}`);
  }
  if (isManagerRole(session.user.role) && (params.tab === "history" || params.tab === "terminal")) {
    redirect(`/?tab=floor${params.outlet ? `&outlet=${params.outlet}` : ""}`);
  }
  const requestedOutletId = Number(params.outlet);

  let warehouseId: number | null;
  if (outletScoped) {
    warehouseId = session.user.warehouseId;
  } else if (Number.isInteger(requestedOutletId) && allOutlets.some((o) => o.id === requestedOutletId)) {
    warehouseId = requestedOutletId;
  } else {
    warehouseId = allOutlets[0]?.id ?? null;
  }

  if (outletScoped && warehouseId === null) {
    return <PosOutletUnassigned />;
  }
  if (warehouseId === null) {
    return <PosNoOutlets canCreate={canManagePosSetup(session.user.role)} />;
  }

  const [allCategories, allMenuItems, revenueAccountRows, assetAccountRows, allInventoryItems, tables, allAccountRows] = await Promise.all([
    db.select().from(posCategories).where(eq(posCategories.companyId, companyId)).orderBy(posCategories.sortOrder, posCategories.name),
    db.select().from(posMenuItems).where(eq(posMenuItems.companyId, companyId)).orderBy(posMenuItems.sortOrder, posMenuItems.name),
    db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.accountType, "Revenue"), eq(chartOfAccounts.isActive, true))).orderBy(chartOfAccounts.code),
    db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.accountType, "Asset"), eq(chartOfAccounts.isActive, true))).orderBy(chartOfAccounts.code),
    db.select().from(inventoryItems).where(eq(inventoryItems.companyId, companyId)).orderBy(inventoryItems.sku),
    db.select().from(posTables).where(and(eq(posTables.companyId, companyId), eq(posTables.warehouseId, warehouseId))).orderBy(posTables.sortOrder, posTables.name),
    // Inventory & Purchasing (Phase 30) — the full chart, not just one
    // accountType, since "paid from" on a purchase can legitimately be
    // any account (Cash, Bank, or Accounts Payable on credit), matching
    // apps/erp's own StockAdjustmentForm which doesn't restrict it either.
    db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.isActive, true))).orderBy(chartOfAccounts.code),
  ]);

  const [floorLayoutRow] = await db
    .select()
    .from(posFloorLayouts)
    .where(and(eq(posFloorLayouts.companyId, companyId), eq(posFloorLayouts.warehouseId, warehouseId)))
    .limit(1);

  const staffUsers = await db
    .select({ id: users.id, name: users.name, role: users.role, posPinHash: users.posPinHash })
    .from(users)
    .where(eq(users.companyId, companyId))
    .orderBy(users.name);

  const posSettings = await getPosSettings(companyId, warehouseId);

  // Smart defaults (Phase 30) — every seeded Chart of Accounts template
  // (see packages/accounting-core/src/coa.ts) places its primary sales
  // account at 4101, primary inventory asset at 1105, and primary COGS
  // expense at 5101 (the one exception is the Manufaktur template, where
  // 5101 is "Raw Materials Used" rather than final COGS — a company on
  // that template can still just pick a different account, these are
  // pre-selected defaults on an otherwise-unchanged dropdown, not a
  // hidden/forced choice). A company on a template with no such account
  // (e.g. Jasa/services, no 1105) simply gets no default and picks
  // manually, same as before this phase.
  const defaultRevenueAccountId = allAccountRows.find((a) => a.code === "4101" && a.accountType === "Revenue")?.id ?? null;
  const defaultInventoryAccountId = allAccountRows.find((a) => a.code === "1105" && a.accountType === "Asset")?.id ?? null;
  const defaultCogsAccountId = allAccountRows.find((a) => a.code === "5101" && a.accountType === "Expense")?.id ?? null;

  const categoryNameById = new Map(allCategories.map((c) => [c.id, c.name]));
  const itemById = new Map(allInventoryItems.map((i) => [i.id, i]));
  // Menu items' own `warehouseId` is which outlet's stock a tracked item
  // deducts from (see menu-manager.tsx), unrelated to the outlet this
  // page is scoped to, keep the name lookup company-wide.
  const stockWarehouseNameById = new Map(allOutlets.map((w) => [w.id, w.name]));

  const activeMenuItems = allMenuItems.filter((m) => m.isActive && !m.isImported);

  const openOrdersAtOutlet = await db
    .select({
      id: posOrders.id,
      orderNumber: posOrders.orderNumber,
      orderLabel: posOrders.orderLabel,
      tableId: posOrders.tableId,
      totalCents: posOrders.totalCents,
      covers: posOrders.covers,
      createdAt: posOrders.createdAt,
    })
    .from(posOrders)
    .where(and(eq(posOrders.warehouseId, warehouseId), eq(posOrders.status, "Open")));
  const openOrderIdByTableId = new Map(
    openOrdersAtOutlet.filter((o): o is typeof o & { tableId: number } => o.tableId !== null).map((o) => [o.tableId, o.id]),
  );
  const openOrderIds = openOrdersAtOutlet.map((order) => order.id);
  const openOrderLines = openOrderIds.length
    ? await db
        .select({ orderId: posOrderLines.orderId, kitchenStatus: posOrderLines.kitchenStatus })
        .from(posOrderLines)
        .where(inArray(posOrderLines.orderId, openOrderIds))
    : [];
  const openLineStats = new Map<number, { items: number; ready: number }>();
  for (const line of openOrderLines) {
    const stats = openLineStats.get(line.orderId) ?? { items: 0, ready: 0 };
    stats.items += 1;
    if (line.kitchenStatus === "Ready" || line.kitchenStatus === "Served") stats.ready += 1;
    openLineStats.set(line.orderId, stats);
  }
  const openOrderByTableId = new Map(openOrdersAtOutlet.filter((order) => order.tableId !== null).map((order) => [order.tableId as number, order]));
  const takeawayTickets = openOrdersAtOutlet
    .filter((order) => order.tableId === null)
    .map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      orderLabel: order.orderLabel,
      totalCents: order.totalCents,
      covers: order.covers,
      openedAt: order.createdAt.toISOString(),
      itemCount: openLineStats.get(order.id)?.items ?? 0,
      readyCount: openLineStats.get(order.id)?.ready ?? 0,
    }));

  // ---------- Sales History (last 50 orders at this outlet, with their line snapshots) ----------
  const recentOrders = await db
    .select()
    .from(posOrders)
    .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, warehouseId)))
    .orderBy(desc(posOrders.createdAt))
    .limit(50);
  const orderIds = recentOrders.map((o) => o.id);
  const linesRows = orderIds.length ? await db.select().from(posOrderLines).where(inArray(posOrderLines.orderId, orderIds)) : [];
  const linesByOrderId = new Map<number, typeof linesRows>();
  for (const line of linesRows) {
    const list = linesByOrderId.get(line.orderId) ?? [];
    list.push(line);
    linesByOrderId.set(line.orderId, list);
  }

  const orders = recentOrders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    orderLabel: o.orderLabel,
    subtotalCents: o.subtotalCents,
    discountCents: o.discountCents,
    ppnCents: o.ppnCents,
    totalCents: o.totalCents,
    paymentMethod: o.paymentMethod,
    status: o.status as "Open" | "Completed" | "Voided" | "Cancelled",
    source: o.source as "Terminal" | "Kiosk",
    createdAt: o.createdAt.toISOString(),
    lines: (linesByOrderId.get(o.id) ?? [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((l) => ({ description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents })),
  }));

  // ---------- Today's stat, for the hub tile ----------
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todaysOrders = await db
    .select()
    .from(posOrders)
    .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, warehouseId), eq(posOrders.status, "Completed"), gte(posOrders.createdAt, startOfToday)));
  const todaysSalesCents = todaysOrders.reduce((sum, o) => sum + o.totalCents, 0);

  // Loyalty program (Phase 27). Off by default, a company opts in from
  // ERP Settings, so most companies get null here and the checkout
  // forms render no loyalty UI at all.
  const [companyLoyaltyRow] = await db
    .select({ loyaltyEnabled: companies.loyaltyEnabled, loyaltyEarnRateCents: companies.loyaltyEarnRateCents, loyaltyRedeemValueCents: companies.loyaltyRedeemValueCents })
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);
  const loyaltySettings = companyLoyaltyRow
    ? { enabled: companyLoyaltyRow.loyaltyEnabled, earnRateCents: companyLoyaltyRow.loyaltyEarnRateCents, redeemValueCents: companyLoyaltyRow.loyaltyRedeemValueCents }
    : null;

  return (
    <main className="flex flex-1 flex-col gap-6">
      <PosChrome
          canInventory={canManageInventory(session.user.role)}
          canReports={canViewOwnerDashboard(session.user.role)}
        canCashier={canOperatePos(session.user.role) && !isManagerRole(session.user.role)}
        todaysSalesFormatted={canViewOwnerDashboard(session.user.role) ? formatCents(todaysSalesCents) : ""}
        outlets={allOutlets}
        currentOutletId={warehouseId}
        showSwitcher={!outletScoped && allOutlets.length > 1}
        canViewKitchen={canViewKitchenDisplay(session.user.role)}
        userName={session.user.name ?? session.user.email ?? null}
        userRole={session.user.role}
        canOperate={canOperatePos(session.user.role)}
      >
        <PosWorkspace
          menuItems={activeMenuItems.map((m) => ({
            id: m.id,
            name: m.name,
            priceCents: m.priceCents,
            categoryId: m.categoryId,
            isTaxable: m.isTaxable,
            isTracked: m.itemId !== null,
          }))}
          activeCategories={allCategories.filter((c) => c.isActive && activeMenuItems.some((m) => m.categoryId === c.id)).map((c) => ({ id: c.id, name: c.name }))}
          depositAccounts={assetAccountRows.map((a) => ({ id: a.id, code: a.code, nameEn: a.nameEn }))}
          allCategories={allCategories.map((c) => ({ id: c.id, name: c.name, isActive: c.isActive, station: c.station, course: c.course }))}
          fullMenuItems={allMenuItems.map((m) => ({
            id: m.id,
            name: m.name,
            priceCents: m.priceCents,
            categoryId: m.categoryId,
            categoryName: m.categoryId ? categoryNameById.get(m.categoryId) ?? null : null,
            isTaxable: m.isTaxable,
            isActive: m.isActive,
            itemSku: m.itemId ? itemById.get(m.itemId)?.sku ?? null : null,
            warehouseName: m.warehouseId ? stockWarehouseNameById.get(m.warehouseId) ?? null : null,
          }))}
          revenueAccounts={revenueAccountRows.map((a) => ({ id: a.id, code: a.code, nameEn: a.nameEn }))}
          inventoryItems={allInventoryItems.map((i) => ({ id: i.id, sku: i.sku, name: i.name, isActive: i.isActive }))}
          warehouses={allOutlets.map((w) => ({ id: w.id, name: w.name, isActive: true }))}
          outlets={outletSetupRows}
          warehouseId={warehouseId}
          posSettings={posSettings}
          initialTab={typeof params.tab === "string" ? params.tab : undefined}
          staff={staffUsers.map((user) => ({ id: user.id, name: user.name ?? user.id, role: user.role, hasPin: Boolean(user.posPinHash) }))}
          floorLayout={
            floorLayoutRow
              ? { imageData: floorLayoutRow.imageData, imageWidth: floorLayoutRow.imageWidth, imageHeight: floorLayoutRow.imageHeight }
              : null
          }
          takeawayTickets={takeawayTickets}
          tables={tables.map((tbl) => ({
            id: tbl.id,
            name: tbl.name,
            section: tbl.section,
            seats: tbl.seats,
            shape: tbl.shape as "square" | "round" | "rectangle",
            status: tbl.status as "Available" | "Occupied" | "NeedsBill" | "Reserved",
            isActive: tbl.isActive,
            openOrderId: openOrderIdByTableId.get(tbl.id) ?? null,
            openOrderTotalCents: openOrderByTableId.get(tbl.id)?.totalCents ?? null,
            openOrderCovers: openOrderByTableId.get(tbl.id)?.covers ?? null,
            openOrderOpenedAt: openOrderByTableId.get(tbl.id)?.createdAt.toISOString() ?? null,
            openOrderItemCount: openOrderIdByTableId.has(tbl.id) ? openLineStats.get(openOrderIdByTableId.get(tbl.id)!)?.items ?? 0 : null,
            openOrderReadyCount: openOrderIdByTableId.has(tbl.id) ? openLineStats.get(openOrderIdByTableId.get(tbl.id)!)?.ready ?? 0 : null,
            floorX: tbl.floorX,
            floorY: tbl.floorY,
            rotation: tbl.rotation,
          }))}
          orders={orders}
          canApprove={canApproveAccounting(session.user.role)}
          canOperate={canOperatePos(session.user.role)}
          canManage={canManagePosSetup(session.user.role)}
          loyaltySettings={loyaltySettings}
          accounts={allAccountRows.map((a) => ({ id: a.id, code: a.code, nameEn: a.nameEn, accountType: a.accountType as "Asset" | "Liability" | "Equity" | "Revenue" | "Expense" }))}
          defaultRevenueAccountId={defaultRevenueAccountId}
          defaultInventoryAccountId={defaultInventoryAccountId}
          defaultCogsAccountId={defaultCogsAccountId}
        />
      </PosChrome>
    </main>
  );
}
