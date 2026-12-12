import { redirect } from "next/navigation";
import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@nalara/db";
import { posOrders, posShifts, warehouses } from "@nalara/db/schema";
import { requireSession, canOperatePos, isManagerRole } from "@nalara/auth";
import { ShiftWorkspace, type ShiftRow } from "./shift-workspace";

export const dynamic = "force-dynamic";

export default async function ShiftPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  if (!canOperatePos(session.user.role)) redirect("/");
  if (isManagerRole(session.user.role)) redirect("/?tab=floor");
  const companyId = session.user.companyId;
  if (!companyId) redirect("/");

  const params = await searchParams;
  const requestedOutletId = Number(params.outlet);
  const outlets = await db
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .where(and(eq(warehouses.companyId, companyId), eq(warehouses.isActive, true)))
    .orderBy(warehouses.id);
  if (outlets.length === 0) redirect("/");
  const outlet = outlets.find((row) => row.id === requestedOutletId) ?? outlets.find((row) => row.id === session.user.warehouseId) ?? outlets[0];

  const [openShiftRow] = await db
    .select()
    .from(posShifts)
    .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, outlet.id), eq(posShifts.status, "Open")))
    .limit(1);

  const summary = { orders: 0, totalCents: 0, cashCents: 0, cardCents: 0, qrisCents: 0, otherCents: 0 };
  if (openShiftRow) {
    const rows = await db
      .select({ totalCents: posOrders.totalCents, paymentMethod: posOrders.paymentMethod })
      .from(posOrders)
      .where(
        and(
          eq(posOrders.companyId, companyId),
          eq(posOrders.warehouseId, outlet.id),
          eq(posOrders.status, "Completed"),
          gte(posOrders.closedAt, openShiftRow.openedAt),
        ),
      );
    for (const row of rows) {
      summary.orders += 1;
      summary.totalCents += row.totalCents;
      if (row.paymentMethod === "Cash") summary.cashCents += row.totalCents;
      else if (row.paymentMethod === "Card") summary.cardCents += row.totalCents;
      else if (row.paymentMethod === "QRIS") summary.qrisCents += row.totalCents;
      else summary.otherCents += row.totalCents;
    }
  }

  const historyRows = await db
    .select()
    .from(posShifts)
    .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, outlet.id), eq(posShifts.status, "Closed")))
    .orderBy(desc(posShifts.closedAt))
    .limit(8);

  const toRow = (row: typeof openShiftRow): ShiftRow => ({
    id: row.id,
    openedByName: row.openedByName,
    openedAt: row.openedAt.toISOString(),
    openingFloatCents: row.openingFloatCents,
    closedByName: row.closedByName,
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    countedCashCents: row.countedCashCents,
    expectedCashCents: row.expectedCashCents,
    varianceCents: row.varianceCents,
  });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4">
      <ShiftWorkspace
        warehouseId={outlet.id}
        outletName={outlet.name}
        openShift={openShiftRow ? toRow(openShiftRow) : null}
        summary={summary}
        history={historyRows.map((row) => toRow(row))}
      />
    </main>
  );
}
