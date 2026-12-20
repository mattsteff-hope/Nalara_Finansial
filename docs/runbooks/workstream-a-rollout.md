# Workstream A rollout and rollback runbook

**Applies to:** migration `0029` (RLS lock-down), migration `0031_foundation_guards`
(the A1 ledger balance guard plus the A2 database audit schema, triggers and view),
the ERP backup-route hardening and the A5 operational guardrails. `0030` (POS index
migration) is the prerequisite immediately before `0031`.

> **Newer migrations:** the Drizzle journal now contains Workstream B migrations
> after `0031` (currently including `0032_billing_entitlements` and
> `0033_billing_webhook_core`, `0034_billing_trial_reminders` and
> `0035_billing_checkout_sessions`). A normal `drizzle-kit migrate` run on the
> latest checkout will apply them too. Follow
> [`workstream-b-rollout.md`](workstream-b-rollout.md) for B2 and any later B
> migration runbooks for their dependencies, apply order and checks; the A
> post-deploy checks below do not cover Workstream B. Do not deploy B application
> code while its required migrations are still pending.

## Preconditions

- A fresh backup has been taken and the restore procedure in
  [`database-backup-restore.md`](database-backup-restore.md) is understood.
- A valid production `DATABASE_URL` is available. The local `.env.local` value present
  earlier on 18 December 2026 was rejected by the Supabase pooler, so production
  preflight and apply could not be run from this machine at that time. The credential
  was corrected later that day and `0029`–`0031` were applied; verify credentials again
  before any later re-run.
- The target is Supabase Postgres with the `postgres`, `anon` and `authenticated` roles
  present. The app continues to connect as the table-owner role.
- The migration journal and snapshots are in a clean, committed state. Do not apply
  this while unrelated migration files are uncommitted.
- The migration SQL file is BOM-less. A UTF-8 BOM at the start of a migration makes
  Drizzle's SQL runner fail at the first statement.
- The live Drizzle migration ledger is checked before any apply. Production migration
  `0030` was applied through a one-off fixed-SQL maintenance route (see `DEPLOY.md`),
  so do not assume its journal row exists or that `0029` and `0031` are ordered safely.

## 1. Pre-migration checks

Read-only; safe to run on the current production schema.

```powershell
$env:DATABASE_URL = 'postgresql://...'

# A1 data preflight: no trigger is required yet.
node tools/db/verify-ledger-guards.mjs --scan-only

# Migration ledger vs. live schema. Must exit 0 before applying.
node tools/db/verify-migration-state.mjs

# Before 0029 this is expected to fail and tells us how many tables are exposed.
node tools/db/verify-rls-hardening.mjs
```

`verify-migration-state.mjs` is read-only. Exit 0 with pending `0029`/`0030`/`0031`
means standard Drizzle `migrate` is coherent. It exits 1 when:

- a newer journal row is applied but an older one (especially `0029`) is missing —
  Drizzle would skip the older migration forever;
- `0029`, `0030` or `0031` is marked applied while its schema effects are incomplete;
- one or more `0031` objects already exist while `0031` is not recorded — its
  `CREATE TABLE`/`ADD COLUMN` statements are not idempotent and would fail;
- the database has public tables but no Drizzle migration ledger.

The preflight has been exercised locally against three simulated production states:
ledger at `0028` with `0030` indexes already present (safe), ledger at `0030` with
`0029` missing (blocked), and ledger at `0029` with RLS missing (blocked). The safe
case then went through the real Drizzle migrator successfully: `0029` applied, `0030`
was a no-op because every index statement uses `IF NOT EXISTS`, then `0031` applied,
and the ledger/audit/RLS verification scripts all passed.

### Reconciling the production migration ledger

Do **not** run the legacy `baseline-migrations.mjs` or insert all local hashes to "make
the errors go away": that marks `0029`/`0031` as applied without installing their RLS,
triggers, audit table or journal guards.

- If the ledger stops at `0028` and the `0030` indexes already exist, normal migrate is
  safe: `0029` applies, `0030` no-ops (`IF NOT EXISTS`), then `0031` applies.
- If the ledger records `0030` but not `0029`, stop. Apply the verified `0029` SQL
  separately (it is idempotent) and insert/repair the journal rows with the real file
  hash and journal `when` values, or otherwise reconcile the ledger before continuing.
- If `0029` is recorded but RLS/revokes are incomplete, or `0031` is recorded but its
  objects are incomplete, treat the database as mis-baselined and repair it under
  explicit owner approval before any normal migrate.
- Take and verify the fresh backup before any manual reconciliation.

Do not proceed with A1 if the scan finds journal entries with fewer than two lines
or unequal debit/credit totals. Those rows need an explicit accounting decision and a
correcting entry; the balance trigger cannot commit new changes to a still-invalid
entry and will not silently fix old data.

Take/verify the database backup. Record the Supabase backup schedule/PITR posture
(see the backup runbook; PITR add-ons were previously declined).

## 2. Apply migrations

Use the repo's normal migration path (`drizzle-kit migrate`, as in the deploy scripts),
in journal order:

1. `0029` RLS lock-down.
2. `0030` POS indexes (idempotent; may no-op if the maintenance route already applied them).
3. `0031_foundation_guards` — generated A2 schema objects plus the A1/A2 guard SQL.

The A2 schema changes add `audit_log.txid` (nullable for historical rows; new rows
default to `txid_current()`), create `audit_events` and its indexes, and install the
A1 balance functions/triggers plus the audit functions/triggers/view. The audit table
has no FK to companies by design.

`0030` uses `CREATE INDEX IF NOT EXISTS` for all 13 indexes, so it is safe if the
maintenance route already created them. Do not edit or hand-apply `0031` partially:
re-run the preflight if the migration runner fails mid-deployment.

If the migration runner is unavailable, do not hand-apply only part of `0031` and call
it done: the schema, triggers/functions and view must be applied together.

## 3. Deploy the ERP code

Deploy the ERP Worker after the database migrations (the old code is additive-safe, but
deploying after the guards makes the first public request run against the intended
schema).

The ERP backup route should contain both changes from A4:

- the table scan selects `BASE TABLE` relations only (views are excluded);
- the generated company backup disables and re-enables user triggers around its data
  load.

If operational webhook alerts are wanted, set `OPS_ALERT_WEBHOOK_URL` as an ERP
Worker secret (or local server env). Without it, A5 failures are logged but no external
alert is delivered. See [`operational-guardrails.md`](operational-guardrails.md).

## 4. Post-deploy verification

```powershell
node tools/db/verify-migration-state.mjs
node tools/db/verify-ledger-guards.mjs
node tools/db/verify-audit-trail.mjs
node tools/db/verify-rls-hardening.mjs
```

Then smoke-test the application:

1. Sign in as a non-founder user.
2. Post a balanced manual journal entry and confirm it appears.
3. Open **Settings → Data backup** and download a backup; confirm the response is SQL
   and begins with the expected header. Do not restore a production company backup over
   production data.
4. Confirm no DB trigger errors appear in the Worker logs.
5. Check that a new app audit row carries a non-null `txid` and joins to database audit
   events for the same transaction.
6. Exercise a backup download and a settlement pull; check that failures log with the
   `[ops]` prefix and, when configured, reach the operator webhook.

## 5. Rollback / emergency handling

The migrations are additive and backup-safe. Prefer fixing forward.

- **Do not drop `audit_events` or `audit_log` after production use**: that destroys the
  audit trail. If A2 logic is wrong, add a new migration/fix; do not delete history.
- **Emergency trigger disable** (only with an explicit incident decision and owner
  credentials):
  - `ALTER TABLE public.journal_entry_lines DISABLE TRIGGER USER;` would stop the A1
    guards. This weakens the invariant and should be time-boxed; re-enable immediately
    after remediation and run the verification scripts.
  - The audit append-only triggers can be disabled similarly, but the audit trail must
    never be deleted or rewritten as a convenience.
- **RLS 0029:** do not restore `anon`/`authenticated` grants to make debugging easier.
  The app never uses the Supabase Data API. If a future read API needs a role, create
  it with explicit least-privilege policies as a separate design.
- **Backup route:** revert code only if the generated backup is unusable; the
  trigger-disable statements are deliberate and do not change application data. If old
  code is restored, do not expect company backup restores to be free of duplicate audit
  events.
- Restoring data from a pre-migration database backup is a last resort and can lose
  post-backup writes. Re-run the post-deploy verification after any restore.

## 6. Open controls before public pricing

- Confirm the production RPO (Supabase-managed backup retention/PITR and/or a scheduled
  logical export) and repeat the restore drill on a production-sized copy.
- Wire the A5 operational guardrails into Billing webhook and AI endpoints when those
  endpoints are built; the current sync/backup wiring is only the first slice.
