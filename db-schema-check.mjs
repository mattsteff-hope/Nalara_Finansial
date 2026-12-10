// Read-only database inspection for the POS signup failure.
// Usage: DATABASE_URL=... node db-schema-check.mjs
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(2);
}

const postgres = (await import("postgres")).default;
let sql = null;
try {
  sql = postgres(url, { max: 1, connect_timeout: 12, ssl: "require" });

  const warehousesColumns = await sql`
    select column_name, data_type, is_nullable, column_default
    from information_schema.columns
    where table_schema = 'public' and table_name = 'warehouses'
    order by ordinal_position
  `;
  console.log("warehouses columns:");
  for (const column of warehousesColumns) {
    console.log(`  ${column.column_name} ${column.data_type} nullable=${column.is_nullable} default=${column.column_default ?? "-"}`);
  }

  const [companies] = await sql`select count(*)::int as n from companies`;
  const [users] = await sql`select count(*)::int as n from users`;
  const [warehouses] = await sql`select count(*)::int as n from warehouses`;
  console.log(`rows: companies=${companies.n} users=${users.n} warehouses=${warehouses.n}`);

  console.log("trying the failing POS query (company_id=6, is_active=true)...");
  try {
    const rows = await sql`
      select id, name, address, phone, kiosk_token
      from warehouses
      where company_id = ${6} and is_active = ${true}
      order by name
    `;
    console.log(`query OK, ${rows.length} rows`);
  } catch (error) {
    console.log("query FAILED");
    console.log("  code:", error.code);
    console.log("  message:", error.message);
    console.log("  detail:", error.detail);
    console.log("  hint:", error.hint);
    console.log("  cause:", error.cause && error.cause.message);
  }

  console.log("trying without kiosk_token...");
  try {
    const rows = await sql`
      select id, name, address, phone
      from warehouses
      where company_id = ${6} and is_active = ${true}
      order by name
    `;
    console.log(`query OK, ${rows.length} rows`);
  } catch (error) {
    console.log("query FAILED");
    console.log("  code:", error.code);
    console.log("  message:", error.message);
  }

  process.exit(0);
} catch (error) {
  console.error(`SCHEMA CHECK FAILED code=${error.code ?? "-"} :: ${error.message}`);
  process.exit(1);
} finally {
  if (sql) { try { await sql.end({ timeout: 2 }); } catch {} }
}
