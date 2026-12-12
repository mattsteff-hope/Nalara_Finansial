import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { warehouses } from "@nalara/db/schema";
import { isKitchenOnlyRole, requireSession, canViewOwnerDashboard } from "@nalara/auth";
import {
  getMarginReport,
  getReceivingReport,
  getSalesReport,
  getStockVarianceReport,
  type SalesGroup,
} from "@/lib/pos-reports";
import { ReportsWorkspace } from "./reports-workspace";

const SALES_GROUPS: SalesGroup[] = ["day", "category", "item", "payment"];

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) {
    return (
      <main className="flex flex-col gap-2 p-6">
        <h1 className="font-heading text-xl font-bold">Reports</h1>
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
        <h1 className="font-heading text-xl font-bold">Reports</h1>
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

  const requestedDays = Number(params.days);
  const days = requestedDays === 7 || requestedDays === 30 || requestedDays === 90 ? requestedDays : 30;
  const requestedGroup = typeof params.group === "string" ? (params.group as SalesGroup) : "day";
  const groupBy: SalesGroup = SALES_GROUPS.includes(requestedGroup) ? requestedGroup : "day";

  const [sales, margin, stockVariance, receiving] = await Promise.all([
    getSalesReport(companyId, warehouseId, days, groupBy),
    getMarginReport(companyId, warehouseId, days),
    getStockVarianceReport(companyId, warehouseId, 15),
    getReceivingReport(companyId, warehouseId, 15),
  ]);

  return (
    <main className="flex flex-col gap-4">
      <ReportsWorkspace
        outlets={allOutlets}
        warehouseId={warehouseId}
        days={days}
        groupBy={groupBy}
        sales={sales}
        margin={margin}
        stockVariance={stockVariance}
        receiving={receiving}
      />
    </main>
  );
}
