// Baseline the Drizzle migration journal for a database whose schema already exists.
//
// The Supabase database already contains the full schema (74 public tables, exactly the set the
// migrations create) but drizzle.__drizzle_migrations is empty - typically because the schema was
// applied with `drizzle-kit push` instead of `migrate`. Running `migrate` then re-creates existing
// tables and fails.
//
// This script records each migration as already applied, without touching any data:
//   hash = sha256(sql file content), created_at = journal entry `when`
// which is exactly what drizzle-orm's own migrator writes.
//
// Usage: DATABASE_URL=... node baseline-migrations.mjs [--hashes-only]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const migrationsFolder = path.join(repo, 'packages', 'db', 'drizzle');
const journalPath = path.join(migrationsFolder, 'meta', '_journal.json');
const hashesOnly = process.argv.includes('--hashes-only');

if (!fs.existsSync(journalPath)) {
  console.error(`BASELINE: journal not found at ${journalPath}`);
  process.exit(2);
}

const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8'));
const migrations = journal.entries.map((entry) => {
  const file = path.join(migrationsFolder, `${entry.tag}.sql`);
  const sql = fs.readFileSync(file, 'utf8');
  return {
    tag: entry.tag,
    when: entry.when,
    hash: crypto.createHash('sha256').update(sql).digest('hex'),
    tables: [...sql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?"([a-z_]+)"/gi)].map((m) => m[1]),
  };
});
const expectedTables = new Set(migrations.flatMap((m) => m.tables));

console.log(`BASELINE migrations in journal: ${migrations.length}`);
console.log(`BASELINE tables expected by migrations: ${expectedTables.size}`);

if (hashesOnly) {
  for (const m of migrations.slice(0, 3)) console.log(`  ${m.tag}  when=${m.when}  hash=${m.hash.slice(0, 16)}…`);
  process.exit(0);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('BASELINE: DATABASE_URL is not set');
  process.exit(2);
}

const postgres = (await import('postgres')).default;
let sql = null;
try {
  sql = postgres(url, { max: 1, connect_timeout: 12, ssl: 'require' });

  const [who] = await sql`select current_database() as db, current_user as usr`;
  console.log(`BASELINE connected: db=${who.db} user=${who.usr}`);

  await sql`create schema if not exists drizzle`;
  await sql`create table if not exists drizzle.__drizzle_migrations (
    id serial primary key,
    hash text not null,
    created_at bigint
  )`;

  const actualRows = await sql`select table_name from information_schema.tables where table_schema = 'public'`;
  if (actualRows.length === 0) {
    console.log('BASELINE: the database is empty - nothing to baseline; run the migrations normally.');
    process.exit(0);
  }
  const actualTables = new Set(actualRows.map((r) => r.table_name));
  const missing = [...expectedTables].filter((t) => !actualTables.has(t));
  const extra = [...actualTables].filter((t) => !expectedTables.has(t));
  console.log(`BASELINE public tables now: ${actualTables.size} (expected ${expectedTables.size})`);
  if (missing.length) console.log(`BASELINE missing tables: ${missing.join(', ')}`);
  if (extra.length) console.log(`BASELINE extra tables (kept, not touched): ${extra.join(', ')}`);

  if (missing.length) {
    console.error('BASELINE aborted: the database schema is missing tables the migrations create.');
    console.error('Do not baseline this database; apply the migrations on a fresh database instead.');
    process.exit(3);
  }

  const existing = await sql`select hash from drizzle.__drizzle_migrations`;
  const existingHashes = new Set(existing.map((r) => r.hash));
  let inserted = 0;
  for (const migration of migrations) {
    if (existingHashes.has(migration.hash)) continue;
    await sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${migration.hash}, ${migration.when})`;
    inserted += 1;
  }
  const [count] = await sql`select count(*)::int as n from drizzle.__drizzle_migrations`;
  console.log(`BASELINE recorded ${inserted} migration(s); journal now has ${count.n}/${migrations.length}.`);
  if (count.n === migrations.length) {
    console.log('BASELINE OK - the journal matches the schema. Running migrate will now be a no-op.');
  } else {
    console.log('BASELINE WARNING - journal is not complete; inspect the database before continuing.');
  }
  process.exit(0);
} catch (error) {
  console.error(`BASELINE FAILED code=${error.code ?? '-'} :: ${error.message}`);
  process.exit(1);
} finally {
  if (sql) { try { await sql.end({ timeout: 2 }); } catch {} }
}
