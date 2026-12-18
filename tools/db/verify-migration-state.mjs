#!/usr/bin/env node
// Read-only preflight for the Drizzle migration ledger vs. the live schema.
//
// Usage:
//   DATABASE_URL=postgresql://... node tools/db/verify-migration-state.mjs
//
// Why this exists: migration 0030 was applied to production through a one-off
// SQL maintenance route (DEPLOY.md), so it may not have a Drizzle journal row.
// 0029/0031 are the Workstream A migrations. Drizzle's migrator only looks at
// the newest applied `created_at`; if 0030 is recorded but 0029 is not, a normal
// `migrate` run silently skips 0029 forever. This script reports that condition
// (and object/journal mismatches) before anyone runs a migration.
//
// Exit codes: 0 = coherent, safe for standard `drizzle-kit migrate`; 1 = journal /
// schema mismatch needs reconciliation; 2 = configuration or connection error.
// No writes are performed.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(here, "../../packages/db/drizzle");
const journalPath = path.join(migrationsFolder, "meta", "_journal.json");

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

if (!fs.existsSync(journalPath)) {
  console.error(`migration journal not found at ${journalPath}`);
  process.exit(2);
}

const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
const migrations = journal.entries.map((entry) => {
  const filePath = path.join(migrationsFolder, `${entry.tag}.sql`);
  if (!fs.existsSync(filePath)) {
    console.error(`migration file missing for journal entry ${entry.tag}: ${filePath}`);
    process.exit(2);
  }
  const text = fs.readFileSync(filePath, "utf8");
  return {
    idx: entry.idx,
    tag: entry.tag,
    when: entry.when,
    hash: crypto.createHash("sha256").update(text).digest("hex"),
    text,
  };
});
const byWhen = new Map(migrations.map((migration) => [migration.when, migration]));
const tagOf = (prefix) => migrations.find((migration) => migration.tag.startsWith(prefix));

const m0029 = tagOf("0029_");
const m0030 = tagOf("0030_");
const m0031 = tagOf("0031_");
if (!m0029 || !m0030 || !m0031) {
  console.error("the local journal does not contain 0029, 0030 and 0031");
  process.exit(2);
}

const expected0030Indexes = [
  ...new Set([...m0030.text.matchAll(/create\s+index\s+if\s+not\s+exists\s+"?([a-z0-9_]+)"?/gi)].map((m) => m[1])),
];
const expected0031Indexes = [
  ...new Set([...m0031.text.matchAll(/create\s+index\s+"?([a-z0-9_]+)"?/gi)].map((m) => m[1])),
];
const expected0031Functions = [
  ...new Set([...m0031.text.matchAll(/create\s+(?:or\s+replace\s+)?function\s+public\.([a-z0-9_]+)/gi)].map((m) => m[1])),
];
const static0031Triggers = [
  ...new Set(
    [...m0031.text.matchAll(/create\s+(?:constraint\s+)?trigger\s+"?([a-z0-9_]+)"?\s+/gi)].map((m) => m[1]),
  ),
];
const manifestMatch = m0031.text.match(
  /select \*\s+from \(values([\s\S]*?)\) as m\(table_name, parent_table, fk_column\)/i,
);
const manifestTables = manifestMatch
  ? [...manifestMatch[1].matchAll(/\('([a-z0-9_]+)',/g)].map((m) => m[1])
  : [];
const expected0031Triggers = [
  ...new Set([...static0031Triggers, ...manifestTables.map((table) => `audit_row_${table}`)]),
];
const m0030Idempotent =
  [...m0030.text.matchAll(/create\s+(?:unique\s+)?index\s+(?!if\s+not\s+exists)/gi)].length === 0;

const sql = postgres(url, { max: 1, connect_timeout: 15, ssl: isLocal ? false : "require" });
const failures = [];
const warnings = [];
let exitCode = 0;

function block(message) {
  failures.push(message);
}
function warn(message) {
  warnings.push(message);
}

function summarizeNames(names, max = 4) {
  const shown = names.slice(0, max).join(", ");
  return names.length > max ? `${shown}, ... (+${names.length - max} more)` : shown;
}

async function main() {
  const [identity] = await sql`select current_database() as db, current_user as usr`;
  console.log(`Migration check target: db=${identity.db} user=${identity.usr}`);

  console.log(`Local journal: ${migrations.length} migrations, latest ${migrations.at(-1)?.tag ?? "(none)"}`);
  if (manifestTables.length === 0) {
    block("could not parse the A2 audit trigger manifest from 0031_foundation_guards.sql");
  }
  console.log(
    `A migration expectations: 0029 RLS/revokes; 0030 ${expected0030Indexes.length} indexes (idempotent=${m0030Idempotent}); ` +
      `0031 ${expected0031Functions.length} functions, ${expected0031Triggers.length} triggers, ${expected0031Indexes.length} indexes`,
  );

  // ---- Drizzle ledger -------------------------------------------------------
  const [ledgerReg] = await sql`select to_regclass('drizzle.__drizzle_migrations') is not null as present`;
  const ledgerPresent = Boolean(ledgerReg.present);
  let ledgerRows = [];
  if (ledgerPresent) {
    ledgerRows = await sql`
      select id, hash, created_at::text as created_at
      from drizzle.__drizzle_migrations
      order by created_at asc, id asc
    `;
  }

  const appliedByWhen = new Map();
  for (const row of ledgerRows) {
    const when = Number(row.created_at);
    if (!appliedByWhen.has(when)) appliedByWhen.set(when, []);
    appliedByWhen.get(when).push(row);
  }
  const appliedTimestamps = [...appliedByWhen.keys()];
  const latestApplied = appliedTimestamps.length > 0 ? Math.max(...appliedTimestamps) : null;
  const latestKnownApplied = [...byWhen.keys()]
    .filter((when) => appliedByWhen.has(when))
    .sort((a, b) => a - b)
    .at(-1);
  const latestKnownTag = latestKnownApplied ? byWhen.get(latestKnownApplied)?.tag : null;

  console.log(
    `Drizzle ledger: ${ledgerPresent ? `${ledgerRows.length} applied rows` : "no ledger table"}; ` +
      `latest applied ${latestKnownTag ?? "(none matched local journal)"}${latestApplied !== null && latestKnownApplied !== latestApplied ? `; unknown max timestamp ${latestApplied}` : ""}`,
  );

  if (ledgerRows.length === 0) {
    // A database with tables but no ledger cannot run `migrate` safely: it
    // would replay historical DDL. Empty/history-free databases are fine.
    const [publicTables] = await sql`
      select count(*)::int as n
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
    `;
    if (publicTables.n > 0) {
      block(
        "the database has public tables but no Drizzle migration ledger; standard migrate would replay history. Reconcile the baseline first.",
      );
    }
  }

  // Unknown ledger rows: either a migration from another branch or a changed
  // journal timestamp. Their timestamp may still determine what Drizzle skips.
  const unknownRows = ledgerRows.filter((row) => !byWhen.has(Number(row.created_at)));
  if (unknownRows.length > 0) {
    warn(
      `${unknownRows.length} ledger row(s) do not match any local journal entry: ${unknownRows
        .map((row) => row.created_at)
        .slice(0, 5)
        .join(", ")}`,
    );
  }

  // Applied local migrations: report hash drift and prefix gaps.
  const appliedLocal = migrations.filter((migration) => appliedByWhen.has(migration.when));
  for (const migration of appliedLocal) {
    const rows = appliedByWhen.get(migration.when);
    if (rows.some((row) => row.hash !== migration.hash)) {
      warn(`migration ${migration.tag} has a different hash in the ledger than in this checkout`);
    }
  }
  if (latestApplied !== null) {
    const skipped = migrations.filter(
      (migration) => migration.when <= latestApplied && !appliedByWhen.has(migration.when),
    );
    if (skipped.length > 0) {
      block(
        `Drizzle would skip older migration(s) because a newer row is applied: ${skipped
          .map((migration) => migration.tag)
          .join(", ")}. Reconcile the ledger before running migrate.`,
      );
    }
  }

  const pending = migrations.filter((migration) => latestApplied === null || migration.when > latestApplied);
  console.log(
    `Pending (by Drizzle timestamp): ${pending.length > 0 ? pending.map((migration) => migration.tag).join(", ") : "none"}`,
  );
  if (pending.length > 0) {
    console.log(
      "  Standard migrate applies every pending entry whose timestamp is newer than the latest applied; it does not check earlier gaps.",
    );
  }

  // ---- Actual schema / object state ---------------------------------------
  const [tableStats] = await sql`
    select
      count(*)::int as total,
      count(*) filter (where c.relrowsecurity)::int as rls_enabled
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  `;
  const rlsDisabled = await sql`
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
    order by c.relname
  `;
  const tableGrants = await sql`
    select grantee, table_name, privilege_type
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated')
  `;
  const columnGrants = await sql`
    select grantee, table_name, column_name, privilege_type
    from information_schema.column_privileges
    where table_schema = 'public' and grantee in ('anon', 'authenticated')
  `;
  const sequenceGrants = await sql`
    select grantee, object_name, privilege_type
    from information_schema.role_usage_grants
    where object_type = 'SEQUENCE' and object_schema = 'public' and grantee in ('anon', 'authenticated')
  `;
  const has0029 =
    tableStats.total > 0 &&
    rlsDisabled.length === 0 &&
    tableGrants.length === 0 &&
    columnGrants.length === 0 &&
    sequenceGrants.length === 0;

  const indexRows = await sql`select indexname from pg_indexes where schemaname = 'public'`;
  const actualIndexes = new Set(indexRows.map((row) => row.indexname));
  const missing0030Indexes = expected0030Indexes.filter((name) => !actualIndexes.has(name));
  const expected0031IndexList = expected0031Indexes.filter((name) => !actualIndexes.has(name));
  const has0030 = missing0030Indexes.length === 0;

  const [auditEventsReg] = await sql`select to_regclass('public.audit_events') as name`;
  const hasAuditEvents = Boolean(auditEventsReg.name);
  const txidColumn = await sql`
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'audit_log' and column_name = 'txid'
  `;
  const hasTxid = txidColumn.length > 0;
  const functionRows = await sql`
    select p.proname as name
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  `;
  const actualFunctions = new Set(functionRows.map((row) => row.name));
  const missingFunctions = expected0031Functions.filter((name) => !actualFunctions.has(name));
  const [viewReg] = await sql`select to_regclass('public.audit_events_resolved') as name`;
  const hasView = Boolean(viewReg.name);
  const triggerRows = await sql`
    select t.tgname as name
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and not t.tgisinternal
  `;
  const actualTriggers = new Set(triggerRows.map((row) => row.name));
  const missingTriggers = expected0031Triggers.filter((name) => !actualTriggers.has(name));
  const has0031 =
    hasAuditEvents &&
    hasTxid &&
    missingFunctions.length === 0 &&
    hasView &&
    missingTriggers.length === 0 &&
    expected0031IndexList.length === 0;
  const any0031Object =
    hasAuditEvents ||
    hasTxid ||
    expected0031Functions.some((name) => actualFunctions.has(name)) ||
    hasView ||
    expected0031Triggers.some((name) => actualTriggers.has(name)) ||
    expected0031Indexes.some((name) => actualIndexes.has(name));

  console.log(
    `Schema state: 0029 RLS ${tableStats.rls_enabled}/${tableStats.total}; 0030 indexes ${expected0030Indexes.length - missing0030Indexes.length}/${expected0030Indexes.length}; 0031 guard objects ${has0031 ? "complete" : "incomplete"}`,
  );
  if (tableGrants.length || columnGrants.length || sequenceGrants.length) {
    console.log(
      `  anon/authenticated grants remain: table=${tableGrants.length}, column=${columnGrants.length}, sequence=${sequenceGrants.length}`,
    );
  }
  const applied0031 = appliedByWhen.has(m0031.when);
  const show0031Details = applied0031 || any0031Object;
  if (appliedByWhen.has(m0030.when) && missing0030Indexes.length > 0) {
    console.log(`  0030 indexes missing: ${summarizeNames(missing0030Indexes)}`);
  }
  if (show0031Details) {
    if (missingFunctions.length > 0) {
      console.log(`  0031 functions missing (${missingFunctions.length}): ${summarizeNames(missingFunctions)}`);
    }
    if (missingTriggers.length > 0) {
      console.log(`  0031 triggers missing (${missingTriggers.length}): ${summarizeNames(missingTriggers)}`);
    }
    if (expected0031IndexList.length > 0) {
      console.log(`  0031 indexes missing (${expected0031IndexList.length}): ${summarizeNames(expected0031IndexList)}`);
    }
  }

  // ---- Reconcile applied flags against actual state ------------------------
  for (const [migration, applied, state, description] of [
    [m0029, appliedByWhen.has(m0029.when), has0029, "0029 RLS/revokes"],
    [m0030, appliedByWhen.has(m0030.when), has0030, "0030 indexes"],
    [m0031, applied0031, has0031, "0031 guard objects"],
  ]) {
    if (applied && !state) {
      block(`${description} is marked applied in Drizzle but the schema is incomplete; standard migrate will skip it.`);
    }
  }

  // An unrecorded 0029/0030 is safe to replay only because those migrations are
  // written idempotently. An unrecorded 0031 would fail on CREATE TABLE and must
  // be reconciled by an operator.
  const pending0030 = pending.includes(m0030);
  if (pending0030 && has0030) {
    if (m0030Idempotent) {
      warn(
        "0030 is pending in Drizzle but its indexes already exist; every CREATE INDEX in 0030 uses IF NOT EXISTS, so migrate can safely record it.",
      );
    } else {
      block("0030 is pending but its indexes already exist and the migration is not idempotent; it will collide.");
    }
  }

  const pending0029 = pending.includes(m0029);
  if (pending0029 && has0029) {
    warn("0029 is pending in Drizzle but RLS/revokes already appear applied; its statements are idempotent.");
  }

  if (pending.includes(m0031) && any0031Object) {
    block(
      "0031 is pending in Drizzle but one or more 0031 objects already exist; standard migrate would fail on its non-idempotent CREATE TABLE/ADD COLUMN.",
    );
  }

  // ---- Report --------------------------------------------------------------
  console.log("");
  if (warnings.length > 0) {
    console.log("Warnings:");
    for (const warning of warnings) console.log(`- ${warning}`);
  }
  if (failures.length > 0) {
    exitCode = 1;
    console.log("Blockers:");
    for (const failure of failures) console.log(`- ${failure}`);
    console.log("");
    console.log("MIGRATION LEDGER CHECK: FAILED - reconcile before running drizzle-kit migrate.");
  } else {
    console.log("MIGRATION LEDGER CHECK: OK");
    if (pending.length > 0) {
      console.log("Standard Drizzle migrate can apply the pending entries listed above.");
    } else {
      console.log("The Drizzle ledger is up to date with the local journal.");
    }
  }
}

try {
  await main();
} catch (error) {
  console.error(`MIGRATION CHECK ERROR: code=${error.code ?? "-"} ${error.message}`);
  exitCode = 2;
} finally {
  try {
    await sql.end({ timeout: 2 });
  } catch {}
}
process.exit(exitCode);
