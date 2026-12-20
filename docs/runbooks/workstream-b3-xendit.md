# Workstream B3 — Xendit Subscriptions webhook boundary

Status: **20 December 2026 — partially implemented, not live-verified, not deployed.**

The founder selected **Xendit Subscriptions** as the first billing provider.
The provider-neutral subscription event core and its migration `0033` exist on
local `main`, together with Xendit callback verification and payload mapping.
The provider-neutral trial-ending reminder job and its migration `0034` are also
implemented (see below), as is the provider-neutral checkout-session core in
migration `0035`. A concrete Xendit Payment Session adapter, real hosted-checkout
UI/API, actual charging, receipts and cancellation operations do not exist yet.
A dev-only mock checkout UI can exercise the B4 plan-selection flow locally.

## Implemented boundary

Endpoint: `POST /api/billing/webhooks/xendit` in the ERP app.

- Configuration: `XENDIT_CALLBACK_TOKEN` is required (see `.env.example`).
  With it unset the route returns `503` and never touches the database.
- Authentication: `x-callback-token` must match the configured token. The
  comparison hashes both values and uses a constant-time compare. A missing or
  wrong token returns `401` before the body is parsed.
- Request limit: 256 KiB; only the SHA-256 digest of the raw body is persisted.
- Responses: `200` for processed, duplicate or deliberately ignored callbacks;
  `400` for malformed/rejected events; `500` for unexpected processing errors so
  Xendit can retry. The route logs identifiers and messages, never the raw body
  or callback token.
- Xendit authenticates these callbacks with its dashboard callback token. This
  is the provider's verification mechanism; it is not an HMAC signature.

## Event mapping

The mapping follows Xendit's [subscription webhook reference](https://docs.xendit.co/apidocs/subscription-webhook)
and [webhook guidance](https://docs.xendit.co/docs/handling-webhooks) checked
on 20 December 2026.

| Xendit callback | Canonical Nalara event |
| --- | --- |
| `recurring.cycle.succeeded`, `cycle_number = 1` | `checkout.paid` — sets the purchased public plan active |
| `recurring.cycle.succeeded`, `cycle_number > 1` | `subscription.renewed` |
| `recurring.cycle.failed` (after Xendit's retries) | `subscription.payment_failed` → safe `past_due` |
| `recurring.plan.inactivated` | `subscription.cancelled` |

Deliberately acknowledged and ignored: `recurring.plan.activated`,
`recurring.cycle.created`, `recurring.cycle.retrying`,
`recurring.cycle.force_attempt_failed`, and non-subscription Xendit events such
as `payment.succeeded`. In particular, a retry does not remove access;
entitlement changes only after final success or final failure.

Provider event IDs are deterministic because Xendit subscription callbacks do
not carry a top-level event ID: `<event>:<cycle id>` for cycle events and
`<event>:<plan id>` for plan inactivation. Duplicate deliveries are rejected by
the `(provider, provider_event_id)` ledger key in migration `0033`.

For a successful cycle, `periodStart` is the cycle's `scheduled_timestamp` and
`periodEnd` is one UTC calendar month later, clamped to month end. This matches
the monthly-only initial launch. An annual plan would need interval-aware
period calculation before use.

## Tenant reference

Subscription callbacks identify the Nalara company through the Payment Session
`reference_id` that Nalara will set when checkout creation is implemented. Use
`createBillingCheckoutReference(companyId, planCode)` from
`apps/erp/src/lib/billing/checkout-reference.ts`:

`nalara-sub-<companyId>-<starter|growth>-<uuid>`

The parser accepts only positive company IDs and the two public plans. Legacy
is never purchasable. The company ID is not accepted from user-supplied Xendit
metadata; callback authenticity plus the server-issued reference establishes
the tenant.

## Trial-ending reminders — provider-neutral (migration 0034)

- Migration `0034_billing_trial_reminders` adds the nullable
  `company_subscriptions.trial_reminder_sent_at` marker.
- The Inngest job `billing-trial-ending-reminder`
  (`apps/erp/src/inngest/billing-reminders.ts`, registered on `/api/inngest`)
  runs daily at 01:00 UTC / 08:00 WIB.
- For a `growth` + `trialing` subscription whose trial ends within the next
  three days, the runner sends one reminder to every Client Admin through
  `sendTrialEndingSoonEmail` (Resend). It states the trial end in WIB, which
  modules stop (Payroll, Budgets, Projects), that core accounting remains, and
  links to `/dashboard/billing`. It does not claim paid activation is live.
- The marker is claimed before sending, preventing duplicate sends from a
  repeated or concurrent run. If every email for a company fails, the claim is
  released for the next daily run. A missing `RESEND_API_KEY` makes the runner
  a no-op without claiming any row.
- Requirements: migration `0034` applied; Inngest production configured
  (`INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`); `RESEND_API_KEY`, `EMAIL_FROM`
  and `NEXT_PUBLIC_APP_URL` present. No live Inngest/Resend scheduling test has
  been performed yet. A local Postgres integration test with a mocked sender
  verified recipient selection, one-time claiming, skipping non-admins and
  no-admin trials.
- Email language defaults to Indonesian because the app does not currently
  store a recipient locale. The template helper supports English for a future
  locale-aware sender.

## Checkout-session core — provider-neutral (migration 0035)

- Migration `0035_billing_checkout_sessions` adds a tenant-scoped checkout
  attempt table with reference uniqueness, provider-session uniqueness, amount
  and status checks, RLS/privilege lockdown and an audit trigger. Legacy is
  rejected by the plan-code check; only `starter` and `growth` are purchasable
  public plans.
- `apps/erp/src/lib/billing/checkout-provider.ts` defines the neutral
  `BillingCheckoutProvider` contract (`createHostedCheckout`) plus the pure
  price mapping. `apps/erp/src/lib/billing/checkout.ts` implements
  `startBillingCheckout`: validate the public plan, company and initiating user,
  insert a pending row with a server-issued reference, call the injected
  adapter, then store the provider session ID, hosted URL and expiry as `open`.
  Provider failures mark the attempt `failed`. This service never grants
  entitlement; only verified webhook ingestion does.
- The checkout reference helper is now provider-neutral at
  `apps/erp/src/lib/billing/checkout-reference.ts`; the Xendit webhook parser
  uses the same `nalara-sub-<companyId>-<plan>-<uuid>` format.
- **Dev-only B4 flow:** when `BILLING_PROVIDER=mock` outside production,
  `getConfiguredBillingCheckoutProvider()` returns the mock adapter; it is
  always null when `NODE_ENV=production`, even if the env var is set. An
  eligible Client Admin (non-legacy, non-active plan) sees Starter/Growth plan
  cards on Billing & plan. `startBillingCheckoutAction` creates a checkout
  session and redirects to `/dashboard/billing?mockCheckout=<id>`. The inline
  test-checkout card can complete or cancel. `completeMockCheckout` synthesizes
  a canonical `checkout.paid` event through the production ingestion service
  with provider `mock`, then marks the session completed; cancel marks the
  session cancelled without changing subscription state. No real money moves
  and no real provider webhook is involved.
- The real Xendit Payment Session adapter and production upgrade path are still
  pending. The generic checkout contract, table and mock UI are ready to be
  wired to an adapter when credentials resume.
- Local integration with a fake adapter on a migrated Postgres clone verified
  creation/open persistence, price mapping (Starter Rp99,000 and Growth
  Rp249,000 in cents), plan/initiator validation and failure handling. RLS,
  zero client grants, the audit trigger and the unique indexes were checked.
- Unit coverage for the mock adapter/guard is in
  `src/lib/billing/providers/mock-checkout-provider.test.ts`.
- A local Postgres integration exercise verified the dev mock flow: start a
  Growth checkout, complete it to an active Growth subscription with one
  completed checkout row and one canonical event, repeat completion without a
  duplicate event, and cancel an open Starter checkout while the subscription
  stays on its Growth trial and later completion is refused.

## Deployment and remaining work

- **Do not deploy the B3 route/job before migrations `0033` through `0035` are
  applied and verified** (`tools/db/verify-billing-webhook-core.mjs`).
  Production is still at `0032`.
- Xendit credentials and webhook endpoint registration are still required.
  The callback token challenge has only been unit-tested against documented
  payload shapes, not a live Xendit sandbox delivery.
- Hosted checkout (Payment Session `session_type: SUBSCRIPTION`), the API
  client/secret key, checkout-to-success UX, receipts and cancellation
  operations remain to be built. The B1 prices are now recorded in
  `apps/erp/src/lib/billing/plans.ts` (Starter Rp99,000 and Growth Rp249,000
  per company per month, excluding PPN); checkout amount wiring is still to do.
- Xendit warns that callback ordering is not guaranteed. The current mapping
  applies state events in arrival order and is idempotent for duplicates, but
  does not yet sort or reconcile out-of-order delivery. Add ordering or a
  provider reconciliation job before relying on this for live paid accounts.
- Unit coverage: `apps/erp/src/lib/billing/providers/xendit-webhook.test.ts` and
  `apps/erp/src/lib/billing/trial-reminder-schedule.test.ts`; checkout price
  mapping is covered by `apps/erp/src/lib/billing/checkout-provider.test.ts`.
