# Database backup, restore and verification runbook

**Owner:** Platform / engineering  
**Last drill:** 18 December 2026 (local PostgreSQL 17.12)  
**Related workstream:** ERP improvement plan — Workstream A (A4 restore drill)

## Scope

This runbook covers the shared Nalara Postgres database (ERP + POS) and the two
restore paths:

1. **Database-level logical backup** — `pg_dump` / `psql`, for rebuilds and drill tests.
2. **Per-company SQL backup** — ERP → Settings → Data backup → **Download backup (.sql)**, for restoring a single company into a migrated, empty schema.

Supabase-managed backups / PITR are a separate control and cannot be verified from
this repository. See “RPO and open production checks” below.

## What the 18 December drill proved

Environment: local PostgreSQL 17.12, schema built from the current Drizzle schema,
with migration `0029` RLS lock-down, the A1 ledger guard and the A2 audit capture
applied. Test data: 1 company, 1 user, 1 balanced journal entry (2 lines), 1 invite,
1 application audit-log row and 7 database audit-event rows.

| Check | Result |
|---|---|
| Full schema + data dump | 310,406 bytes, ~1.5 s |
| Full restore into an empty database (`psql -1`) | exit 0, ~9.7 s |
| Row counts after restore | Match source: companies 1, users 1, journal_entries 1, journal_entry_lines 2, audit_events 7, audit_log 1, invites 1 |
| Sequence values after restore | Match source (`companies_id_seq` 17, `journal_entries_id_seq` 19, `audit_events_id_seq` 25, `audit_log_id_seq` 5) |
| Ledger guard read-only scan | 0 unbalanced/short entries |
| Audit guard self-test (rolled back) | 35/35 checks passed |
| RLS lock-down check | 84/84 public tables RLS-enabled; anon/authenticated have no public table, column or sequence grants |
| Trigger state after full restore | All 57 user triggers enabled |
| Per-company API backup | 16.7 KiB, 81 tables with trigger guards; excludes the `audit_events_resolved` view |
| Per-company API backup restore (`psql -f`) | exit 0, ~0.64 s; company-scoped counts match source exactly (8 audit events, 4 audit-log rows, all source rows); all 57 triggers re-enabled; RLS 84/84 |

**Important discovery:** a full schema+data dump creates triggers and other
post-data objects after the data has loaded, so a normal full restore did not
duplicate audit rows. By contrast, a **data-only restore into an existing migrated
schema with triggers active doubled the `audit_events` count (7 → 14)**. That is the
mode the per-company SQL backup uses. The ERP backup generator has therefore been
changed to wrap its data load in `ALTER TABLE ... DISABLE TRIGGER USER` /
`ENABLE TRIGGER USER` statements inside its existing transaction, while leaving
foreign-key constraints active. The `audit_events` history is restored as ordinary
data and no synthetic restore-time audit events are produced.

The API backup's table discovery was also narrowed to `BASE TABLE` relations. An
audit read view (`audit_events_resolved`) has a `company_id` column and would
otherwise have been treated as a company table; views cannot have triggers
disabled and are not restorable data targets. The API drill caught this and now
excludes views from both the trigger-disable list and the insert list.

## Preconditions for any restore

- Restore into an **empty, migrated** database (or a fresh Supabase project/branch
  with the same schema). Never restore a company backup into a populated company.
- The target must have the `anon` and `authenticated` roles if the source migration
  `0029` / ACL statements are included. Supabase provides these roles by default;
  for other Postgres targets, create them before restoring ACLs.
- Use the table owner role (in production, the `postgres` role) so the backup's
  `ALTER TABLE ... DISABLE TRIGGER USER` statements are permitted.
- Do not copy backup files into this repository. They contain business data and
  password hashes.

## A. Database-level restore drill

Take a full dump (schema + data):

```powershell
pg_dump -h <host> -p 5432 -U postgres -d postgres -Fp -f nalara-full-<date>.sql
```

Restore into an empty database:

```powershell
psql -h <target-host> -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -1 -f nalara-full-<date>.sql
```

`-1` wraps the restore in one transaction. It is not required for a full dump
(triggers are created after the data section), but it gives an all-or-nothing
restore and is useful for catching failures before committing.

Then run the checks in section C.

## B. Per-company SQL backup restore

1. Sign in to ERP as Client Admin → Settings → Data backup → **Download backup (.sql)**.
2. Restore into an empty, migrated database that already has the same schema:

   ```powershell
   psql -h <target-host> -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -f nalara-backup-<company>-<date>.sql
   ```

   The file contains its own `BEGIN` / `COMMIT`. It temporarily disables user
   triggers on the tables it loads, then re-enables them before committing.
   Foreign-key constraints stay active. If any statement fails, the transaction
   rolls back (including the trigger-disable changes).

3. Treat the restored data as unverified until section C passes. The backup is a
   logical snapshot, not continuous protection.

The file excludes NextAuth `sessions`, `accounts` and `verification_tokens`. It
does include company users (and their password hashes), audit rows and all
company-scoped business tables reachable through `company_id` / foreign keys.

## C. Post-restore verification

Set `DATABASE_URL` to the target database and run all three guard checks:

```powershell
node tools/db/verify-ledger-guards.mjs
node tools/db/verify-audit-trail.mjs
node tools/db/verify-rls-hardening.mjs
```

- `verify-ledger-guards.mjs` — read-only scan for journal entries with fewer than two
  lines or unequal debit/credit totals; checks the 4 ledger constraint triggers.
- `verify-audit-trail.mjs` — self-test inside a transaction that is always rolled
  back (35 checks): audit events, company context, actor correlation, redaction,
  append-only enforcement.
- `verify-rls-hardening.mjs` — read-only check that every public table has RLS
  enabled and `anon`/`authenticated` have no public object privileges.

Additionally compare row counts and sequence values against the source for the
core tables (`companies`, `users`, `journal_entries`, `journal_entry_lines`,
`audit_events`, `audit_log`, plus any business tables in scope / the company
counts for that company).

## D. RPO and open production checks

The repository cannot prove the production backup schedule. As of the 10 December
2026 DEPLOY note, Supabase PITR add-ons were declined and operators were asked to
verify Supabase → Project Settings → Database → Backups. The per-company download
is user-triggered, so it has no RPO by itself.

**Open items before public pricing (Workstream A gate):**

- Confirm and record the Supabase backup schedule and retention for the production
  project (read-scoped Supabase token may be needed).
- Decide whether to add an off-machine scheduled logical backup (for example a
  nightly `pg_dump` to R2/another bucket) and define its RPO.
- Measure restore time on a production-sized copy, not only the local drill.
- Repeat this drill after any migration that adds triggers, RLS or audit tables.

Until those are confirmed, do not describe the production RPO as established.
