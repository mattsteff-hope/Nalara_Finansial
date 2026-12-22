import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { posFloorLayouts, posTables, warehouses } from "@nalara/db/schema";
import { requireSession, canManagePosSetup } from "@nalara/auth";
import { FloorLayoutEditor, type FloorEditorTable } from "../floor-layout-editor";

export const dynamic = "force-dynamic";

/**
 * Floor-plan editor (Phase 36): upload a photo/sketch of the outlet floor and
 * drag the tables onto it. The Floor tab renders that photo with the tables at
 * their saved positions. Gated to owner/manager (canManagePosSetup).
 */
export default async function FloorLayoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  if (!canManagePosSetup(session.user.role)) redirect("/");
  const companyId = session.user.companyId;
  if (!companyId) redirect("/");

  const params = await searchParams;
  const requestedOutletId = Number(params.outlet);

  const outlets = await db
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .where(and(eq(warehouses.companyId, companyId), eq(warehouses.isActive, true)))
    .orderBy(warehouses.id);

  const outlet = outlets.find((row) => row.id === requestedOutletId) ?? outlets[0];
  if (!outlet) redirect("/");

  const [rows, layoutRows] = await Promise.all([
    db
      .select()
      .from(posTables)
      .where(and(eq(posTables.companyId, companyId), eq(posTables.warehouseId, outlet.id)))
      .orderBy(posTables.sortOrder, posTables.name),
    db
      .select()
      .from(posFloorLayouts)
      .where(and(eq(posFloorLayouts.companyId, companyId), eq(posFloorLayouts.warehouseId, outlet.id)))
      .limit(1),
  ]);

  const tables: FloorEditorTable[] = rows.map((table) => ({
    id: table.id,
    name: table.name,
    seats: table.seats,
    shape: table.shape,
    floorX: table.floorX,
    floorY: table.floorY,
    rotation: table.rotation,
  }));

  const layoutRow = layoutRows[0];

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <Link href={`/?outlet=${outlet.id}`} className="text-sm text-brand underline-offset-4 hover:underline">
          ← Back to POS
        </Link>
      </div>
      <FloorLayoutEditor
        warehouseId={outlet.id}
        outletName={outlet.name}
        tables={tables}
        initialLayout={
          layoutRow
            ? { dataUrl: layoutRow.imageData, width: layoutRow.imageWidth, height: layoutRow.imageHeight }
            : null
        }
      />
    </main>
  );
}
