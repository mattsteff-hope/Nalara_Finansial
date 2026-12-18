#!/usr/bin/env node
// Verify the A1 database-level journal-entry balance guard.
//
// Usage:
//   DATABASE_URL=postgresql://... node tools/db/verify-ledger-guards.mjs
//   DATABASE_URL=postgresql://... node tools/db/verify-ledger-guards.mjs --self-test
//   DATABASE_URL=postgresql://... node tools/db/verify-ledger-guards.mjs --scan-only
//
// Default mode is read-only: it checks the guard triggers exist and scans
// existing journal entries for a missing/extra side or unbalanced totals.
//
// --self-test runs destructive-with-rollback cases against the target database.
// It is intended for a local/test database, not production. Successful cases
// commit a fixture and delete it again; rejected cases roll themselves back.

import crypto from "node:crypto";
import postgres from "postgres";

const REQUIRED_TRIGGERS = [
  "journal_entries_balance_guard",
  "journal_entry_lines_balance_insert",
  "journal_entry_lines_balance_update",
  "journal_entry_lines_balance_delete",
];

const usage = `
Verify the database-level journal-entry balance guard.

Environment:
  DATABASE_URL   PostgreSQL connection string (required)

Options:
  --self-test    Insert/rollback test fixtures to prove the guard behavior
  --scan-only    Scan existing journal entries without requiring the guard triggers
                 (use this as the pre-migration integrity check)
  --help         Show this help
`;

if (process.argv.includes("--help")) {
  console.log(usage.trim());
  process.exit(0);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(2);
}

const selfTest = process.argv.includes("--self-test");
const scanOnly = process.argv.includes("--scan-only");
let parsed;
try {
  parsed = new URL(url);
} catch {
  console.error("DATABASE_URL is not a valid URI");
  process.exit(2);
}
const isLocal = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(parsed.hostname);

const sql = postgres(url, {
  max: 1,
  connect_timeout: 15,
  ssl: isLocal ? false : "require",
});

let exitCode = 0;

function log(line = "") {
  console.log(line);
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  exitCode = 1;
}

async function checkTriggers() {
  const rows = await sql`
    select tgname
    from pg_trigger
    where not tgisinternal
      and tgrelid in ('public.journal_entries'::regclass, 'public.journal_entry_lines'::regclass)
  `;
  const found = new Set(rows.map((row) => row.tgname));
  const missing = REQUIRED_TRIGGERS.filter((name) => !found.has(name));
  log(`Guard triggers: ${REQUIRED_TRIGGERS.length - missing.length}/${REQUIRED_TRIGGERS.length} present`);
  if (missing.length) {
    log(`Missing trigger(s): ${missing.join(", ")}`);
  }
  return missing.length === 0;
}

async function checkExistingEntries() {
  const rows = await sql`
    select
      e.id,
      e.company_id,
      count(l.id)::int as line_count,
      coalesce(sum(l.debit_cents), 0)::text as debit_total,
      coalesce(sum(l.credit_cents), 0)::text as credit_total
    from public.journal_entries e
    left join public.journal_entry_lines l on l.journal_entry_id = e.id
    group by e.id, e.company_id
    having count(l.id) < 2
       or coalesce(sum(l.debit_cents), 0) <> coalesce(sum(l.credit_cents), 0)
    order by e.id
    limit 25
  `;
  if (rows.length === 0) {
    log("Existing journal entries: 0 unbalanced or short entries");
    return true;
  }
  fail(`${rows.length}${rows.length === 25 ? "+" : ""} journal entr${rows.length === 1 ? "y" : "ies"} fail the invariant`);
  for (const row of rows) {
    log(`  entry=${row.id} company=${row.company_id} lines=${row.line_count} debit=${row.debit_total} credit=${row.credit_total}`);
  }
  return false;
}

const cleanupCompanyIds = [];

async function makeFixture(tx, label) {
  const token = crypto.randomUUID();
  const [company] = await tx`
    insert into public.companies (name)
    values (${`__ledger_guard_test__${label}__${token}`})
    returning id
  `;
  const [user] = await tx`
    insert into public.users (id, company_id, email, name, role)
    values (${token}, ${company.id}, ${`ledger-guard-${token}@example.test`}, 'Ledger guard test', 'Client Admin')
    returning id
  `;
  const [cash] = await tx`
    insert into public.chart_of_accounts
      (company_id, code, name_en, name_id, account_type, category)
    values (${company.id}, '9901', 'Ledger guard test cash', 'Kas uji ledger', 'Asset', 'Current Asset')
    returning id
  `;
  const [revenue] = await tx`
    insert into public.chart_of_accounts
      (company_id, code, name_en, name_id, account_type, category)
    values (${company.id}, '9902', 'Ledger guard test revenue', 'Pendapatan uji ledger', 'Revenue', 'Revenue')
    returning id
  `;
  return { companyId: company.id, userId: user.id, accounts: { cash: cash.id, revenue: revenue.id } };
}

async function insertEntry(tx, fixture, label, lines) {
  const [entry] = await tx`
    insert into public.journal_entries
      (company_id, entry_date, memo, created_by_user_id)
    values (${fixture.companyId}, current_date, ${`Ledger guard test: ${label}`}, ${fixture.userId})
    returning id
  `;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    await tx`
      insert into public.journal_entry_lines
        (journal_entry_id, coa_account_id, debit_cents, credit_cents, memo, sort_order)
      values (
        ${entry.id},
        ${line.accountId},
        ${line.debit ?? 0},
        ${line.credit ?? 0},
        ${line.memo ?? null},
        ${i}
      )
    `;
  }
  return entry.id;
}

function balancedLines(fixture, amount = 10000) {
  return [
    { accountId: fixture.accounts.cash, debit: amount },
    { accountId: fixture.accounts.revenue, credit: amount },
  ];
}

async function expectRejection(label, build) {
  try {
    await sql.begin(async (tx) => {
      const fixture = await makeFixture(tx, label);
      await build(tx, fixture);
    });
  } catch (error) {
    const code = error.code ?? error.cause?.code;
    if (code !== "23514") {
      fail(`${label}: expected SQLSTATE 23514, got ${code ?? "none"} (${error.message})`);
      return false;
    }
    if (!/Journal entry \d+/.test(error.message)) {
      fail(`${label}: rejected by an unexpected constraint (${error.message})`);
      return false;
    }
    log(`PASS ${label} — ${error.message.split("\n")[0]}`);
    return true;
  }
  fail(`${label}: transaction committed but should have been rejected`);
  return false;
}

async function runCase(label, build) {
  let fixture;
  try {
    const result = await sql.begin(async (tx) => {
      fixture = await makeFixture(tx, label);
      return build(tx, fixture);
    });
    cleanupCompanyIds.push(fixture.companyId);
    log(`PASS ${label}${result ? ` — ${result}` : ""}`);
    return true;
  } catch (error) {
    fail(`${label}: unexpected failure (${error.code ?? "none"}) ${error.message}`);
    return false;
  }
}

async function selfTestCases() {
  let passed = 0;
  let total = 0;

  const run = async (fn) => {
    total += 1;
    if (await fn()) passed += 1;
  };

  await run(() =>
    runCase("balanced entry commits", async (tx, fixture) => {
      const entryId = await insertEntry(tx, fixture, "balanced", balancedLines(fixture));
      await tx`
        update public.journal_entry_lines
        set cleared_at = now()
        where journal_entry_id = ${entryId} and debit_cents > 0
      `;
      await tx`update public.journal_entries set status = 'Voided' where id = ${entryId}`;
      const [row] = await tx`
        select
          (select count(*)::int from public.journal_entry_lines where journal_entry_id = ${entryId}) as line_count,
          (select count(*)::int from public.journal_entry_lines where journal_entry_id = ${entryId} and cleared_at is not null) as cleared_count
      `;
      if (row.line_count !== 2 || row.cleared_count !== 1) {
        throw new Error(`unexpected post-commit state: ${JSON.stringify(row)}`);
      }
      return `entry ${entryId}`;
    }),
  );

  await run(() =>
    expectRejection("reject header without lines", async (tx, fixture) => {
      await tx`
        insert into public.journal_entries
          (company_id, entry_date, memo, created_by_user_id)
        values (${fixture.companyId}, current_date, 'Ledger guard test: header only', ${fixture.userId})
      `;
    }),
  );

  await run(() =>
    expectRejection("reject unbalanced entry", async (tx, fixture) => {
      await insertEntry(tx, fixture, "unbalanced", [
        { accountId: fixture.accounts.cash, debit: 10000 },
        { accountId: fixture.accounts.revenue, credit: 9999 },
      ]);
    }),
  );

  await run(() =>
    expectRejection("reject single-line entry", async (tx, fixture) => {
      await insertEntry(tx, fixture, "single line", [
        { accountId: fixture.accounts.cash, debit: 10000 },
      ]);
    }),
  );

  await run(() =>
    expectRejection("reject line amount update", async (tx, fixture) => {
      const entryId = await insertEntry(tx, fixture, "update line", balancedLines(fixture));
      await tx`
        update public.journal_entry_lines
        set debit_cents = debit_cents + 1
        where journal_entry_id = ${entryId} and debit_cents > 0
      `;
    }),
  );

  await run(() =>
    expectRejection("reject line deletion", async (tx, fixture) => {
      const entryId = await insertEntry(tx, fixture, "delete line", balancedLines(fixture));
      await tx`
        delete from public.journal_entry_lines
        where id = (
          select id from public.journal_entry_lines
          where journal_entry_id = ${entryId} and credit_cents > 0
          limit 1
        )
      `;
    }),
  );

  await run(() =>
    expectRejection("reject moving a line across entries", async (tx, fixture) => {
      const entryA = await insertEntry(tx, fixture, "move from", balancedLines(fixture));
      const entryB = await insertEntry(tx, fixture, "move to", balancedLines(fixture, 25000));
      await tx`
        update public.journal_entry_lines
        set journal_entry_id = ${entryB}
        where id = (
          select id from public.journal_entry_lines
          where journal_entry_id = ${entryA} and debit_cents > 0
          limit 1
        )
      `;
    }),
  );

  log(`Self-test cases: ${passed}/${total} passed`);
  return passed === total;
}

async function cleanup() {
  if (cleanupCompanyIds.length === 0) return;
  let deleted = 0;
  for (const companyId of cleanupCompanyIds) {
    // Delete in dependency order. Deleting the company alone can trip the
    // journal lines -> chart of accounts RESTRICT foreign key depending on
    // which cascade runs first.
    deleted += await sql.begin(async (tx) => {
      await tx`delete from public.journal_entries where company_id = ${companyId}`;
      await tx`delete from public.users where company_id = ${companyId}`;
      await tx`delete from public.chart_of_accounts where company_id = ${companyId}`;
      const result = await tx`delete from public.companies where id = ${companyId} returning id`;
      return result.length;
    });
  }
  cleanupCompanyIds.length = 0;
  log(`Fixture cleanup: deleted ${deleted} company row(s)`);
}

async function main() {
  const triggersOk = await checkTriggers();
  if (!triggersOk && !scanOnly) {
    fail("guard triggers are missing (run the A1 migration, or use --scan-only for a pre-migration scan)");
  }

  if (scanOnly) {
    await checkExistingEntries();
  } else if (selfTest) {
    if (!triggersOk) return;
    await selfTestCases();
  } else {
    await checkExistingEntries();
  }
}

try {
  await main();
} catch (error) {
  fail(`unexpected error: ${error.code ?? "none"} ${error.message}`);
  if (error.stack) console.error(error.stack);
} finally {
  try {
    await cleanup();
  } catch (error) {
    fail(`fixture cleanup failed: ${error.message}`);
  }
  try {
    await sql.end({ timeout: 2 });
  } catch {}
}

process.exit(exitCode);
