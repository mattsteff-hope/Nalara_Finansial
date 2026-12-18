import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { warehouses } from "@nalara/db/schema";
import { cachedRows, invalidateCachedRows } from "@/lib/edge-cache";

export type ActiveOutlet = {
  id: number;
  name: string;
  address: string | null;
  phone: string | null;
  kioskToken: string | null;
};

const outletCacheKey = (companyId: number) => `pos:outlets:${companyId}`;

/**
 * The active-outlet list is read at the top of almost every POS page before
 * that page's own data queries. Caching it removes a full Supabase round trip
 * from every navigation (the dashboard alone paid ~250-350ms for this).
 * Outlet create/update actions call invalidateActiveOutlets(), so changes show
 * up immediately on the same Worker and within the short TTL elsewhere.
 */
export function getActiveOutlets(companyId: number): Promise<ActiveOutlet[]> {
  return cachedRows<ActiveOutlet[]>(outletCacheKey(companyId), 30, () =>
    db
      .select({
        id: warehouses.id,
        name: warehouses.name,
        address: warehouses.address,
        phone: warehouses.phone,
        kioskToken: warehouses.kioskToken,
      })
      .from(warehouses)
      .where(and(eq(warehouses.companyId, companyId), eq(warehouses.isActive, true)))
      .orderBy(warehouses.name),
  );
}

export async function invalidateActiveOutlets(companyId: number): Promise<void> {
  await invalidateCachedRows(outletCacheKey(companyId));
}
