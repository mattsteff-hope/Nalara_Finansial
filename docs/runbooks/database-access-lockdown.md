# Database access lock-down and tenant-isolation boundary

**Last verified:** 18 December 2026  
**Related migration:** `0029_lock_down_supabase_data_api.sql` (Workstream A3)

## Current architecture

The ERP and POS apps connect directly to Supabase-hosted Postgres through
Drizzle using the `DATABASE_URL` server secret. Authentication is NextAuth (JWT
sessions) inside the apps; they do not use Supabase Auth, Supabase JS, PostgREST
or GraphQL.

That gives three important facts:

1. The app's Postgres role is the table owner (in Supabase, `postgres`, which has
   `BYPASSRLS`). Enabling RLS therefore does not itself isolate companies from
   each other inside the app.
2. The Supabase Data API roles (`anon`, `authenticated`) are not used by the
   product at all.
3. Publishing tables through the Data API would be a new, unauthenticated attack
   surface, not part of the current design.

## What migration 0029 changes

`0029_lock_down_supabase_data_api.sql`:

- enables RLS on every public table;
- revokes all table and sequence privileges in `public` from `anon` and
  `authenticated`;
- removes future default privileges for those roles on tables and sequences.

There are deliberately no permissive policies for those roles. Access is denied
by lack of privilege as well as by RLS. The app's owner connection continues to
work.

The A2 migration adds the same RLS/revocation treatment explicitly to its new
`audit_events` table and revokes access to the `audit_events_resolved` view.

## How to verify

```powershell
$env:DATABASE_URL = 'postgresql://...'
node tools/db/verify-rls-hardening.mjs
```

The check is read-only. It fails if any public base table has RLS disabled or if
`anon`/`authenticated` retain table, column or sequence privileges in `public`.
The 18 December 2026 local run passed with **84/84 public tables RLS-enabled and
zero grants** to either role.

An `anon`/`authenticated` attempt to read `companies` or `audit_events` is
rejected with `permission denied`.

## Tenant-isolation boundary — read this before claiming RLS isolates tenants

RLS currently blocks the Supabase Data API roles. It does **not** enforce
company-level isolation for the app's own owner connection. Company scoping in
the app remains the responsibility of application queries and authorization
helpers (`requireSession`, `requireAccountingWrite`, company-id predicates).

If we later want database-enforced tenant isolation for the app itself, we need
a separate piece of work:

- a non-owner, least-privilege application role that does not have `BYPASSRLS`;
- per-request tenant/user context (for example a trusted transaction-local
  setting) established before queries;
- RLS policies on every tenant table, with tests proving cross-company reads and
  writes fail;
- a migration/connection change to use that role everywhere.

That is intentionally **not** part of A3. Do not describe the current state as
“database-enforced multi-tenancy”.

## Service-role and credential review (18 Dec 2026)

- No `@supabase/supabase-js` dependency or Supabase client creation in the repo.
- No `service_role` key or `SUPABASE_*` environment references.
- `DATABASE_URL` is read only by server-side modules (`packages/db`, server
  actions, API routes). Client components checked do not import `@nalara/db` or
  reference the database secret; the only `process.env` values in client files
  were `NEXT_PUBLIC_*` app URLs.
- The Postgres connection remains server-only in Worker/build environments. Do not
  expose it through a `NEXT_PUBLIC_*` variable.

## Rule for future tables

Every new tenant/financial table must enable RLS and have no grants to
`anon`/`authenticated` in the same migration that creates it. Run
`verify-rls-hardening.mjs` after the migration. The new Workstream B/C/D tables
(billing state, integration connections, AI data/logs) require this before they
can rely on the lock-down.

## Residual risks

- A database owner/credential compromise can disable triggers or RLS. The DB
  guards protect against application bugs and the Supabase Data API path, not a
  leaked `postgres` password.
- A future migration or developer could grant Data API privileges to a new table
  without noticing. The verification script is the regression check.
- Application-level authorization is still the only tenant boundary for the direct
  app connection. The shared-ledger design depends on every query keeping its
  `company_id` predicate and on the existing auth helpers.
