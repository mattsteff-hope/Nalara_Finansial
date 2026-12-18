import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import { posCategories, posMenuItems, posOrderLines, posOrders, posTables } from "@nalara/db/schema";
import { requireSession, canViewKitchenDisplay, isOutletScopedRole } from "@nalara/auth";
import { getActiveOutlets } from "@/lib/outlets";
import { KitchenBoard } from "./kitchen-board";

/**
 * The Kitchen Display board (Phase 26): every Sent/Preparing/Ready line
 * across this outlet's open tabs, grouped by ticket, polling for
 * updates (see kitchen-board.tsx). A Kitchen account is pinned to its
 * own outlet with no switcher, same outlet resolution as the main POS
 * page (page.tsx) and for the same reason — a Kitchen account only ever
 * has one kitchen to run.
 */
export default async function KitchenPage({ searchParams }: PageProps<"/kitchen">) {
  const session = await requireSession();
  const companyId = session.user.companyId;

  if (!companyId) {
    return (
      <main className="flex flex-1 flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">Your account isn&apos;t linked to a company.</p>
      </main>
    );
  }
  if (!canViewKitchenDisplay(session.user.role)) {
    return (
      <main className="flex flex-1 flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">Your role can&apos;t view the Kitchen Display.</p>
      </main>
    );
  }

  const allOutlets = (await getActiveOutlets(companyId)).map((outlet) => ({ id: outlet.id, name: outlet.name }));

  const outletScoped = isOutletScopedRole(session.user.role);
  const params = await searchParams;
  const requestedOutletId = Number(params.outlet);

  let warehouseId: number | null;
  if (outletScoped) {
    warehouseId = session.user.warehouseId;
  } else if (Number.isInteger(requestedOutletId) && allOutlets.some((o) => o.id === requestedOutletId)) {
    warehouseId = requestedOutletId;
  } else {
    warehouseId = allOutlets[0]?.id ?? null;
  }

  if (warehouseId === null) {
    return (
      <main className="flex flex-1 flex-col gap-4 p-4">
        <p className="text-sm text-muted-foreground">
          {outletScoped ? "Your account isn't assigned to an outlet yet, ask your Client Admin to assign you to one in Settings." : "No outlets set up yet."}
        </p>
      </main>
    );
  }

  const [rows, outletTables] = await Promise.all([
    db
      .select({
        lineId: posOrderLines.id,
        description: posOrderLines.description,
        quantity: posOrderLines.quantity,
        kitchenStatus: posOrderLines.kitchenStatus,
        sentAt: posOrderLines.sentAt,
        orderId: posOrders.id,
        orderNumber: posOrders.orderNumber,
        orderLabel: posOrders.orderLabel,
        tableId: posOrders.tableId,
        covers: posOrders.covers,
        openedAt: posOrders.createdAt,
        station: sql<string>`coalesce(${posCategories.station}, 'Kitchen')`,
        course: sql<string>`coalesce(${posOrderLines.course}, 'Main')`,
      })
      .from(posOrderLines)
      .innerJoin(posOrders, eq(posOrderLines.orderId, posOrders.id))
      .leftJoin(posMenuItems, eq(posMenuItems.id, posOrderLines.menuItemId))
      .leftJoin(posCategories, eq(posCategories.id, posMenuItems.categoryId))
      .where(
        and(
          eq(posOrders.companyId, companyId),
          eq(posOrders.warehouseId, warehouseId),
          eq(posOrders.status, "Open"),
          inArray(posOrderLines.kitchenStatus, ["Sent", "Preparing", "Ready"]),
        ),
      )
      .orderBy(asc(posOrderLines.sentAt)),
    // Small outlet-scoped table list: load it alongside the ticket rows instead
    // of paying a second sequential Supabase round trip for table names.
    db
      .select({ id: posTables.id, name: posTables.name })
      .from(posTables)
      .where(and(eq(posTables.companyId, companyId), eq(posTables.warehouseId, warehouseId))),
  ]);

  const tableNameById = new Map(outletTables.map((table) => [table.id, table.name]));

  const ticketsByOrderId = new Map<
    number,
    { orderId: number; orderNumber: string; label: string; covers: number | null; openedAt: string; lines: { id: number; description: string; quantity: number; kitchenStatus: "Sent" | "Preparing" | "Ready"; sentAt: string | null; station: string; course: string }[] }
  >();
  for (const row of rows) {
    const ticket =
      ticketsByOrderId.get(row.orderId) ??
      {
        orderId: row.orderId,
        orderNumber: row.orderNumber,
        label: row.tableId !== null ? tableNameById.get(row.tableId) ?? row.orderNumber : row.orderLabel ?? row.orderNumber,
        covers: row.covers,
        openedAt: row.openedAt.toISOString(),
        lines: [],
      };
    ticket.lines.push({
      id: row.lineId,
      description: row.description,
      quantity: row.quantity,
      kitchenStatus: row.kitchenStatus as "Sent" | "Preparing" | "Ready",
      sentAt: row.sentAt ? row.sentAt.toISOString() : null,
      station: row.station,
      course: row.course,
    });
    ticketsByOrderId.set(row.orderId, ticket);
  }

  return (
    <main className="flex flex-1 flex-col gap-4 p-4">
      <KitchenBoard tickets={[...ticketsByOrderId.values()]} />
    </main>
  );
}
