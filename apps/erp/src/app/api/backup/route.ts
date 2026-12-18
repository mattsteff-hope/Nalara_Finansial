import postgres from "postgres";
import { db } from "@nalara/db";
import { auditLog } from "@nalara/db/schema";
import { requireSession, ROLES } from "@nalara/auth";
import { getServerI18n } from "@/lib/lang-server";
import { reportOperationalFailure } from "@/lib/operational-guardrails";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const AUTH_TABLES = new Set(["sessions", "accounts", "verification_tokens"]);

type ColumnMeta = { column_name: string; data_type: string; udt_name: string };
type FkMeta = { child: string; childColumn: string; parent: string; parentColumn: string };

function sanitizeIdentifier(name: string) {
  return name.replaceAll('"', "");
}

function normalizeRegclass(name: string) {
  return sanitizeIdentifier(String(name).replace(/^public\./, ""));
}

/**
 * One-button local backup (P5): streams a logical SQL dump of the caller's
 * company to the browser.
 *
 * Scope: the company row, every public table reachable from it through
 * company_id or a chain of foreign keys (so line tables like pos_order_lines
 * and journal_entry_lines are included), minus NextAuth session/token tables.
 * Tables are emitted in foreign-key order so the file restores into an empty
 * database. A DO block resets each id sequence after its table.
 *
 * Access: Client Admin (own company) or Nalara Platform Admin (?companyId=).
 */
export async function GET(request: Request) {
  const session = await requireSession();
  const { t } = await getServerI18n();
  const url = new URL(request.url);
  const isPlatformAdmin = session.user.role === ROLES.NALARA_PLATFORM_ADMIN;
  const requestedCompanyId = Number(url.searchParams.get("companyId"));
  const companyId = isPlatformAdmin && Number.isInteger(requestedCompanyId) ? requestedCompanyId : session.user.companyId;

  if (session.user.role !== ROLES.CLIENT_ADMIN && !isPlatformAdmin) {
    return new Response(t("errors.backupForbidden"), { status: 403 });
  }
  if (!companyId) return new Response(t("errors.accountNotLinked"), { status: 400 });

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return new Response(t("errors.backupDatabaseMissing"), { status: 500 });

  const sql = postgres(connectionString, { max: 1, connect_timeout: 10 });
  try {
    const [company] = await sql`select * from companies where id = ${companyId} limit 1`;
    if (!company) return new Response(t("errors.companyNotFound"), { status: 404 });

    const columnRows = await sql`
      select c.table_name, c.column_name, c.data_type, c.udt_name, c.ordinal_position
      from information_schema.columns c
      join information_schema.tables t
        on t.table_schema = c.table_schema and t.table_name = c.table_name
      where c.table_schema = 'public'
        and t.table_type = 'BASE TABLE'
      order by c.table_name, c.ordinal_position
    `;
    const columnsByTable = new Map<string, ColumnMeta[]>();
    for (const row of columnRows) {
      const table = sanitizeIdentifier(row.table_name as string);
      const list = columnsByTable.get(table) ?? [];
      list.push({ column_name: row.column_name as string, data_type: row.data_type as string, udt_name: row.udt_name as string });
      columnsByTable.set(table, list);
    }

    const fkRows = await sql`
      select
        conrelid::regclass::text as child,
        a.attname as child_column,
        confrelid::regclass::text as parent,
        af.attname as parent_column
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_attribute af on af.attrelid = c.confrelid and af.attnum = c.confkey[1]
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace
    `;
    const fks: FkMeta[] = fkRows.map((row) => ({
      child: normalizeRegclass(row.child as string),
      childColumn: row.child_column as string,
      parent: normalizeRegclass(row.parent as string),
      parentColumn: row.parent_column as string,
    }));

    // Tables scoped directly to the company; "companies" is scoped by id.
    const directTables = new Set<string>(["companies"]);
    for (const [table, columns] of columnsByTable) {
      if (columns.some((column) => column.column_name === "company_id") || table === "companies") directTables.add(table);
    }

    // BFS: every table reachable from a directly-scoped table via one FK hop.
    const distance = new Map<string, number>();
    for (const table of directTables) distance.set(table, 0);
    let changed = true;
    while (changed) {
      changed = false;
      for (const fk of fks) {
        if (distance.has(fk.child) || !distance.has(fk.parent) || AUTH_TABLES.has(fk.child)) continue;
        if (!columnsByTable.has(fk.child)) continue;
        distance.set(fk.child, (distance.get(fk.parent) ?? 0) + 1);
        changed = true;
      }
    }

    // One parent hop per scoped table, always toward a smaller distance.
    const parentByChild = new Map<string, FkMeta>();
    for (const [table, dist] of distance) {
      if (table === "companies") continue;
      const candidates = fks.filter(
        (fk) => fk.child === table && distance.has(fk.parent) && (distance.get(fk.parent) ?? 0) < dist,
      );
      if (candidates.length > 0) parentByChild.set(table, candidates[0]);
    }

    const predicate = (table: string, alias: string, depth: number): string => {
      const columns = columnsByTable.get(table) ?? [];
      if (table === "companies") return `${alias}."id" = $1`;
      if (columns.some((column) => column.column_name === "company_id")) return `${alias}."company_id" = $1`;
      const fk = parentByChild.get(table);
      if (!fk) return "false";
      const parentAlias = `p${depth}`;
      return `exists (select 1 from "${fk.parent}" ${parentAlias} where ${parentAlias}."${fk.parentColumn}" = ${alias}."${fk.childColumn}" and ${predicate(fk.parent, parentAlias, depth + 1)})`;
    };

    // Foreign-key order among included tables (parents first).
    const included = [...distance.keys()].filter((table) => columnsByTable.has(table));
    const ordered: string[] = [];
    const visiting = new Set<string>();
    const visit = (table: string) => {
      if (ordered.includes(table) || visiting.has(table)) return;
      visiting.add(table);
      for (const fk of fks) {
        if (fk.child === table && included.includes(fk.parent)) visit(fk.parent);
      }
      visiting.delete(table);
      ordered.push(table);
    };
    for (const table of included) visit(table);

    await db.insert(auditLog).values({
      companyId,
      userName: session.user.name ?? session.user.email ?? "Unknown",
      action: "Data backup downloaded",
      detail: `${company.name}: logical SQL backup (${ordered.length} tables).`,
    });

    const encoder = new TextEncoder();
    const filename = `nalara-backup-${companyId}-${new Date().toISOString().slice(0, 10)}.sql`;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let buffer = "";
        const push = (text: string) => {
          buffer += text;
          if (buffer.length >= 64 * 1024) {
            controller.enqueue(encoder.encode(buffer));
            buffer = "";
          }
        };
        const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;

        try {
          push(`-- Nalara backup: ${company.name} (company ${companyId})\n`);
          push(`-- Generated: ${new Date().toISOString()}\n`);
          push(`-- Restore into an empty, migrated database: psql <connection> -f <this file>.\n`);
          push(`-- Every company table is included (via company_id or foreign keys), in FK order.\n\n`);
          push(`BEGIN;\n\n`);

          // A backup carries historical audit rows alongside the source rows.
          // User triggers are disabled only while the data loads so a restore
          // does not manufacture new audit events for already-restored history
          // (or trip the deferred ledger checks partway through the FK order).
          // Foreign-key constraints remain active; the COMMIT fails if
          // anything is inconsistent. Triggers are re-enabled before COMMIT.
          for (const table of ordered) {
            push(`ALTER TABLE "${table}" DISABLE TRIGGER USER;\n`);
          }
          push("\n");

          for (const table of ordered) {
            const columns = columnsByTable.get(table) ?? [];
            const columnNames = columns.map((column) => column.column_name);
            if (columnNames.length === 0) continue;

            const query =
              table === "companies"
                ? `select t0.* from "companies" t0 where ${predicate("companies", "t0", 0)}`
                : `select t0.* from "${table}" t0 where ${predicate(table, "t0", 0)}`;
            const rows = await sql.unsafe(query, [companyId]);
            if (rows.length === 0) continue;

            push(`-- ${table} (${rows.length} row(s))\n`);
            const columnList = columnNames.map((name) => `"${name}"`).join(", ");
            for (let index = 0; index < rows.length; index += 100) {
              const batch = rows.slice(index, index + 100);
              const values = batch
                .map((row) => {
                  const record = row as Record<string, unknown>;
                  const literals = columnNames.map((name, columnIndex) => {
                    const value = record[name];
                    const udt = columns[columnIndex]?.udt_name ?? "";
                    if (value === null || value === undefined) return "NULL";
                    if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
                    if (typeof value === "bigint") return value.toString();
                    if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
                    if (value instanceof Date) return `${quote(value.toISOString())}::timestamptz`;
                    if (Buffer.isBuffer(value)) return `'\\x${value.toString("hex")}'::bytea`;
                    if (typeof value === "object") {
                      const json = JSON.stringify(value);
                      return udt === "jsonb" || udt === "json" ? `${quote(json)}::${udt}` : quote(json);
                    }
                    return quote(String(value));
                  });
                  return `(${literals.join(", ")})`;
                })
                .join(",\n  ");
              push(`INSERT INTO "${table}" (${columnList}) VALUES\n  ${values};\n`);
            }
            push("\n");

            if (columnNames.includes("id")) {
              push(
                `DO $$ BEGIN PERFORM setval(pg_get_serial_sequence('${table}', 'id'), GREATEST((SELECT COALESCE(MAX(id), 1) FROM "${table}"), 1), true); EXCEPTION WHEN others THEN NULL; END $$;\n\n`,
              );
            }
          }

          for (const table of ordered) {
            push(`ALTER TABLE "${table}" ENABLE TRIGGER USER;\n`);
          }
          push("\nCOMMIT;\n");
          if (buffer.length > 0) controller.enqueue(encoder.encode(buffer));
          controller.close();
        } catch (error) {
          await reportOperationalFailure({
            area: "backup",
            event: "company_backup_stream_failed",
            companyId,
            error,
          });
          controller.enqueue(encoder.encode("-- BACKUP FAILED; details were redacted from this file.\n"));
          controller.close();
        } finally {
          try {
            await sql.end({ timeout: 2 });
          } catch {}
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/sql; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    try {
      await sql.end({ timeout: 2 });
    } catch {}
    await reportOperationalFailure({
      area: "backup",
      event: "company_backup_failed",
      companyId,
      error,
    });
    return new Response(t("errors.backupFailed"), { status: 500 });
  }
}
