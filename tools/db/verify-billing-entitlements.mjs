#!/usr/bin/env node
// Verify the Workstream B2 subscription/entitlement database foundation.
//
// Usage:
//   DATABASE_URL=postgresql://... node tools/db/verify-billing-entitlements.mjs
//
// Runs inside one transaction and rolls everything back. Requires migration
// 0032 (and therefore the A3 permissions/RLS baseline and A2 audit function).
// Intended for a local/test database before a release. Checks the schema,
// RLS/privilege lockdown, audit triggers, trial auto-provisioning and
// backfill coverage for existing tenants.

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
    super("__rollback_billing_test__");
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
  const before = await sql`select count(*)::int as n from public.audit_events`;
  let rollbackSucceeded = false;

  await sql.begin(async (tx) => {
    // 1. Migration objects and permissions.
    const relations = await tx`
      select c.relname, c.relrowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname in ('company_subscriptions', 'company_entitlement_overrides')
      order by c.relname
    `;
    assert("B2 billing tables exist", relations.length === 2, `found ${relations.length}`);
    assert(
      "B2 billing tables have RLS enabled",
      relations.every((row) => row.relrowsecurity),
    );

    const grants = await tx`
      select count(*)::int as n
      from information_schema.role_table_grants
      where table_schema = 'public'
        and table_name in ('company_subscriptions', 'company_entitlement_overrides')
        and grantee in ('anon', 'authenticated')
    `;
    assert("anon/authenticated have no B2 table grants", grants[0].n === 0, `found ${grants[0].n}`);

    const sequenceGrants = await tx`
      select count(*)::int as n
      from information_schema.role_usage_grants
      where object_type = 'SEQUENCE'
        and object_schema = 'public'
        and object_name in ('company_subscriptions_id_seq', 'company_entitlement_overrides_id_seq')
        and grantee in ('anon', 'authenticated')
    `;
    assert("anon/authenticated have no B2 sequence grants", sequenceGrants[0].n === 0, `found ${sequenceGrants[0].n}`);

    const functions = await tx`
      select p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'create_company_trial_subscription'
    `;
    assert("trial-provisioning function exists", functions.length === 1);

    const triggers = await tx`
      select t.tgname
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and not t.tgisinternal
        and t.tgname in (
          'create_company_trial_subscription',
          'audit_row_company_subscriptions',
          'audit_row_company_entitlement_overrides'
        )
    `;
    const triggerNames = new Set(triggers.map((row) => row.tgname));
    assert(
      "B2 trial and audit triggers exist",
      triggerNames.has("create_company_trial_subscription") &&
        triggerNames.has("audit_row_company_subscriptions") &&
        triggerNames.has("audit_row_company_entitlement_overrides"),
      [...triggerNames].join(", "),
    );

    const missingSubscriptions = await tx`
      select count(*)::int as n
      from public.companies c
      left join public.company_subscriptions s on s.company_id = c.id
      where s.id is null
    `;
    assert(
      "every existing company has a subscription",
      missingSubscriptions[0].n === 0,
      `${missingSubscriptions[0].n} missing`,
    );

    // 2. New-company trial provisioning in this transaction (rolled back).
    const [company] = await tx`
      insert into public.companies (name)
      values (${`__billing_entitlements_test__${fixtureToken}`})
      returning id
    `;
    const [subscription] = await tx`
      select plan_code, status, trial_started_at, trial_ends_at,
             extract(epoch from (trial_ends_at - trial_started_at))::int as trial_seconds
      from public.company_subscriptions
      where company_id = ${company.id}
    `;
    assert("new company receives a subscription", Boolean(subscription), `company ${company.id}`);
    assert(
      "new company starts a 14-day Growth trial",
      subscription?.plan_code === "growth" &&
        subscription?.status === "trialing" &&
        subscription?.trial_seconds === 14 * 24 * 60 * 60,
      JSON.stringify(subscription ?? null),
    );

    const subscriptionEvents = await tx`
      select operation, company_id
      from public.audit_events
      where table_name = 'company_subscriptions' and company_id = ${company.id}
    `;
    assert(
      "subscription insert is audited with company context",
      subscriptionEvents.some((row) => row.operation === "INSERT" && row.company_id === company.id),
    );

    // 3. Admin override table and its audit trail.
    await tx`
      insert into public.company_entitlement_overrides
        (company_id, feature_key, enabled, reason)
      values (${company.id}, 'payroll', true, 'billing verifier fixture')
    `;
    await tx`
      update public.company_entitlement_overrides
      set enabled = false, updated_at = now()
      where company_id = ${company.id} and feature_key = 'payroll'
    `;
    const overrideEvents = await tx`
      select operation
      from public.audit_events
      where table_name = 'company_entitlement_overrides' and company_id = ${company.id}
      order by id
    `;
    const overrideOperations = overrideEvents.map((row) => row.operation);
    assert(
      "override insert and update are audited",
      overrideOperations.includes("INSERT") && overrideOperations.includes("UPDATE"),
      overrideOperations.join(", "),
    );

    throw new RollbackSignal();
  }).catch((error) => {
    if (error instanceof RollbackSignal) rollbackSucceeded = true;
    else throw error;
  });

  assert("test transaction rolled back cleanly", rollbackSucceeded);
  const after = await sql`select count(*)::int as n from public.audit_events`;
  assert("rollback left no audit events behind", before[0].n === after[0].n, `${before[0].n} -> ${after[0].n}`);
  console.log(`\nBilling entitlement database check: ${passed.length} checks passed.`);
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
