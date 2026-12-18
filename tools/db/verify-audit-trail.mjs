#!/usr/bin/env node
// Verify the A2 database-level audit trail.
//
// Usage:
//   DATABASE_URL=postgresql://... node tools/db/verify-audit-trail.mjs
//
// Runs entirely inside one transaction and rolls it back. Requires the A2
// migration (audit_events, audit trigger manifest, audit_log.txid) to be
// present. Intended for a local/test database.

import crypto from "node:crypto";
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

class RollbackSignal extends Error {
  constructor() {
    super("__rollback_audit_test__");
  }
}

const passed = [];
let savepointCounter = 0;

function assert(label, condition, detail = "") {
  if (!condition) throw new Error(`${label}${detail ? ` — ${detail}` : ""}`);
  passed.push(label);
  console.log(`PASS ${label}`);
}

async function expectSqlError(tx, label, sqlCommand, expectedCode) {
  const savepoint = `audit_test_sp_${++savepointCounter}`;
  await tx.unsafe(`savepoint ${savepoint}`);
  let error = null;
  try {
    await sqlCommand(tx);
  } catch (caught) {
    error = caught;
  }
  if (!error) {
    await tx.unsafe(`rollback to savepoint ${savepoint}`);
    throw new Error(`${label}: expected SQL error ${expectedCode}, but the statement succeeded`);
  }
  await tx.unsafe(`rollback to savepoint ${savepoint}`);
  await tx.unsafe(`release savepoint ${savepoint}`);
  const code = error.code ?? error.cause?.code;
  if (code !== expectedCode) {
    throw new Error(`${label}: expected SQLSTATE ${expectedCode}, got ${code ?? "none"} (${error.message})`);
  }
  passed.push(label);
  console.log(`PASS ${label} — ${error.message.split("\n")[0]}`);
}

async function createFixture(tx) {
  const token = crypto.randomUUID();
  const [company] = await tx`
    insert into public.companies (name)
    values (${`__audit_trail_test__${token}`})
    returning id
  `;
  const [user] = await tx`
    insert into public.users
      (id, company_id, email, name, role, password_hash, pos_pin_hash)
    values
      (${token}, ${company.id}, ${`audit-trail-${token}@example.test`}, 'Audit trail test', 'Client Admin',
       'test-password-hash', 'test-pin-hash')
    returning id
  `;
  const [cash] = await tx`
    insert into public.chart_of_accounts
      (company_id, code, name_en, name_id, account_type, category)
    values (${company.id}, '9901', 'Audit test cash', 'Kas uji audit', 'Asset', 'Current Asset')
    returning id
  `;
  const [revenue] = await tx`
    insert into public.chart_of_accounts
      (company_id, code, name_en, name_id, account_type, category)
    values (${company.id}, '9902', 'Audit test revenue', 'Pendapatan uji audit', 'Revenue', 'Revenue')
    returning id
  `;
  const [invite] = await tx`
    insert into public.invites
      (company_id, email, role, token, invited_by_user_id, expires_at)
    values
      (${company.id}, ${`audit-invite-${token}@example.test`}, 'Bookkeeper',
       ${`invite-token-${token}`}, ${user.id}, now() + interval '7 days')
    returning id
  `;
  return {
    token,
    companyId: company.id,
    userId: user.id,
    accounts: { cash: cash.id, revenue: revenue.id },
    inviteId: invite.id,
  };
}

async function insertJournal(tx, fixture) {
  const [entry] = await tx`
    insert into public.journal_entries
      (company_id, entry_date, memo, created_by_user_id)
    values (${fixture.companyId}, current_date, 'Audit trail test entry', ${fixture.userId})
    returning id
  `;
  const [debit] = await tx`
    insert into public.journal_entry_lines
      (journal_entry_id, coa_account_id, debit_cents, credit_cents, sort_order)
    values (${entry.id}, ${fixture.accounts.cash}, 10000, 0, 0)
    returning id
  `;
  await tx`
    insert into public.journal_entry_lines
      (journal_entry_id, coa_account_id, debit_cents, credit_cents, sort_order)
    values (${entry.id}, ${fixture.accounts.revenue}, 0, 10000, 1)
  `;
  return { entryId: entry.id, debitLineId: debit.id };
}

async function seedPreconditions(tx) {
  assert(
    "audit_events table exists",
    (await tx`select to_regclass('public.audit_events') as regclass`)[0].regclass !== null,
  );
  const [logColumn] = await tx`
    select column_name
    from information_schema.columns
    where table_schema = 'public' and table_name = 'audit_log' and column_name = 'txid'
  `;
  assert("audit_log.txid exists", Boolean(logColumn));
  const rowTriggers = await tx`
    select count(*)::int as n
    from pg_trigger
    where not tgisinternal and tgname like 'audit_row_%'
  `;
  assert("audit row trigger manifest is installed", rowTriggers[0].n >= 40, `found ${rowTriggers[0].n}`);
  const appendOnly = await tx`
    select count(*)::int as n
    from pg_trigger
    where not tgisinternal and tgname in (
      'audit_events_append_only','audit_events_no_truncate','audit_log_append_only','audit_log_no_truncate'
    )
  `;
  assert("append-only guards exist", appendOnly[0].n === 4, `found ${appendOnly[0].n}/4`);

  // Every manifest entry must point at a real table with an id, and either
  // carry company_id itself or have a real FK to a parent that does.
  const triggerDefs = await tx`
    select pg_get_triggerdef(t.oid) as def
    from pg_trigger t
    where not t.tgisinternal and t.tgname like 'audit_row_%'
  `;
  let manifestEntries = 0;
  for (const { def } of triggerDefs) {
    const tableMatch = def.match(/ ON public\.([a-z0-9_]+) FOR EACH ROW /i);
    if (!tableMatch) throw new Error(`cannot parse audit trigger target: ${def}`);
    const child = tableMatch[1];
    const columns = await tx`
      select column_name
      from information_schema.columns
      where table_schema = 'public' and table_name = ${child}
    `;
    const columnNames = new Set(columns.map((row) => row.column_name));
    if (!columnNames.has("id")) throw new Error(`audited table ${child} has no id column`);

    const argsMatch = def.match(/audit_row_change\('([^']+)', '([^']+)'\)/i);
    if (argsMatch) {
      const parent = argsMatch[1];
      const fk = argsMatch[2];
      const parentColumns = await tx`
        select column_name
        from information_schema.columns
        where table_schema = 'public' and table_name = ${parent}
      `;
      if (!parentColumns.some((row) => row.column_name === "company_id")) {
        throw new Error(`audit parent ${parent} for ${child} has no company_id`);
      }
      const [fkCheck] = await tx`
        select count(*)::int as n
        from pg_constraint c
        join pg_class child_class on child_class.oid = c.conrelid
        join pg_attribute child_attr on child_attr.attrelid = c.conrelid and child_attr.attnum = c.conkey[1]
        join pg_class parent_class on parent_class.oid = c.confrelid
        where c.contype = 'f'
          and child_class.relname = ${child}
          and child_attr.attname = ${fk}
          and parent_class.relname = ${parent}
      `;
      if (fkCheck.n !== 1) {
        throw new Error(`audit parent link for ${child}.${fk} -> ${parent} is not a real foreign key`);
      }
    } else if (!columnNames.has("company_id")) {
      throw new Error(`audited table ${child} has neither company_id nor a parent mapping`);
    }
    manifestEntries += 1;
  }
  assert("audit trigger manifest metadata is valid", manifestEntries >= 40, `validated ${manifestEntries}`);
}

async function runAuditChecks(tx) {
  const fixture = await createFixture(tx);
  const { entryId, debitLineId } = await insertJournal(tx, fixture);

  const [auditLogRow] = await tx`
    insert into public.audit_log (company_id, user_name, action, detail)
    values (${fixture.companyId}, 'A2 Test Actor', 'Journal entry posted', 'Audit trail test')
    returning id, txid
  `;
  assert("audit_log insert receives a txid by default", auditLogRow.txid !== null);

  const entryEvents = await tx`
    select *
    from public.audit_events
    where txid = ${auditLogRow.txid}
      and table_name = 'journal_entries'
      and row_id = ${String(entryId)}
  `;
  assert("journal entry insert is captured", entryEvents.length === 1, `found ${entryEvents.length}`);
  if (entryEvents[0]) {
    assert("journal entry event has company context", entryEvents[0].company_id === fixture.companyId);
    assert("journal entry event is an INSERT", entryEvents[0].operation === "INSERT");
    assert("journal entry event has no old_row", entryEvents[0].old_row === null);
    assert("journal entry event has new_row", entryEvents[0].new_row !== null);
  }

  const lineEvents = await tx`
    select *
    from public.audit_events
    where txid = ${auditLogRow.txid}
      and table_name = 'journal_entry_lines'
      and operation = 'INSERT'
  `;
  assert("journal entry line inserts are captured", lineEvents.length === 2, `found ${lineEvents.length}`);
  assert(
    "journal entry lines resolve company through their parent",
    lineEvents.length === 2 && lineEvents.every((event) => event.company_id === fixture.companyId),
  );

  const [resolved] = await tx`
    select actor_name, app_actions
    from public.audit_events_resolved
    where txid = ${auditLogRow.txid}
      and table_name = 'journal_entries'
      and row_id = ${String(entryId)}
    limit 1
  `;
  assert("audit event resolves actor through audit_log.txid", resolved?.actor_name === "A2 Test Actor", resolved?.actor_name ?? "null");
  assert(
    "audit event resolves the app action",
    Array.isArray(resolved?.app_actions) && resolved.app_actions.includes("Journal entry posted"),
  );

  const [userEvent] = await tx`
    select new_row from public.audit_events
    where txid = ${auditLogRow.txid} and table_name = 'users' and row_id = ${fixture.userId} and operation = 'INSERT'
    limit 1
  `;
  assert("user insert is captured", Boolean(userEvent));
  assert("password hash is redacted from audit rows", userEvent && !("password_hash" in userEvent.new_row));
  assert("POS PIN hash is redacted from audit rows", userEvent && !("pos_pin_hash" in userEvent.new_row));

  const [inviteEvent] = await tx`
    select new_row from public.audit_events
    where txid = ${auditLogRow.txid} and table_name = 'invites' and row_id = ${String(fixture.inviteId)} and operation = 'INSERT'
    limit 1
  `;
  assert("invite insert is captured", Boolean(inviteEvent));
  assert("invite token is redacted from audit rows", inviteEvent && !("token" in inviteEvent.new_row));
  assert("invite email is retained", inviteEvent?.new_row?.email?.startsWith("audit-invite-"));

  await tx`update public.journal_entry_lines set cleared_at = now() where id = ${debitLineId}`;
  const lineUpdate = await tx`
    select old_row, new_row
    from public.audit_events
    where txid = ${auditLogRow.txid}
      and table_name = 'journal_entry_lines'
      and row_id = ${String(debitLineId)}
      and operation = 'UPDATE'
    order by id desc
    limit 1
  `;
  assert("journal line update is captured", lineUpdate.length === 1);
  assert(
    "journal line update records the old and new cleared_at values",
    lineUpdate[0]?.old_row?.cleared_at === null && lineUpdate[0]?.new_row?.cleared_at !== null,
  );

  await tx`update public.users set role = 'Accountant' where id = ${fixture.userId}`;
  const [roleLog] = await tx`
    insert into public.audit_log (company_id, user_name, action, detail)
    values (${fixture.companyId}, 'A2 Test Actor', 'Teammate role changed', 'Audit trail test')
    returning txid
  `;
  const userUpdate = await tx`
    select old_row, new_row
    from public.audit_events
    where txid = ${roleLog.txid} and table_name = 'users' and row_id = ${fixture.userId} and operation = 'UPDATE'
    order by id desc
    limit 1
  `;
  assert("user role update is captured", userUpdate.length === 1);
  assert(
    "user role update records old and new roles",
    userUpdate[0]?.old_row?.role === "Client Admin" && userUpdate[0]?.new_row?.role === "Accountant",
  );

  const eventIds = await tx`
    select id from public.audit_events
    where txid = ${auditLogRow.txid}
    order by id
    limit 1
  `;
  const eventId = eventIds[0].id;
  await expectSqlError(
    tx,
    "audit_events rejects UPDATE",
    (inner) => inner`update public.audit_events set company_id = company_id where id = ${eventId}`,
    "55000",
  );
  await expectSqlError(
    tx,
    "audit_events rejects DELETE",
    (inner) => inner`delete from public.audit_events where id = ${eventId}`,
    "55000",
  );
  await expectSqlError(
    tx,
    "audit_events rejects TRUNCATE",
    (inner) => inner`truncate table public.audit_events`,
    "55000",
  );
  await expectSqlError(
    tx,
    "audit_log rejects UPDATE",
    (inner) => inner`update public.audit_log set user_name = user_name where id = ${auditLogRow.id}`,
    "55000",
  );
  await expectSqlError(
    tx,
    "audit_log rejects DELETE",
    (inner) => inner`delete from public.audit_log where id = ${auditLogRow.id}`,
    "55000",
  );
  await expectSqlError(
    tx,
    "audit_log rejects TRUNCATE",
    (inner) => inner`truncate table public.audit_log`,
    "55000",
  );

  const [privileges] = await tx`
    select
      has_table_privilege('anon', 'public.audit_events', 'SELECT') as anon_select,
      has_table_privilege('authenticated', 'public.audit_events', 'SELECT') as authenticated_select
  `;
  assert("anon/authenticated cannot select audit_events", privileges.anon_select === false && privileges.authenticated_select === false);

  const [eventCount] = await tx`select count(*)::int as n from public.audit_events`;
  assert("audit events still exist after rejected mutations", eventCount.n > 0);
}

async function main() {
  const [before] = await sql`select count(*)::int as n from public.audit_events`;
  let rollbackSucceeded = false;
  let testError = null;
  try {
    await sql.begin(async (tx) => {
      await seedPreconditions(tx);
      await runAuditChecks(tx);
      throw new RollbackSignal();
    });
  } catch (error) {
    if (error instanceof RollbackSignal) {
      rollbackSucceeded = true;
    } else {
      testError = error;
    }
  }

  assert("test transaction rolled back cleanly", rollbackSucceeded, testError?.message ?? "rollback signal was not observed");
  const [after] = await sql`select count(*)::int as n from public.audit_events`;
  assert("rollback left no audit events behind", before.n === after.n, `${before.n} -> ${after.n}`);

  if (testError) throw testError;
  console.log(`\nAudit trail self-test: ${passed.length} checks passed.`);
}

try {
  await main();
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  if (error.stack) console.error(error.stack);
  process.exitCode = 1;
} finally {
  try {
    await sql.end({ timeout: 2 });
  } catch {}
}
