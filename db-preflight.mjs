// Database pre-flight: check auth/network/schema WITHOUT writing anything.
// Usage: DATABASE_URL=... node db-preflight.mjs
const raw = process.env.DATABASE_URL;
if (!raw) {
  console.error('PREFLIGHT: DATABASE_URL is not set');
  process.exit(2);
}

let parsed = null;
try {
  parsed = new URL(raw);
} catch {
  console.error('PREFLIGHT: DATABASE_URL is not a valid URI');
  process.exit(2);
}

const safeUser = parsed.username || '(none)';
const safeHost = parsed.host || '(none)';
const safeDb = (parsed.pathname || '').replace(/^\//, '') || '(none)';
console.log(`PREFLIGHT target: postgresql://${safeUser}:***@${safeHost}/${safeDb}`);
console.log(`PREFLIGHT user=${safeUser} host=${safeHost} db=${safeDb}`);

if (/\[YOUR|YOUR-DATABASE-PASSWORD|\[PASSWORD\]/i.test(raw)) {
  console.error('PREFLIGHT: the URI still contains a password placeholder. Replace it with the real database password.');
  process.exit(3);
}
if (/@db\./.test(raw)) {
  console.error('PREFLIGHT: direct db.<ref>.supabase.co is IPv6-only. Use the Session pooler host aws-0-<region>.pooler.supabase.com:5432.');
  process.exit(3);
}

const postgres = (await import('postgres')).default;
let sql = null;
try {
  sql = postgres(raw, { max: 1, connect_timeout: 12, ssl: 'require' });
  const [who] = await sql`select current_database() as db, current_user as usr, version() as ver`;
  console.log('PREFLIGHT auth: OK');
  console.log(`PREFLIGHT database=${who.db} user=${who.usr}`);
  console.log(`PREFLIGHT server=${String(who.ver).split(' ').slice(0, 2).join(' ')}`);

  const [tables] = await sql`select count(*)::int as n from information_schema.tables where table_schema = 'public'`;
  console.log(`PREFLIGHT public tables: ${tables.n}`);

  let applied = null;
  try {
    const [row] = await sql`select count(*)::int as n from drizzle.__drizzle_migrations`;
    applied = row.n;
  } catch {
    applied = 'no drizzle migrations table yet';
  }
  console.log(`PREFLIGHT drizzle migrations applied: ${applied}`);
  process.exit(0);
} catch (error) {
  console.error(`PREFLIGHT FAILED code=${error.code ?? '-'} :: ${error.message}`);
  if (error.code === '28P01') console.error('PREFLIGHT hint: password rejected - reset it in Supabase (Project Settings -> Database) and copy the Session pooler URI again.');
  if (['ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'ECONNREFUSED'].includes(error.code)) console.error('PREFLIGHT hint: cannot reach the host - use the Session pooler host, and check the database is not paused.');
  if (error.code === '42501') console.error('PREFLIGHT hint: permission denied - use the postgres.<project-ref> user.');
  process.exit(1);
} finally {
  if (sql) { try { await sql.end({ timeout: 2 }); } catch {} }
}
