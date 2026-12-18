import { and, eq, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import { users, warehouses } from "@nalara/db/schema";
import { auth } from "@nalara/auth";

/**
 * Server-side Recopos session + sync bookkeeping.
 *
 * The Recopos Admin-Token lives in `recopos_sync_state` (one row per Nalara
 * company) so the dashboard button can sync without the token ever reaching
 * the browser. The owner connects/renews the session by pasting the cookie
 * value from their logged-in Recopos tab (see /api/recopos/session).
 */

export function authorized(request: Request) {
  const expected = process.env.RECOPOS_SYNC_TOKEN;
  if (!expected) return false;
  return request.headers.get("x-sync-token") === expected;
}

/** Owner-session auth for the dashboard "Sinkronkan Recopos" button (same scoped account only). */
export async function isTargetOwner(): Promise<boolean> {
  try {
    const session = await auth();
    const email = session?.user?.email?.toLowerCase();
    const expected = (process.env.RECOPOS_SYNC_EMAIL ?? "Apiykemang@gmail.com").trim().toLowerCase();
    return Boolean(email && email === expected && session?.user?.companyId);
  } catch {
    return false;
  }
}

/** Resolves the single Nalara account (RECOPOS_SYNC_EMAIL) that imports are allowed to write to. */
export async function resolveTarget() {
  const email = (process.env.RECOPOS_SYNC_EMAIL ?? "Apiykemang@gmail.com").trim();
  const [owner] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, companyId: users.companyId })
    .from(users)
    .where(sql`lower(${users.email}) = lower(${email})`)
    .limit(1);
  if (!owner?.companyId) return null;
  const [outlet] = await db
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .where(and(eq(warehouses.companyId, owner.companyId), eq(warehouses.isActive, true)))
    .orderBy(warehouses.id)
    .limit(1);
  if (!outlet) return null;
  return { owner, companyId: owner.companyId, outlet };
}

export async function ensureSyncState() {
  await db.execute(sql`create table if not exists recopos_sync_state (company_id integer primary key, session_token text, session_updated_at timestamptz, last_sync_at timestamptz, last_sync_message text)`);
}

export type SyncStateRow = {
  session_token?: string | null;
  session_updated_at?: string | null;
  last_sync_at?: string | null;
  last_sync_message?: string | null;
};

export async function readSyncState(companyId: number): Promise<SyncStateRow | null> {
  await ensureSyncState();
  const rows = await db.execute(sql`select session_token, session_updated_at::text as session_updated_at, last_sync_at::text as last_sync_at, last_sync_message from recopos_sync_state where company_id = ${companyId} limit 1`);
  const list = rows as unknown as SyncStateRow[];
  return list[0] ?? null;
}

export async function saveSessionToken(companyId: number, token: string) {
  await ensureSyncState();
  await db.execute(sql`insert into recopos_sync_state (company_id, session_token, session_updated_at) values (${companyId}, ${token}, now()) on conflict (company_id) do update set session_token = excluded.session_token, session_updated_at = now()`);
}

export async function clearSessionToken(companyId: number) {
  await ensureSyncState();
  await db.execute(sql`update recopos_sync_state set session_token = null, session_updated_at = now() where company_id = ${companyId}`);
}

export async function touchSync(companyId: number, message: string) {
  try {
    await ensureSyncState();
    await db.execute(sql`update recopos_sync_state set last_sync_at = now(), last_sync_message = ${message} where company_id = ${companyId}`);
  } catch {
    // bookkeeping only — never fail the import because of it
  }
}
