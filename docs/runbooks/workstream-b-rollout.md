# Workstream B2 rollout and billing override runbook

**Applies to:** migrations `0032`–`0036`, the B2 subscription/entitlement
model, B2 feature gates, platform-admin subscription controls and the manual
billing request/review flow. Automated hosted checkout, receipts and B6
legal/billing operations are not live.

> **B3 manual billing (21 December 2026):** the journal now includes
> `0033_billing_webhook_core` (provider-linkage columns plus inert webhook
> ledger), `0034_billing_trial_reminders` (one-time trial-reminder marker),
> `0035_billing_checkout_sessions` (dormant provider-neutral checkout table)
> and `0036_billing_manual_requests` (manual request/review queue plus the
> `users.billing_reviewer` flag). The Xendit webhook route and adapter were
> removed from this release; no provider credentials are required. Billing &
> plan now submits manual requests and an explicitly granted reviewer approves
> or rejects them. See
> [`workstream-b3-manual-billing.md`](workstream-b3-manual-billing.md). A normal
> `drizzle-kit migrate` on this checkout applies 0033 through 0036 after 0032;
> verify with `node tools/db/verify-billing-webhook-core.mjs`.

> **Production rollout — 21 December 2026:** fresh backup
> `C:\Nalara Finansial\backups\nalara-full-20261221T095712Z.dump` (1,403,168 bytes,
> SHA-256 `d15e0520a6706181870778aec832015ff270a971ab81ee715d8b395a31d586f7`,
> `pg_restore --list` OK) was taken before migrating. Drizzle applied `0033`–`0036`;
> production is at ledger `0036_billing_manual_requests` with no pending migrations.
> Post-migration B2 (13/13), B3 (32/32), RLS (90/90) and audit (35/35) checks passed.
> The billing-reviewer flag was granted to the founder-selected Client Admin
> (`mattsteff@hopemityconsulting.com`); one of 11 users has the flag. `main` was
> pushed `2dce7b4..4ea05ff`. Workers Builds published the ERP code: `/pricing` is
> 200 with the manual-activation copy and prices, both landings have pricing links,
> signed-out Billing redirects to `/login`, and the removed
> `/api/billing/webhooks/xendit` route returns 404.

## Commercial decisions (20 December 2026)

- **Growth fair-use guardrails:** 50 active employees, 25 projects and 3 active
  marketplace/delivery connectors. Budgets and AI remain uncapped. Legacy/founding
  access is unlimited. Feature overrides do not lift the caps.
- **B1 monthly prices:** Starter Rp99,000 and Growth Rp249,000 per company per
  month, excluding PPN. Monthly billing first; annual pricing is not available.
  The 14-day no-card Growth trial is unchanged.
- **Billing provider:** deferred for this release. Xendit Subscriptions was the
  earlier choice, but its webhook route and adapter were removed; automated
  checkout, provider-managed renewal and receipts remain unimplemented. Paid plan
  activation is a manual request/reviewer decision; no provider credentials are
  required for the current flow.
- **B4 trial choice:** every new company keeps the 14-day Growth trial. There is no
  plan picker at signup; plan selection happens later at upgrade.
- **B7 public claims:** show only shipped capabilities at launch. WhatsApp reminders,
  the five industry modules, bank/QRIS feeds, marketplace/delivery sync, e-Faktur/
  Coretax transmission and low-stock alerts are not advertised; see
  [`workstream-b7-public-claims.md`](workstream-b7-public-claims.md).

## Production status (18 December 2026)

Migrations `0029`–`0032` were applied to production after a pre-migration full logical
backup was taken and its archive integrity verified. Post-migration checks passed:
the Drizzle ledger is current at `0032`, RLS is enforced on 87/87 public tables, the
B2 database check passes 13/13, the audit-trail check passes 35/35, the ledger guard
scan reports 4/4 triggers and no unbalanced entries, and all three existing companies
were backfilled to `legacy` / `active`. The B2 application code was **not** pushed or
deployed in that step; this runbook remains the procedure for a fresh environment or a
future B2 code rollout.

## Preconditions

- Workstream A migrations `0029`, `0030` and `0031` are applied and verified. `0032`
  depends on the A2 `audit_row_change` function and audit triggers created by `0031`.
- A fresh, verified production backup has been taken; see
  [`database-backup-restore.md`](database-backup-restore.md). Do not apply `0032`
  without a backup that can be restored.
- `packages/db/.env.local` contains the correct production **Session pooler**
  connection string and current database password. The credential was corrected on
  18 December 2026 after an earlier Direct-host/password failure; never copy it into
  the repository or chat.
- The migration SQL is BOM-less. The journal/snapshot files are committed and there
  is no unsupported hand-applied migration ledger state.
- The B2 application code is ready to deploy after the database step. Local `main`
  currently contains the B2 commits ahead of `origin/main`; pushing them must be
  coordinated with any uncommitted POS/auth/i18n work from other sessions.

## 1. Pre-migration checks

Run with the production `DATABASE_URL` in the process environment, never from a
committed file:

```powershell
$env:DATABASE_URL = 'postgresql://...'

node tools/db/verify-migration-state.mjs
node tools/db/verify-ledger-guards.mjs --scan-only
node tools/db/verify-rls-hardening.mjs
```

The migration-state check must show the A migrations are coherent. `0032` is expected
to be pending until it is applied. If the ledger is at `0028` or is missing an A
migration, stop and reconcile it with the
[Workstream A rollout runbook](workstream-a-rollout.md) before touching B2.

Take and verify the backup now, immediately before applying `0032`.

## 2. Apply migration `0032_billing_entitlements`

Use the repository's normal Drizzle migration path (`drizzle-kit migrate`) in journal
order. Do not hand-apply only the generated table DDL or only the custom SQL at the end
of the file; the migration must be applied atomically.

`0032` does all of the following:

- creates `company_subscriptions` (one per company) and
  `company_entitlement_overrides` (unique company + feature);
- backfills every existing company to the internal `legacy` plan with `active` status;
- installs a trigger on `companies` so every newly created company, including POS
  signup, receives a `growth` plan with a 14-day `trialing` subscription;
- enables RLS and revokes table/sequence grants from `anon` and `authenticated`;
- installs audit triggers for both new tables using the A2 audit function.

If the runner reports a partial failure, stop. Do not run hand-crafted DDL against
production to "finish" the migration. Inspect the error with the backup/restore
runbook and owner approval.

The plan code and 14-day default are also encoded in
`apps/erp/src/lib/billing/plans.ts`; changing one without a migration will make the
database-created trial diverge from the application's plan catalogue.

## 3. Post-migration verification

```powershell
node tools/db/verify-billing-entitlements.mjs
node tools/db/verify-audit-trail.mjs
node tools/db/verify-rls-hardening.mjs
node tools/db/verify-migration-state.mjs
```

Expected results on the verified local baseline:

- `verify-billing-entitlements.mjs` passes all 13 checks (tables, constraints, grants,
  backfill coverage, trial trigger, audit triggers and override audit capture).
- The audit-trail and RLS checks still pass; B2 adds two RLS-protected public tables
  and their audit triggers.
- Existing companies all have a subscription row. Do not create synthetic companies
  in production just to test the trigger; the verifier uses rollback transactions.
- `verify-migration-state.mjs` reports `0032_billing_entitlements` applied.

Before deploying the ERP code, run a read-only smoke query to confirm every existing
company has a subscription and that no unexpected `past_due` or `cancelled` rows were
created by the backfill. The expected backfilled state is `legacy` / `active`.

## 4. Deploy and smoke-test the ERP code

Do not push or deploy the B2 code while migration `0032` is still pending: the
accounting, settings, projects and billing pages now query the new tables.

Deploy the ERP Worker only after the migration and checks above pass, and only after
the other session's POS/auth/i18n changes are reconciled with the release branch. This
runbook does not authorize a push.

Smoke tests after deployment, using a staging or test company first:

1. Open **Billing & plan** from Settings. Confirm the plan, status and included modules
   render and that the page does not offer a checkout yet (B3 is not live).
2. Confirm an existing company is on Founding access (`legacy` / `active`).
3. Sign up a new test company and confirm it receives `growth` / `trialing` with a
   trial end exactly 14 days after creation. Do not use a real customer address for
   the test.
4. Confirm Starter-only data remains accessible: Chart of Accounts management still
   works on `/dashboard/annual-budget`, while budget ceilings, lines, spend logging,
   imports and the company-wide roll-up are gated.
5. Confirm a Starter-equivalent company cannot use payroll, marketplace/delivery
   integrations or projects; server actions reject forged requests.
6. Sign in as a platform admin, open the test company from the Practice Overview with
   a support reason, and verify the Subscription administration controls as described
   below. Use a dedicated test company, not a customer.

## 5. Platform-admin support workflow

Use **Practice Overview -> open company (logged reason) -> Subscription
administration** on the company support page. Do not edit `company_subscriptions` or
`company_entitlement_overrides` directly.

### Plan, status and trial

- Choose the plan (`starter`, `growth` or `legacy`), status (`trialing`, `active`,
  `past_due` or `cancelled`) and optional trial end date.
- Enter a reason of at least 5 characters and save.
- A `trialing` subscription requires a trial end date. Date inputs are UTC calendar
  days and are stored as the end of that UTC day.
- Saving writes the subscription plus an application `audit_log` row in the same
  transaction. The DB audit trigger also records the old/new row. The actor resolves
  through `audit_log.txid` to the `audit_events` view.
- The target company's Billing & plan page and the cached dashboard routes revalidate.

### Feature overrides

- Choose one feature, an action (`Grant`, `Revoke` or `Clear override`), an optional
  expiry date and a reason.
- Grant/revoke upserts the single override for that company + feature. Clearing
  deletes it. Both paths write an app audit row in the same transaction.
- Expired overrides are ignored by entitlement resolution. Overrides are applied after
  plan features, so a grant can restore access during `past_due`/`cancelled` and a
  revoke can remove a feature from an otherwise active plan.
- Use the smallest, time-bounded override that solves the support case. Record the
  reason for granting, revoking or clearing. A feature override is not a substitute
  for correcting a plan/status that is wrong for all future billing.

### Important operational note

Automated hosted checkout is not live. A trial-expired company can submit a manual
plan request on Billing & plan; a billing reviewer must verify payment and approve it
before Growth features return. Granting Growth access through the platform-admin
control is still available for support cases. Deploying the B2 feature gates without
the manual request flow or an extension policy would lock trial-expired companies out
of Growth modules.

## 6. Known B2 boundaries

- **Budgets:** payroll, projects, marketplace/delivery integrations and budget
  management are Growth-gated. Chart-of-Accounts management remains available to
  Starter. Read-only budget reporting and dashboard budget summaries are intentionally
  left available for continuity; they are not budget-editing capabilities.
- **Fair-use limits:** Growth guardrails were selected on 20 December 2026 and are
  enforced server-side for active Payroll employees, projects and active
  marketplace/delivery connectors. Budgets and AI are uncapped; `legacy` is unlimited.
  Feature overrides do not lift the caps. The Billing & plan page shows current usage
  against each shipped capped metric; the connector readout stays hidden while the
  integration module is in development.
- **In-development feature keys:** the `integrations` and `ai` entitlement keys are
  provisioned for the B2 gates, but only the mock connector exists and no AI endpoint
  is built. Billing & plan labels both modules **In development**, and the public
  pricing page lists them under roadmap rather than available features.
- **B5 pricing page (live 21 December 2026):** `/pricing` shows the
  founder-set prices with a bilingual comparison, FAQ, and a truthful
  capabilities/roadmap section. It is linked from both ERP landings and from the auth
  screens. The copy now describes manual activation review, not self-serve checkout.
  See [`workstream-b5-pricing.md`](workstream-b5-pricing.md).
- **B3/B4 manual billing:** a Client Admin can request Starter/Growth on Billing &
  plan (legacy companies see no plan cards; active plans are only offered a higher
  plan). A user with `users.billing_reviewer = true` or the `Nalara Platform Admin`
  role can approve or reject pending requests on the same page. Approval activates
  the selected plan for one month with `billing_provider = manual`; rejection and
  withdrawal leave entitlements unchanged. See
  [`workstream-b3-manual-billing.md`](workstream-b3-manual-billing.md).
- **B3/B4/B6 remaining:** automated hosted checkout/renewal, receipts, dunning and
  the legal/billing-operations package are not present. Trial reminders exist in
  code; production Inngest/Resend scheduling still needs verification. The
  internal manual-flow support guide is written in
  [`billing-support.md`](billing-support.md); customer-facing legal documents,
  support address, PPN/receipt treatment and notification emails remain open.

## 7. Rollback and incident handling

- Migration `0032` is additive and backup-safe; prefer fixing forward with a new
  migration over dropping tables. The tables hold subscription/override history.
- Rolling back the ERP code while leaving `0032` in place is safe at the database level:
  older code ignores the new tables and the new-company trigger does not break existing
  paths. Do not roll back the migration only; coordinate code and database changes.
- Do not disable or remove the B2 audit triggers in production to make an edit easier.
  The B2 app audit rows and DB audit events are the support audit trail.
- If a subscription row is wrong, correct it through the platform-admin workflow with
  a reason. If the workflow itself is unavailable, treat that as an incident and use
  the backup/restore runbook rather than unlogged SQL.
- After any repair, re-run the post-migration checks and do not mark the change done
  until the audit actor can be resolved and the Billing & plan page reflects the
  intended entitlement.

## 8. Remaining limitations after the 21 December rollout

- B1 final packaging validation and any later price changes. The initial pricing and
  fair-use guardrails were recorded on 20 December 2026.
- Automated B3 checkout, renewal automation, receipts and end-to-end provider
  verification (manual request/review is the current paid path). The trial reminder
  job exists but Inngest/Resend production scheduling still needs to be verified.
- B4 automated paid upgrade and renewal (the founder confirmed every new company
  starts the 14-day Growth trial; manual request/review handles activation now).
- B6 terms/privacy/refund/AI notices, support address, billing support runbook and
  SaaS PPN/receipt confirmation. The internal billing support runbook draft is
  written in [`billing-support.md`](billing-support.md); it flags these
  founder/accountant decisions rather than inventing them.
