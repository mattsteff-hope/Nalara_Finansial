# Workstream B3 — manual billing request/review flow

**Status: 21 December 2026.** Paid plan activation in this release is manual.
No payment-provider credentials are required. The Xendit subscription webhook
route and its provider adapter were removed from the shipped ERP before this
rollout. The earlier provider-neutral event and checkout-session tables remain
in migrations `0033` and `0035` as dormant infrastructure, but there is no
webhook endpoint and the customer Billing & plan page does not call a hosted
checkout provider.

## What is live

- A Client Admin sees plan cards on **Billing & plan** when their company is
  non-legacy and has no pending request. Active Starter companies are offered
  Growth; active Growth/legacy companies are not offered a downgrade. Trial,
  past-due and cancelled companies can request Starter or Growth.
- Submitting a plan card creates a row in `billing_manual_requests`
  (migration `0036`) with the price snapshot, optional payment reference and
  requesting user. **No subscription or entitlement changes at this point.**
  One pending request per company is enforced by a partial unique index.
- A billing reviewer sees a **Manual billing review** card at the top of the
  same Billing & plan page. Reviewers are users with
  `users.billing_reviewer = true` (independent of their primary role) or the
  existing `Nalara Platform Admin` role. Only a reviewer can call
  approve/reject server actions; those actions re-check the flag in the
  database.
- **Approve and activate** locks the request and subscription in one
  transaction, applies the canonical `checkout.paid` state transition with
  provider `manual`, sets the selected plan active for one UTC calendar month
  from the approval time, marks the request approved and records the decider,
  note and application audit row. A double approval returns the already
  approved result without changing the period again.
- **Reject** and a Client Admin's **Withdraw request** leave the subscription
  unchanged and are audited. Approved, rejected and withdrawn rows remain in
  the table as history; the review card only lists pending rows.
- The page shows a pending-request card to the company, including plan,
  amount, submitted date and optional payment reference.

## Reviewer access

`users.billing_reviewer` defaults to false and is not editable from a customer
screen. After migration `0036`, grant it to the explicitly chosen reviewer:

```sql
update public.users
   set billing_reviewer = true
 where email = '<chosen-reviewer-email>'
   and role = 'Client Admin'
returning id, email, billing_reviewer;
```

Use the same reviewer account to open Billing & plan and approve/reject. Do
not print production credentials in the repo. Existing production companies
are on `legacy` access and therefore do not see plan cards; test the requester
side with a fresh trial company/sign-up, then use the reviewer account to
approve its request.

## Database and security

- Migration: `packages/db/drizzle/0036_billing_manual_requests.sql`.
- The table has RLS enabled, zero privileges for `anon` and `authenticated`,
  audit trigger `audit_row_billing_manual_requests`, two lookup indexes and
  the `uq_billing_manual_requests_company_pending` partial unique index.
- Constraints: Starter/Growth only, positive IDR amount, statuses
  `pending|approved|rejected|withdrawn`.
- App audit rows: `Manual billing request submitted`,
  `Manual billing request approved`, `Manual billing request rejected`,
  `Manual billing request withdrawn`. Approval's audit row shares the
  subscription-update transaction.
- Prices come from the same plan catalogue as B2/B5: Starter Rp99,000 and
  Growth Rp249,000 per company per month, excluding PPN. Approval starts a
  one-month active period; there is no automatic recurrence, renewal,
  dunning, receipt or provider invoice in this release.

## Verification and rollout

- Unit suite: 181 tests pass after removing the Xendit adapter and old checkout-provider
  tests and adding `manual-plan-choices.test.ts` (trial/past-due/cancelled,
  active Starter/Growth, legacy and invalid plan-code cases).
- Temporary local Postgres integration (migration `0032`–`0036` applied to the
  migration clone) verified submit-without-activation, pending duplicate
  refusal, reviewer flag access, approval → active Growth with
  `billing_provider = manual` and a one-month period, idempotent re-approval,
  rejection leaving the trial, withdrawal and stale-decision refusal.
- Production rollout completed on 21 December 2026: fresh backup
  `C:\Nalara Finansial\backups\nalara-full-20261221T095712Z.dump` (1,403,168
  bytes; SHA-256 `d15e0520a6706181870778aec832015ff270a971ab81ee715d8b395a31d586f7`;
  `pg_restore --list` OK) was taken first, Drizzle applied `0033`–`0036` and the
  post-migration checks passed: B3 32/32, B2 13/13, RLS 90/90, audit 35/35.
  `billing_reviewer` was granted to the founder-selected Client Admin account
  (`mattsteff@hopemityconsulting.com`; one reviewer out of 11 users).
  `main` was pushed `2dce7b4..4ea05ff` and Workers Builds published it:
  `/pricing` is 200 with manual-activation copy, both landings link to it, and
  the removed `/api/billing/webhooks/xendit` returns 404. No provider credentials
  were needed.
- Post-migration read-only checks:

```powershell
node tools/db/verify-billing-entitlements.mjs
node tools/db/verify-billing-webhook-core.mjs
node tools/db/verify-rls-hardening.mjs
node tools/db/verify-migration-state.mjs
```

The B3 verifier now also checks the manual-request table (RLS, grants,
sequence, audit trigger, partial index and constraints) and the reviewer
column.

For support handling and escalation, see the internal
[`billing-support.md`](billing-support.md) runbook. It records the missing
founder/accountant inputs without inventing public policies.
