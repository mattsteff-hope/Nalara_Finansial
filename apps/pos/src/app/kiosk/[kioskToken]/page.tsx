import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { posCategories, posMenuItems, warehouses } from "@nalara/db/schema";
import { KioskOrderForm } from "./kiosk-order-form";

/**
 * The self-order kiosk (Phase 26): a public page with no session at
 * all, gated entirely by the outlet's random kioskToken (see the
 * schema header comment on warehouses.kioskToken for why it's a random
 * slug and not the outlet's serial id — this page is exactly the
 * reason). Order-only per this pass's scope: submitKioskOrderAction
 * sends every line straight to the kitchen but never settles the
 * order, a staff member collects payment at the till afterwards.
 */
export default async function KioskPage({ params }: PageProps<"/kiosk/[kioskToken]">) {
  const { kioskToken } = await params;

  const [outlet] = await db.select().from(warehouses).where(and(eq(warehouses.kioskToken, kioskToken), eq(warehouses.isActive, true))).limit(1);
  if (!outlet) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <p className="text-sm text-muted-foreground">This kiosk link is no longer active, please ask a staff member.</p>
      </main>
    );
  }

  const [categories, menuItems] = await Promise.all([
    db.select().from(posCategories).where(and(eq(posCategories.companyId, outlet.companyId), eq(posCategories.isActive, true))).orderBy(posCategories.sortOrder, posCategories.name),
    db.select().from(posMenuItems).where(and(eq(posMenuItems.companyId, outlet.companyId), eq(posMenuItems.isActive, true), eq(posMenuItems.isImported, false))).orderBy(posMenuItems.sortOrder, posMenuItems.name),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
      <KioskOrderForm
        kioskToken={kioskToken}
        outletName={outlet.name}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        menuItems={menuItems.map((m) => ({ id: m.id, name: m.name, priceCents: m.priceCents, categoryId: m.categoryId }))}
      />
    </main>
  );
}
