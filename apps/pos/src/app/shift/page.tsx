import { redirect } from "next/navigation";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import { posOrders, posShifts } from "@nalara/db/schema";
import { requireSession, canOperatePos, isManagerRole } from "@nalara/auth";
import { getActiveOutlets } from "@/lib/outlets";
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
  const outlets = (await getActiveOutlets(companyId))
    .map((outlet) => ({ id: outlet.id, name: outlet.name }))
    .sort((a, b) => a.id - b.id);
  if (outlets.length === 0) redirect("/");
  const outlet = outlets.find((row) => row.id === requestedOutletId) ?? outlets.find((row) => row.id === session.user.warehouseId) ?? outlets[0];

  const [openShiftRows, historyRows] = await Promise.all([
    db
      .select()
      .from(posShifts)
      .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, outlet.id), eq(posShifts.status, "Open")))
      .limit(1),
    db
      .select()
      .from(posShifts)
      .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, outlet.id), eq(posShifts.status, "Closed")))
      .orderBy(desc(posShifts.closedAt))
      .limit(8),
  ]);
  const [openShiftRow] = openShiftRows;

  let summary = { orders: 0, totalCents: 0, cashCents: 0, cardCents: 0, qrisCents: 0, otherCents: 0 };
  if (openShiftRow) {
    // Aggregate the shift's orders in SQL instead of streaming every order row
    // into the Worker just to add them up.
    const [summaryRow] = await db
      .select({
        orders: sql<number>`count(*)`,
        totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        cashCents: sql<number>`coalesce(sum(${posOrders.totalCents}) filter (where ${posOrders.paymentMethod} = 'Cash'), 0)`,
        cardCents: sql<number>`coalesce(sum(${posOrders.totalCents}) filter (where ${posOrders.paymentMethod} = 'Card'), 0)`,
        qrisCents: sql<number>`coalesce(sum(${posOrders.totalCents}) filter (where ${posOrders.paymentMethod} = 'QRIS'), 0)`,
        otherCents: sql<number>`coalesce(sum(${posOrders.totalCents}) filter (where ${posOrders.paymentMethod} is null or ${posOrders.paymentMethod} not in ('Cash','Card','QRIS')), 0)`,
      })
      .from(posOrders)
      .where(
        and(
          eq(posOrders.companyId, companyId),
          eq(posOrders.warehouseId, outlet.id),
          eq(posOrders.status, "Completed"),
          gte(posOrders.closedAt, openShiftRow.openedAt),
        ),
      );
    summary = {
      orders: Number(summaryRow?.orders ?? 0),
      totalCents: Number(summaryRow?.totalCents ?? 0),
      cashCents: Number(summaryRow?.cashCents ?? 0),
      cardCents: Number(summaryRow?.cardCents ?? 0),
      qrisCents: Number(summaryRow?.qrisCents ?? 0),
      otherCents: Number(summaryRow?.otherCents ?? 0),
    };
  }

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
