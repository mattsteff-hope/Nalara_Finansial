import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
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
import { cachedRows } from "@/lib/edge-cache";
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

  // ---------- tab-aware loading & parallel queries ----------
  // Every tab click used to run ~8 sequential DB round trips (menu, accounts,
  // inventory, tables, layout, staff, settings, open orders, history, today's
  // sales, loyalty) — 5-6s on the Supabase pooler. Now only the active tab's
  // data is fetched, all in one parallel batch, with a second batch only for
  // line rows that depend on order ids.
  const rawTab = typeof params.tab === "string" ? params.tab : undefined;
  const canSetup = canManagePosSetup(session.user.role);
  const allowedTabs = new Set<string>(["terminal", "floor", "history"]);
  if (canSetup) {
    allowedTabs.add("setup");
    allowedTabs.add("menu");
  }
  if (isManagerRole(session.user.role)) {
    allowedTabs.delete("terminal");
    allowedTabs.delete("history");
    allowedTabs.add("floor");
    allowedTabs.add("menu");
    allowedTabs.add("setup");
  }
  const fallbackTab = isManagerRole(session.user.role) ? "floor" : "terminal";
  const activeTab = rawTab && allowedTabs.has(rawTab) ? rawTab : fallbackTab;

  const isOwnerRole = canViewOwnerDashboard(session.user.role);
  // Load every tab this role can open in one parallel batch so switching tabs
  // in the sidebar is instant (client-side, no server round trip).
  const needMenuTab = allowedTabs.has("menu");
  const needTerminalTab = allowedTabs.has("terminal");
  const needFloorTab = allowedTabs.has("floor");
  const needHistoryTab = allowedTabs.has("history");
  const needSetupTab = allowedTabs.has("setup");

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [
    allCategories,
    allMenuItems,
    saleMenuItems,
    assetAccountRows,
    allAccountRows,
    allInventoryItems,
    tables,
    floorLayoutRows,
    staffUsers,
    posSettings,
    openOrdersAtOutlet,
    recentOrders,
    companyLoyaltyRows,
    todaySalesRows,
  ] = await Promise.all([
    // Categories: terminal only needs active ones, Menu tab needs all.
    needMenuTab
      ? cachedRows(`pos:categories:${companyId}:all`, 20, () => db.select().from(posCategories).where(eq(posCategories.companyId, companyId)).orderBy(posCategories.sortOrder, posCategories.name))
      : needTerminalTab
        ? cachedRows(`pos:categories:${companyId}:active`, 20, () => db.select().from(posCategories).where(and(eq(posCategories.companyId, companyId), eq(posCategories.isActive, true))).orderBy(posCategories.sortOrder, posCategories.name))
        : Promise.resolve([]),
    // Full menu is only rendered in the Menu tab.
    needMenuTab
      ? cachedRows(`pos:menu-all:${companyId}`, 20, () => db.select().from(posMenuItems).where(eq(posMenuItems.companyId, companyId)).orderBy(posMenuItems.sortOrder, posMenuItems.name))
      : Promise.resolve([]),
    // Terminal only needs the sellable menu, not historical/imported rows.
    needTerminalTab
      ? cachedRows(`pos:menu-sale:${companyId}`, 20, () =>
          db
            .select({
              id: posMenuItems.id,
              name: posMenuItems.name,
              priceCents: posMenuItems.priceCents,
              categoryId: posMenuItems.categoryId,
              isTaxable: posMenuItems.isTaxable,
              itemId: posMenuItems.itemId,
              isActive: posMenuItems.isActive,
              isImported: posMenuItems.isImported,
            })
            .from(posMenuItems)
            .where(and(eq(posMenuItems.companyId, companyId), eq(posMenuItems.isActive, true), eq(posMenuItems.isImported, false)))
            .orderBy(posMenuItems.sortOrder, posMenuItems.name),
        )
      : Promise.resolve([]),
    // Deposit accounts for the terminal (asset accounts only).
    needTerminalTab
      ? cachedRows(`pos:accounts-asset:${companyId}`, 120, () =>
          db
            .select({ id: chartOfAccounts.id, code: chartOfAccounts.code, nameEn: chartOfAccounts.nameEn })
            .from(chartOfAccounts)
            .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.accountType, "Asset"), eq(chartOfAccounts.isActive, true)))
            .orderBy(chartOfAccounts.code),
        )
      : Promise.resolve([]),
    // Menu manager needs Revenue accounts + all accounts (purchasing/accounts).
    needMenuTab
      ? cachedRows(`pos:accounts-all:${companyId}`, 120, () => db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.isActive, true))).orderBy(chartOfAccounts.code))
      : Promise.resolve([]),
    needMenuTab
      ? cachedRows(`pos:inventory:${companyId}`, 60, () => db.select().from(inventoryItems).where(eq(inventoryItems.companyId, companyId)).orderBy(inventoryItems.sku))
      : Promise.resolve([]),
    needMenuTab || needFloorTab
      ? db.select().from(posTables).where(and(eq(posTables.companyId, companyId), eq(posTables.warehouseId, warehouseId))).orderBy(posTables.sortOrder, posTables.name)
      : Promise.resolve([]),
    needFloorTab
      ? cachedRows(`pos:layout:${companyId}:${warehouseId}`, 30, () => db.select().from(posFloorLayouts).where(and(eq(posFloorLayouts.companyId, companyId), eq(posFloorLayouts.warehouseId, warehouseId))).limit(1))
      : Promise.resolve([]),
    needSetupTab
      ? cachedRows(`pos:staff:${companyId}`, 30, () =>
          db
            .select({ id: users.id, name: users.name, role: users.role, posPinHash: users.posPinHash })
            .from(users)
            .where(eq(users.companyId, companyId))
            .orderBy(users.name),
        )
      : Promise.resolve([]),
    cachedRows(`pos:settings:${companyId}:${warehouseId}`, 15, () => getPosSettings(companyId, warehouseId)),
    needFloorTab
      ? db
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
          .where(and(eq(posOrders.warehouseId, warehouseId), eq(posOrders.status, "Open")))
      : Promise.resolve([]),
    needHistoryTab
      ? db
          .select()
          .from(posOrders)
          .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, warehouseId)))
          .orderBy(desc(posOrders.createdAt))
          .limit(50)
      : Promise.resolve([]),
    needTerminalTab
      ? cachedRows(`pos:loyalty:${companyId}`, 120, () =>
          db
            .select({ loyaltyEnabled: companies.loyaltyEnabled, loyaltyEarnRateCents: companies.loyaltyEarnRateCents, loyaltyRedeemValueCents: companies.loyaltyRedeemValueCents })
            .from(companies)
            .where(eq(companies.id, companyId))
            .limit(1),
        )
      : Promise.resolve([]),
    // Today's sales only for the owner's header stat — aggregate in SQL
    // instead of loading every order of the day.
    isOwnerRole
      ? cachedRows(`pos:today-sales:${companyId}:${warehouseId}:${todayStart.toISOString().slice(0, 10)}`, 10, () =>
          db
            .select({ total: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)` })
            .from(posOrders)
            .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, warehouseId), eq(posOrders.status, "Completed"), gte(posOrders.createdAt, todayStart))),
        )
      : Promise.resolve([{ total: 0 }]),
  ]);

  const floorLayoutRow = floorLayoutRows[0];
  const companyLoyaltyRow = companyLoyaltyRows[0];
  const categoryNameById = new Map(allCategories.map((c) => [c.id, c.name]));
  const itemById = new Map(allInventoryItems.map((i) => [i.id, i]));
  // Menu items' own `warehouseId` is which outlet's stock a tracked item
  // deducts from (see menu-manager.tsx), unrelated to the outlet this
  // page is scoped to, keep the name lookup company-wide.
  const stockWarehouseNameById = new Map(allOutlets.map((w) => [w.id, w.name]));

  const activeMenuItems = needTerminalTab
    ? saleMenuItems.filter((m) => m.isActive && !m.isImported)
    : needMenuTab
      ? allMenuItems.filter((m) => m.isActive && !m.isImported)
      : [];

  // ---------- Floor: open tabs + their line stats + takeaway tickets ----------
  const openOrderIdByTableId = new Map(
    openOrdersAtOutlet.filter((o): o is typeof o & { tableId: number } => o.tableId !== null).map((o) => [o.tableId, o.id]),
  );
  const openOrderIds = openOrdersAtOutlet.map((order) => order.id);
  const openOrderByTableId = new Map(openOrdersAtOutlet.filter((order) => order.tableId !== null).map((order) => [order.tableId as number, order]));
  const recentOrderIds = recentOrders.map((o) => o.id);

  // Second parallel batch: only the dependent line rows (open tabs or history).
  const [openOrderLines, linesRows] = await Promise.all([
    openOrderIds.length
      ? db
          .select({ orderId: posOrderLines.orderId, kitchenStatus: posOrderLines.kitchenStatus })
          .from(posOrderLines)
          .where(inArray(posOrderLines.orderId, openOrderIds))
      : Promise.resolve([]),
    recentOrderIds.length ? db.select().from(posOrderLines).where(inArray(posOrderLines.orderId, recentOrderIds)) : Promise.resolve([]),
  ]);

  const openLineStats = new Map<number, { items: number; ready: number }>();
  for (const line of openOrderLines) {
    const stats = openLineStats.get(line.orderId) ?? { items: 0, ready: 0 };
    stats.items += 1;
    if (line.kitchenStatus === "Ready" || line.kitchenStatus === "Served") stats.ready += 1;
    openLineStats.set(line.orderId, stats);
  }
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

  // ---------- Today's stat, for the owner-only header pill ----------
  const todaysSalesCents = Number(todaySalesRows[0]?.total ?? 0);

  // Loyalty program (Phase 27). Off by default, a company opts in from
  // ERP Settings, so most companies get null here and the checkout
  // forms render no loyalty UI at all.
  const loyaltySettings = companyLoyaltyRow
    ? { enabled: companyLoyaltyRow.loyaltyEnabled, earnRateCents: companyLoyaltyRow.loyaltyEarnRateCents, redeemValueCents: companyLoyaltyRow.loyaltyRedeemValueCents }
    : null;

  // ---------- Menu tab derived values ----------
  const revenueAccountRows = allAccountRows.filter((a) => a.accountType === "Revenue");
  const defaultRevenueAccountId = allAccountRows.find((a) => a.code === "4101" && a.accountType === "Revenue")?.id ?? null;
  const defaultInventoryAccountId = allAccountRows.find((a) => a.code === "1105" && a.accountType === "Asset")?.id ?? null;
  const defaultCogsAccountId = allAccountRows.find((a) => a.code === "5101" && a.accountType === "Expense")?.id ?? null;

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
          initialTab={activeTab}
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
