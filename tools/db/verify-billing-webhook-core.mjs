#!/usr/bin/env node
// Verify the Workstream B3 provider-agnostic billing webhook/trial-reminder/checkout foundation.
//
// Usage:
//   DATABASE_URL=postgresql://... node tools/db/verify-billing-webhook-core.mjs
//
// Requires migrations 0033 through 0036 (and therefore the A2/A3 baseline, B2
// migration 0032 and the A2 audit function). Runs fixtures in a transaction
// and rolls them back. Checks provider-linkage columns, the reminder marker,
// the webhook ledger, the dormant checkout-attempt ledger, the manual billing
// request/review table and reviewer flag, RLS/privilege lockdown, audit
// triggers and the provider-event idempotency constraint.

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
    super("__rollback_billing_webhook_test__");
  }
}

const passed = [];
function assert(label, condition, detail = "") {
  if (!condition) throw new Error(`${label}${detail ? ` — ${detail}` : ""}`);
  passed.push(label);
  console.log(`PASS ${label}`);
}

async function run() {
  const fixtureToken = crypto.randomUUID();
  const payloadHash = crypto.createHash("sha256").update(fixtureToken).digest("hex");
  const before = await sql`select count(*)::int as n from public.audit_events`;
  let rollbackSucceeded = false;

  await sql.begin(async (tx) => {
    const columns = await tx`
      select column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'company_subscriptions'
        and column_name in ('billing_provider', 'billing_provider_subscription_id')
      order by column_name
    `;
    assert(
      "company_subscriptions has provider-linkage columns",
      columns.map((row) => row.column_name).join(",") === "billing_provider,billing_provider_subscription_id",
      columns.map((row) => row.column_name).join(", "),
    );

    const reminderColumn = await tx`
      select data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'company_subscriptions'
        and column_name = 'trial_reminder_sent_at'
    `;
    assert(
      "trial reminder marker column exists",
      reminderColumn.length === 1 &&
        reminderColumn[0].data_type === "timestamp with time zone" &&
        reminderColumn[0].is_nullable === "YES",
      reminderColumn[0]?.data_type ?? "missing",
    );

    const subIndex = await tx`
      select indexname, indexdef
      from pg_indexes
      where schemaname = 'public'
        and indexname = 'uq_company_subscriptions_billing_provider_subscription'
    `;
    assert(
      "provider subscription unique index exists",
      subIndex.length === 1 &&
        /unique/i.test(subIndex[0].indexdef) &&
        /billing_provider/.test(subIndex[0].indexdef) &&
        /billing_provider_subscription_id/.test(subIndex[0].indexdef),
      subIndex[0]?.indexdef ?? "missing",
    );

    const tableRows = await tx`
      select c.relname, c.relrowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'billing_webhook_events'
    `;
    assert("billing webhook ledger exists", tableRows.length === 1);
    assert("billing webhook ledger has RLS enabled", tableRows[0]?.relrowsecurity === true);

    const tableGrants = await tx`
      select count(*)::int as n
      from information_schema.role_table_grants
      where table_schema = 'public'
        and table_name = 'billing_webhook_events'
        and grantee in ('anon', 'authenticated')
    `;
    assert("anon/authenticated have no webhook ledger table grants", tableGrants[0].n === 0, `found ${tableGrants[0].n}`);

    const sequenceGrants = await tx`
      select count(*)::int as n
      from information_schema.role_usage_grants
      where object_type = 'SEQUENCE'
        and object_schema = 'public'
        and object_name = 'billing_webhook_events_id_seq'
        and grantee in ('anon', 'authenticated')
    `;
    assert(
      "anon/authenticated have no webhook ledger sequence grants",
      sequenceGrants[0].n === 0,
      `found ${sequenceGrants[0].n}`,
    );

    const triggerRows = await tx`
      select t.tgname
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and not t.tgisinternal
        and t.tgname = 'audit_row_billing_webhook_events'
    `;
    assert("billing webhook ledger audit trigger exists", triggerRows.length === 1);

    const eventIndex = await tx`
      select indexname, indexdef
      from pg_indexes
      where schemaname = 'public'
        and tablename = 'billing_webhook_events'
        and indexname = 'uq_billing_webhook_events_provider_event'
    `;
    assert(
      "provider event idempotency index exists",
      eventIndex.length === 1 &&
        /unique/i.test(eventIndex[0].indexdef) &&
        /provider/.test(eventIndex[0].indexdef) &&
        /provider_event_id/.test(eventIndex[0].indexdef),
      eventIndex[0]?.indexdef ?? "missing",
    );

    const checkConstraints = await tx`
      select conname
      from pg_constraint
      where conrelid = 'public.billing_webhook_events'::regclass and contype = 'c'
    `;
    assert(
      "webhook plan-code constraint exists",
      checkConstraints.some((row) => row.conname === "billing_webhook_events_plan_code_check"),
    );

    const checkoutTable = await tx`
      select c.relrowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'billing_checkout_sessions'
    `;
    assert("billing checkout ledger exists", checkoutTable.length === 1);
    assert("billing checkout ledger has RLS enabled", checkoutTable[0]?.relrowsecurity === true);
    const checkoutGrants = await tx`
      select count(*)::int as n
      from information_schema.role_table_grants
      where table_schema = 'public'
        and table_name = 'billing_checkout_sessions'
        and grantee in ('anon', 'authenticated')
    `;
    assert("anon/authenticated have no checkout ledger table grants", checkoutGrants[0].n === 0, `found ${checkoutGrants[0].n}`);
    const checkoutSequenceGrants = await tx`
      select count(*)::int as n
      from information_schema.role_usage_grants
      where object_type = 'SEQUENCE'
        and object_schema = 'public'
        and object_name = 'billing_checkout_sessions_id_seq'
        and grantee in ('anon', 'authenticated')
    `;
    assert(
      "anon/authenticated have no checkout ledger sequence grants",
      checkoutSequenceGrants[0].n === 0,
      `found ${checkoutSequenceGrants[0].n}`,
    );
    const checkoutTrigger = await tx`
      select t.tgname
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and not t.tgisinternal
        and t.tgname = 'audit_row_billing_checkout_sessions'
    `;
    assert("billing checkout ledger audit trigger exists", checkoutTrigger.length === 1);
    const checkoutIndexes = await tx`
      select indexname
      from pg_indexes
      where schemaname = 'public'
        and tablename = 'billing_checkout_sessions'
        and indexname in (
          'uq_billing_checkout_sessions_reference',
          'uq_billing_checkout_sessions_provider_session'
        )
    `;
    assert("billing checkout unique indexes exist", checkoutIndexes.length === 2);
    const checkoutChecks = await tx`
      select count(*)::int as n
      from pg_constraint
      where conrelid = 'public.billing_checkout_sessions'::regclass and contype = 'c'
    `;
    assert("billing checkout constraints exist", checkoutChecks[0].n >= 4, `found ${checkoutChecks[0].n}`);

    const reviewerColumn = await tx`
      select is_nullable, column_default
      from information_schema.columns
      where table_schema = 'public' and table_name = 'users' and column_name = 'billing_reviewer'
    `;
    assert(
      "billing reviewer flag exists with a false default",
      reviewerColumn.length === 1 &&
        reviewerColumn[0].is_nullable === "NO" &&
        reviewerColumn[0].column_default === "false",
      JSON.stringify(reviewerColumn),
    );
    const manualTable = await tx`
      select c.relrowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'billing_manual_requests'
    `;
    assert("manual billing request table exists", manualTable.length === 1);
    assert("manual billing request table has RLS enabled", manualTable[0]?.relrowsecurity === true);
    const manualGrants = await tx`
      select count(*)::int as n
      from information_schema.role_table_grants
      where table_schema = 'public'
        and table_name = 'billing_manual_requests'
        and grantee in ('anon', 'authenticated')
    `;
    assert("anon/authenticated have no manual billing table grants", manualGrants[0].n === 0, `found ${manualGrants[0].n}`);
    const manualSequenceGrants = await tx`
      select count(*)::int as n
      from information_schema.role_usage_grants
      where object_type = 'SEQUENCE'
        and object_schema = 'public'
        and object_name = 'billing_manual_requests_id_seq'
        and grantee in ('anon', 'authenticated')
    `;
    assert(
      "anon/authenticated have no manual billing sequence grants",
      manualSequenceGrants[0].n === 0,
      `found ${manualSequenceGrants[0].n}`,
    );
    const manualTrigger = await tx`
      select t.tgname
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and not t.tgisinternal
        and t.tgname = 'audit_row_billing_manual_requests'
    `;
    assert("manual billing audit trigger exists", manualTrigger.length === 1);
    const manualIndexes = await tx`
      select indexname, indexdef
      from pg_indexes
      where schemaname = 'public'
        and tablename = 'billing_manual_requests'
        and indexname in (
          'idx_billing_manual_requests_company_status',
          'idx_billing_manual_requests_status_created',
          'uq_billing_manual_requests_company_pending'
        )
    `;
    assert("manual billing lookup and pending-unique indexes exist", manualIndexes.length === 3);
    assert(
      "manual billing pending-unique index is partial",
      manualIndexes.some(
        (row) =>
          row.indexname === "uq_billing_manual_requests_company_pending" &&
          String(row.indexdef).includes("WHERE") &&
          String(row.indexdef).includes("pending"),
      ),
    );
    const manualChecks = await tx`
      select count(*)::int as n
      from pg_constraint
      where conrelid = 'public.billing_manual_requests'::regclass and contype = 'c'
    `;
    assert("manual billing constraints exist", manualChecks[0].n >= 4, `found ${manualChecks[0].n}`);

    const [company] = await tx`
      insert into public.companies (name)
      values (${`__billing_webhook_test__${fixtureToken}`})
      returning id
    `;
    const [event] = await tx`
      insert into public.billing_webhook_events
        (company_id, provider, provider_event_id, event_type, provider_subscription_id, plan_code,
         period_start, period_end, payload_hash, processed_at)
      values
        (${company.id}, 'provider_test', ${`evt_${fixtureToken}`}, 'checkout.paid', 'sub_verifier', 'growth',
         now() - interval '1 hour', now() + interval '29 days', ${payloadHash}, now())
      returning id
    `;
    assert("webhook event insert succeeds", Boolean(event?.id));
    const stored = await tx`
      select company_id, provider, provider_event_id, event_type, payload_hash
      from public.billing_webhook_events
      where id = ${event.id}
    `;
    assert(
      "webhook event persists canonical fields",
      stored[0]?.company_id === company.id &&
        stored[0]?.provider === "provider_test" &&
        stored[0]?.event_type === "checkout.paid" &&
        stored[0]?.payload_hash === payloadHash,
    );
    const auditRows = await tx`
      select operation
      from public.audit_events
      where table_name = 'billing_webhook_events' and company_id = ${company.id}
    `;
    assert(
      "webhook event insert is audited with company context",
      auditRows.some((row) => row.operation === "INSERT"),
    );

    throw new RollbackSignal();
  }).catch((error) => {
    if (error instanceof RollbackSignal) rollbackSucceeded = true;
    else throw error;
  });

  assert("fixture transaction rolled back cleanly", rollbackSucceeded);
  const after = await sql`select count(*)::int as n from public.audit_events`;
  assert("rollback left no audit events behind", before[0].n === after[0].n, `${before[0].n} -> ${after[0].n}`);

  // Prove that two deliveries with the same (provider, provider_event_id) are
  // rejected by the database (the application also short-circuits duplicates).
  let duplicateRejected = false;
  try {
    await sql.begin(async (tx) => {
      const [company] = await tx`
        insert into public.companies (name)
        values (${`__billing_webhook_dupe__${fixtureToken}`})
        returning id
      `;
      const providerEventId = `evt_dupe_${fixtureToken}`;
      await tx`
        insert into public.billing_webhook_events
          (company_id, provider, provider_event_id, event_type, provider_subscription_id, payload_hash, processed_at)
        values
          (${company.id}, 'provider_test', ${providerEventId}, 'checkout.paid', 'sub_verifier', ${payloadHash}, now())
      `;
      await tx`
        insert into public.billing_webhook_events
          (company_id, provider, provider_event_id, event_type, provider_subscription_id, payload_hash, processed_at)
        values
          (${company.id}, 'provider_test', ${providerEventId}, 'checkout.paid', 'sub_verifier', ${payloadHash}, now())
      `;
      throw new Error("duplicate provider event id was accepted");
    });
  } catch (error) {
    if (error?.code === "23505") duplicateRejected = true;
    else throw error;
  }
  assert("duplicate (provider, provider_event_id) is rejected", duplicateRejected);

  console.log(`\nBilling webhook core database check: ${passed.length} checks passed.`);
}

let exitCode = 0;
try {
  await run();
} catch (error) {
  console.error(`FAIL: ${error.code ?? "none"} ${error.message}`);
  exitCode = 1;
} finally {
  try {
    await sql.end({ timeout: 2 });
  } catch {}
}
process.exit(exitCode);
