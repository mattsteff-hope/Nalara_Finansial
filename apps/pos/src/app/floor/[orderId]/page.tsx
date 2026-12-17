import { notFound } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@nalara/db";
import { chartOfAccounts, companies, posCategories, posMenuItems, posOrderLines, posOrders, posTables, warehouses } from "@nalara/db/schema";
import { requireSession, canOperatePos, isOutletScopedRole } from "@nalara/auth";
import { FloorTicket } from "./floor-ticket";
import { getPosSettings } from "@/lib/pos-settings";
import { OfflineBanner } from "../../offline-support";
import { OfflineSync } from "../../offline-sync";

/**
 * A single tab's ticket screen (Phase 26): add items, send them to the
 * kitchen, move or split the table, and settle the bill when it's time
 * to pay. openPosOrderAction/splitOrderAction both redirect here once a
 * tab exists, this is the only screen an open order is actually worked
 * from, the Floor tab's grid (floor-grid.tsx) is just the entry point.
 */
export default async function FloorTicketPage({ params }: PageProps<"/floor/[orderId]">) {
  const { orderId: orderIdParam } = await params;
  const orderId = Number(orderIdParam);
  if (!Number.isInteger(orderId)) notFound();

  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) notFound();

  const [order] = await db.select().from(posOrders).where(and(eq(posOrders.id, orderId), eq(posOrders.companyId, companyId))).limit(1);
  if (!order) notFound();

  if (!canOperatePos(session.user.role)) {
    return (
      <main className="flex flex-1 flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">Your role can&apos;t operate the POS floor.</p>
      </main>
    );
  }
  if (isOutletScopedRole(session.user.role) && session.user.warehouseId !== order.warehouseId) {
    return (
      <main className="flex flex-1 flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">You can only work with your own outlet&apos;s tables and tickets.</p>
      </main>
    );
  }

  const [lines, activeMenuItems, activeCategories, assetAccountRows, outlet, otherTables, companyLoyaltyRows, otherOpenOrders, posSettings, companyRows] = await Promise.all([
    db.select().from(posOrderLines).where(eq(posOrderLines.orderId, orderId)).orderBy(posOrderLines.sortOrder, posOrderLines.id),
    db.select().from(posMenuItems).where(and(eq(posMenuItems.companyId, companyId), eq(posMenuItems.isActive, true), eq(posMenuItems.isImported, false))).orderBy(posMenuItems.sortOrder, posMenuItems.name),
    db.select().from(posCategories).where(and(eq(posCategories.companyId, companyId), eq(posCategories.isActive, true))).orderBy(posCategories.sortOrder, posCategories.name),
    db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.accountType, "Asset"), eq(chartOfAccounts.isActive, true))).orderBy(chartOfAccounts.code),
    db.select({ id: warehouses.id, name: warehouses.name }).from(warehouses).where(eq(warehouses.id, order.warehouseId)).limit(1),
    db
      .select({ id: posTables.id, name: posTables.name, status: posTables.status })
      .from(posTables)
      .where(and(eq(posTables.companyId, companyId), eq(posTables.warehouseId, order.warehouseId), eq(posTables.isActive, true))),
    db
      .select({ loyaltyEnabled: companies.loyaltyEnabled, loyaltyEarnRateCents: companies.loyaltyEarnRateCents, loyaltyRedeemValueCents: companies.loyaltyRedeemValueCents })
      .from(companies)
      .where(eq(companies.id, companyId))
      .limit(1),
    // P4: the other open tabs at this outlet, for the merge-tables control.
    db
      .select({ id: posOrders.id, orderNumber: posOrders.orderNumber, orderLabel: posOrders.orderLabel, tableId: posOrders.tableId })
      .from(posOrders)
      .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, order.warehouseId), eq(posOrders.status, "Open"), ne(posOrders.id, order.id)))
      .orderBy(posOrders.id),
    getPosSettings(companyId, order.warehouseId),
    db.select({ name: companies.name }).from(companies).where(eq(companies.id, companyId)).limit(1),
  ]);
  const tableNameById = new Map(otherTables.map((table) => [table.id, table.name]));
  const mergeTargets = otherOpenOrders.map((target) => ({
    id: target.id,
    label: target.orderLabel ?? (target.tableId !== null ? tableNameById.get(target.tableId) ?? null : null) ?? target.orderNumber,
  }));
  const companyRow = companyRows[0];

  const companyLoyaltyRow = companyLoyaltyRows[0];
  // Loyalty program (Phase 27). Off by default, most companies get null
  // here and the settle form renders no loyalty UI at all.
  const loyaltySettings = companyLoyaltyRow
    ? { enabled: companyLoyaltyRow.loyaltyEnabled, earnRateCents: companyLoyaltyRow.loyaltyEarnRateCents, redeemValueCents: companyLoyaltyRow.loyaltyRedeemValueCents }
    : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4">
      <OfflineBanner />
      <OfflineSync />
      <FloorTicket
        order={{
          id: order.id,
          orderNumber: order.orderNumber,
          orderLabel: order.orderLabel,
          tableId: order.tableId,
          status: order.status as "Open" | "Completed" | "Voided" | "Cancelled",
        }}
        outletName={outlet[0]?.name ?? ""}
        companyName={companyRow?.name ?? "Nalara POS"}
        lines={lines.map((l) => ({
          id: l.id,
          description: l.description,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          amountCents: l.amountCents,
          kitchenStatus: l.kitchenStatus as "New" | "Sent" | "Preparing" | "Ready" | "Served",
        }))}
        menuItems={activeMenuItems.map((m) => ({ id: m.id, name: m.name, priceCents: m.priceCents, categoryId: m.categoryId }))}
        categories={activeCategories.filter((c) => activeMenuItems.some((m) => m.categoryId === c.id)).map((c) => ({ id: c.id, name: c.name }))}
        depositAccounts={assetAccountRows.map((a) => ({ id: a.id, code: a.code, nameEn: a.nameEn }))}
        availableTables={otherTables.filter((t) => t.id !== order.tableId && t.status === "Available").map((t) => ({ id: t.id, name: t.name }))}
        subtotalCents={order.subtotalCents}
        covers={order.covers}
        paxRequired={posSettings.paxRequired}
        taxMode={posSettings.taxMode}
        taxRateBps={posSettings.taxRateBps}
        loyaltySettings={loyaltySettings}
        mergeTargets={mergeTargets}
      />
    </main>
  );
}
