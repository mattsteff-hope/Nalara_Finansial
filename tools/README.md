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
