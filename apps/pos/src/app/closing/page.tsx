import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { warehouses } from "@nalara/db/schema";
import { isKitchenOnlyRole, requireSession, canViewOwnerDashboard } from "@nalara/auth";
import { getDayClose, getDaySummary, listRecentDayCloses, todayInBusinessTimeZone } from "@/lib/pos-reports";
import { ClosingWorkspace } from "./closing-workspace";

export default async function ClosingPage({ searchParams }: PageProps<"/closing">) {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) {
    return (
      <main className="flex flex-col gap-2 p-6">
        <h1 className="font-heading text-xl font-bold">Closing</h1>
        <p className="text-sm text-muted-foreground">Your account isn&apos;t linked to a company yet.</p>
      </main>
    );
  }
  if (isKitchenOnlyRole(session.user.role)) redirect("/kitchen");
  if (!canViewOwnerDashboard(session.user.role)) redirect("/?tab=floor");

  const allOutlets = await db
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .where(and(eq(warehouses.companyId, companyId), eq(warehouses.isActive, true)))
    .orderBy(warehouses.name);
  if (allOutlets.length === 0) {
    return (
      <main className="flex flex-col gap-2 p-6">
        <h1 className="font-heading text-xl font-bold">Closing</h1>
        <p className="text-sm text-muted-foreground">Create an outlet first (Setup tab).</p>
      </main>
    );
  }

  const params = await searchParams;
  const requestedOutletId = Number(params.outlet);
  const outletScoped = session.user.role === "Waiter" || session.user.role === "Kitchen";
  let warehouseId: number;
  if (outletScoped && session.user.warehouseId) {
    warehouseId = session.user.warehouseId;
  } else if (Number.isInteger(requestedOutletId) && allOutlets.some((outlet) => outlet.id === requestedOutletId)) {
    warehouseId = requestedOutletId;
  } else {
    warehouseId = allOutlets[0].id;
  }

  const today = todayInBusinessTimeZone();
  const requestedDate = typeof params.date === "string" ? params.date : "";
  const businessDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate <= today ? requestedDate : today;

  const [summary, existingClose, recentCloses] = await Promise.all([
    getDaySummary(companyId, warehouseId, businessDate),
    getDayClose(companyId, warehouseId, businessDate),
    listRecentDayCloses(companyId, warehouseId, 10),
  ]);

  return (
    <main className="flex flex-col gap-4">
      <ClosingWorkspace
        outlets={allOutlets}
        warehouseId={warehouseId}
        businessDate={businessDate}
        today={today}
        summary={summary}
        existingClose={
          existingClose
            ? {
                id: existingClose.id,
                businessDate: existingClose.businessDate,
                orderCount: existingClose.orderCount,
                salesCents: existingClose.salesCents,
                cashSalesCents: existingClose.cashSalesCents,
                cardSalesCents: existingClose.cardSalesCents,
                qrisSalesCents: existingClose.qrisSalesCents,
                otherSalesCents: existingClose.otherSalesCents,
                discountCents: existingClose.discountCents,
                ppnCents: existingClose.ppnCents,
                cogsCents: existingClose.cogsCents,
                stockVarianceCents: existingClose.stockVarianceCents,
                openingFloatCents: existingClose.openingFloatCents,
                expectedCashCents: existingClose.expectedCashCents,
                countedCashCents: existingClose.countedCashCents,
                varianceCents: existingClose.varianceCents,
                checkedBy: existingClose.checkedBy,
                closedAt: existingClose.closedAt.toISOString(),
              }
            : null
        }
        recentCloses={recentCloses.map((close) => ({
          id: close.id,
          businessDate: close.businessDate,
          salesCents: close.salesCents,
          varianceCents: close.varianceCents,
          closedAt: close.closedAt.toISOString(),
        }))}
      />
    </main>
  );
}
