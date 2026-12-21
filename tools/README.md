# tools/

Operational and end-to-end test scripts for the Nalara POS/ERP monorepo.
They are **not** part of the app build; they drive the deployed app with a real Chrome.

## `tools/e2e/*.mjs` — Playwright walkthroughs

These were used to build and verify the HoReCa→POS port (P1–P4): signup/login,
inventory setup, sale + COGS, stock take, closing, reports, KDS/floor merge.

Run one with Node 24+ from the repo root, providing a test account by env var:

```powershell
$env:TEST_EMAIL = 'owner@example.com'
$env:TEST_PASSWORD = '...'
node tools/e2e/p4-kds-final.mjs
```

Playwright's Chromium is configured with `channel: "chrome"` (uses the installed
Chrome, no browser download). Screenshots land in the HoReCa project's
`docs/screenshots/cloudflare/` folder.

Notes:
- `p4-final.mjs` / `p4-kds-final.mjs` create takeaway tabs and settle them; they
  leave no open tabs behind when they complete.
- They are intentionally not part of CI: they mutate real data in a test tenant.

## `tools/db/*.mjs` — database guard verification

Run against a migrated local/test database with `DATABASE_URL` set. These do not
need the app running:

| Script | What it proves |
| --- | --- |
| `verify-ledger-guards.mjs` | Journal-entry balance triggers exist; no existing entry has fewer than 2 lines or unequal debit/credit totals. `--self-test` additionally proves unbalanced headers, updates, deletions and cross-entry line moves are rejected. `--scan-only` scans existing rows without requiring the triggers, for use before applying the A1 migration. |
| `verify-audit-trail.mjs` | Database audit capture, company context, `audit_log.txid` actor correlation, secret redaction, append-only enforcement and audit-table ACLs. Rolls its test transaction back. |
| `verify-rls-hardening.mjs` | Every public table has RLS enabled, and `anon`/`authenticated` have no public table, column or sequence grants. Read-only. |
| `verify-migration-state.mjs` | Read-only preflight comparing the Drizzle migration ledger with the live schema. Detects applied-but-missing A objects and the dangerous case where a newer entry (for example manually applied `0030`) would make Drizzle skip `0029`. Exit 0 means standard `migrate` is coherent. |
| `verify-billing-entitlements.mjs` | Workstream B2 subscription/entitlement tables, RLS and privilege lockdown, audit triggers, existing-company coverage, automatic 14-day trial assignment and audited override writes. Runs in one transaction and rolls back. |
| `verify-billing-webhook-core.mjs` | Workstream B3 provider-linkage columns, trial-reminder marker, webhook idempotency ledger, dormant checkout-attempt ledger, manual billing request/review table and reviewer flag, RLS/privilege lockdown, audit capture and duplicate provider-event rejection. Runs in transactions and rolls back. |

The backup/restore procedure and the measured 18 Dec 2026 restore drill live in
[`docs/runbooks/database-backup-restore.md`](../docs/runbooks/database-backup-restore.md).

## Root scripts (kept operational)

| Script | Purpose |
| --- | --- |
| `run-build-pos.ps1` / `run-build-erp.ps1` | OpenNext build + deploy outside the agent sandbox (scheduled tasks "Nalara POS Brand Build" / "Nalara ERP Build") |
| `patch-opennext-windows.ps1` | Re-applies the Windows Smart App Control workarounds after `npm ci` |
| `triage-pos-erp.ps1/.cmd` | One-shot env/migrations/secrets fix for both Workers |
| `reconcile-schema.ps1/.cmd` | `drizzle-kit push --force` against the live DB |
| `baseline-migrations.ps1/.cmd` | Records existing migrations as applied |
| `db-preflight.mjs`, `db-schema-check.mjs` | Read-only DB checks |
| `diagnose-db.ps1/.cmd` | Read-only connection diagnosis |
| `build-deploy-pos.ps1/.cmd`, `deploy-pos.ps1/.cmd` | Earlier deploy scripts (superseded by the scheduled-task runners) |
