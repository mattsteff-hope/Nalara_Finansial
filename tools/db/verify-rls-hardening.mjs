#!/usr/bin/env node
// Read-only verification for the Workstream A3 / migration 0029 access lock-down.
//
// Usage:
//   DATABASE_URL=postgresql://... node tools/db/verify-rls-hardening.mjs
//
// The ERP and POS apps connect to Postgres directly as the table owner and do
// not use Supabase's Data API (PostgREST/GraphQL). The lock-down therefore
// needs to prove two things:
//   1. every public base table has RLS enabled, and
//   2. anon/authenticated have no table, column or sequence privileges in public.

import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(2);
}

let parsed;
try {
  parsed = new URL(url);
} catch {
  console.error("DATABASE_URL is not a valid URI");
  process.exit(2);
}
const isLocal = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(parsed.hostname);
const sql = postgres(url, { max: 1, connect_timeout: 15, ssl: isLocal ? false : "require" });
let exitCode = 0;

function fail(message) {
  console.error(`FAIL: ${message}`);
  exitCode = 1;
}

async function main() {
  const [identity] = await sql`select current_user as usr, current_database() as db`;
  console.log(`RLS check target: db=${identity.db} user=${identity.usr}`);

  // 1. Every public base/partition table must have RLS enabled.
  const unprotected = await sql`
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
    order by c.relname
  `;
  const [tableCounts] = await sql`
    select
      count(*)::int as total,
      count(*) filter (where c.relrowsecurity)::int as enabled
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  `;
  console.log(`RLS enabled: ${tableCounts.enabled}/${tableCounts.total} public tables`);
  if (unprotected.length > 0) {
    fail(`RLS disabled on: ${unprotected.slice(0, 20).map((r) => r.relname).join(", ")}${unprotected.length > 20 ? ", …" : ""}`);
  }

  // 2. anon/authenticated must have no table-level, column-level or sequence privileges.
  const tableGrants = await sql`
    select grantee, table_name, privilege_type
    from information_schema.role_table_grants
    where table_schema = 'public'
      and grantee in ('anon', 'authenticated')
    order by grantee, table_name, privilege_type
  `;
  const columnGrants = await sql`
    select grantee, table_name, column_name, privilege_type
    from information_schema.column_privileges
    where table_schema = 'public'
      and grantee in ('anon', 'authenticated')
    order by grantee, table_name, column_name, privilege_type
  `;
  const sequenceGrants = await sql`
    select grantee, object_name, privilege_type
    from information_schema.role_usage_grants
    where object_type = 'SEQUENCE'
      and object_schema = 'public'
      and grantee in ('anon', 'authenticated')
    order by grantee, object_name, privilege_type
  `;

  console.log(`anon/authenticated table grants: ${tableGrants.length}`);
  console.log(`anon/authenticated column grants: ${columnGrants.length}`);
  console.log(`anon/authenticated sequence grants: ${sequenceGrants.length}`);
  if (tableGrants.length > 0) {
    fail(`table grants remain: ${tableGrants.slice(0, 10).map((r) => `${r.grantee}:${r.table_name}.${r.privilege_type}`).join(", ")}`);
  }
  if (columnGrants.length > 0) {
    fail(`column grants remain: ${columnGrants.slice(0, 10).map((r) => `${r.grantee}:${r.table_name}.${r.column_name}.${r.privilege_type}`).join(", ")}`);
  }
  if (sequenceGrants.length > 0) {
    fail(`sequence grants remain: ${sequenceGrants.slice(0, 10).map((r) => `${r.grantee}:${r.object_name}.${r.privilege_type}`).join(", ")}`);
  }

  // 3. Report the schema-usage posture (informational: object revokes can make
  //    this moot, but it is useful for a Supabase Security Advisor review).
  const [schemaUsage] = await sql`
    select
      has_schema_privilege('anon', 'public', 'USAGE') as anon_usage,
      has_schema_privilege('authenticated', 'public', 'USAGE') as authenticated_usage
  `;
  console.log(
    `public schema USAGE — anon=${schemaUsage.anon_usage} authenticated=${schemaUsage.authenticated_usage} (informational; the critical check is no object privileges above)`,
  );

  // 4. The NextAuth session/token tables are never part of a company backup.
  //    They are protected by the same table-level check above; no special case.
  if (exitCode === 0) {
    console.log("RLS hardening: OK");
  } else {
    console.log("RLS hardening: FAILED");
  }
}

try {
  await main();
} catch (error) {
  console.error(`FAIL: ${error.code ?? "none"} ${error.message}`);
  exitCode = 1;
} finally {
  try {
    await sql.end({ timeout: 2 });
  } catch {}
}
process.exit(exitCode);
