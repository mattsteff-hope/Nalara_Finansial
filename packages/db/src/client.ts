import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { PgDatabase } from "drizzle-orm/pg-core";
import postgres from "postgres";
import * as schema from "./schema";
import { SCALAR_DATE_TIME_OIDS, dateTimeWireSerializer } from "./serializers";

// DATABASE_URL points at the Supabase-hosted Postgres instance (Supabase
// used here purely as the Postgres host, see the project's tech-stack
// guide - auth goes through NextAuth.js, not Supabase Auth).
//
// Required at build time too (not just runtime): NextAuth's DrizzleAdapter
// inspects `db`'s type when `src/auth.ts` is evaluated, and Next.js
// imports route modules during `next build` to determine static/dynamic
// output even for routes that are never rendered at build time. The
// `postgres()` client below does not open a real network connection until
// a query actually runs, so a syntactically-valid placeholder URL is
// enough to get through `next build` in an environment that doesn't have
// the real Supabase credentials yet, see .env.example.
const connectionString: string = process.env.DATABASE_URL ?? "";

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local and fill in your Supabase connection string.",
  );
}

export type Database = PostgresJsDatabase<typeof schema>;

/**
 * Cloudflare Workers cannot reuse an I/O object (a TCP socket here) created
 * while handling a different request: "Cannot perform I/O on behalf of a
 * different request". A module-scope `postgres()` client therefore breaks on
 * the second request that hits it.
 *
 * OpenNext runs every request inside `AsyncLocalStorage.run({ env, ctx, cf })`
 * and exposes that per-request store through `globalThis[Symbol.for("__cloudflare-context__")]`
 * (see the generated `.open-next/cloudflare/init.js`). We use that store object
 * as a WeakMap key, so each request gets its own client - no `enterWith()` (not
 * implemented in workerd), no module-scope singleton.
 */
const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for("__cloudflare-context__");
const clientsByRequest = new WeakMap<object, Database>();
let fallbackClient: Database | null = null;

function requestContextKey(): object | null {
  const context = (globalThis as Record<symbol, unknown>)[CLOUDFLARE_CONTEXT_SYMBOL];
  return context && typeof context === "object" ? (context as object) : null;
}

export function getDb(): Database {
  const key = requestContextKey();
  if (key) {
    const existing = clientsByRequest.get(key);
    if (existing) return existing;
  } else if (fallbackClient) {
    // Build time / tests (no Cloudflare request context): one lazy client is fine.
    return fallbackClient;
  }

  // Each request gets its own pool (see the WeakMap above). A single
  // connection serialised every query — the POS page runs ~15 independent
  // queries and each Supabase round trip is ~250-350ms, so max: 1 alone cost
  // 4-6s per navigation. 5 connections lets Promise.all batches actually run
  // in parallel while staying well under the Supabase pooler's limit (15).
  // Connections are request-scoped (see above) and cannot be reused by another
  // request, so long idle timeouts only hold Supabase pooler slots open after
  // the response. 5s is long enough for a multi-wave page render while
  // releasing the slots promptly under load.
  const client = postgres(connectionString, { max: 5, idle_timeout: 5, connect_timeout: 10 });
  const instance = drizzle(client, { schema });
  // Drizzle installs identity date/time serializers on the postgres.js client
  // so its typed columns do the encoding themselves. Raw SQL passed to
  // db.execute(sql`...`) has no column encoder, so a Date would reach
  // postgres.js unconverted and crash. Restore string-producing serializers for
  // the scalar date/time OIDs Drizzle replaced (typed values are already
  // strings and pass through unchanged).
  const pgOptions = (client as unknown as { options?: { serializers?: Record<string, (value: unknown) => unknown> } }).options;
  if (pgOptions?.serializers) {
    for (const oid of SCALAR_DATE_TIME_OIDS) {
      pgOptions.serializers[oid] = dateTimeWireSerializer;
    }
  }

  if (key) {
    clientsByRequest.set(key, instance);
  } else {
    fallbackClient = instance;
  }
  return instance;
}

/**
 * Backwards-compatible `db` export: every property access resolves to the
 * request-scoped drizzle instance, so all existing call sites keep working.
 */
export const db = new Proxy({} as Database, {
  get(_target, property, receiver) {
    const instance = getDb() as unknown as Record<string | symbol, unknown>;
    const value = Reflect.get(instance, property, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
  // Auth.js's DrizzleAdapter detects the database with `is(db, PgDatabase)` (an
  // instanceof check), which walks the prototype chain - expose the real one.
  getPrototypeOf() {
    return PgDatabase.prototype;
  },
});
