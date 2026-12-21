# Billing support runbook (internal)

**Status: 21 December 2026 — internal draft for the live manual billing flow.**
This is not a customer-facing policy and does not replace approved Terms,
privacy, refund/cancellation or tax documents. Do not publish it as a support
policy or promise outcomes that are still marked **founder/accountant decision**
below.

See [`workstream-b3-manual-billing.md`](workstream-b3-manual-billing.md) for the
technical flow and [`workstream-b-rollout.md`](workstream-b-rollout.md) for
subscription overrides, migration history and the production rollout record.

## Current commercial path

- Every new company gets a 14-day Growth trial automatically. No card or plan
  picker is required at signup.
- Paid plan activation is **manual**: a Client Admin submits a Starter or Growth
  request on **Billing & plan**; an explicitly flagged billing reviewer verifies
  payment outside the app and approves/rejects it. No payment gateway is
  connected in this release.
- Approval activates the requested plan for **one UTC calendar month** from the
  approval time. There is no automatic renewal, dunning, receipt generation or
  self-serve cancellation/downgrade flow.
- All three production companies existing at rollout were `legacy` (unlimited
  founding access). They do not see plan cards and must not be switched to a
  paid plan as part of a support request without the founder's explicit
  decision.
- Public prices: Starter **Rp99,000** and Growth **Rp249,000** per company per
  month, excluding PPN. Do not quote annual prices, discounts or credits that
  are not in the live plan catalogue.

## Who can do what

| Action | Who | Where |
|---|---|---|
| Submit a plan request, withdraw own company's pending request | `Client Admin` of that company | Billing & plan |
| See the review queue and approve/reject pending requests | User with `users.billing_reviewer = true` **or** `Nalara Platform Admin` | Billing & plan (reviewer card) |
| Grant/revoke a feature override or other platform-admin support control | `Nalara Platform Admin` | Platform-admin controls; follow the B2 override runbook |
| Correct a wrong subscription/plan after approval | Escalate to founder; no customer-screen shortcut exists | Do not use unlogged SQL |

The only production billing reviewer at rollout is the founder-selected Client
Admin account. Reviewer access is deliberately independent of the normal role,
so the reviewer can still use their own company workspace. Do not share a
reviewer login or change `billing_reviewer` without the founder's explicit
approval; record who authorised the change.

## Handling common requests

### "I want to activate Starter or Growth"

1. Check the customer is a **Client Admin**; other roles are read-only for plan
   requests.
2. On Billing & plan they should see only eligible plan cards:
   - trialing, past-due or cancelled non-legacy companies: Starter and Growth;
   - active Starter: Growth only (upgrade);
   - active Growth: no plan cards;
   - legacy: no plan cards.
3. Ask them to submit the request there. They may include a bank transfer ID or
   note; do not ask for card numbers, CVV, passwords or full bank credentials.
4. Confirm the status is **Manual review pending**. Do not say the plan is
   active yet.

### "My request is still pending"

1. Ask the reviewer to open Billing & plan. Pending requests appear in the
   **Manual billing review** card for all companies.
2. The reviewer verifies the payment externally before approving. Support
   agents who are not reviewers cannot approve on the reviewer's behalf.
3. If the request is absent, check whether it was approved, rejected or
   withdrawn; a company can have only one pending request.
4. There is currently no automatic notification email or dedicated billing
   dashboard. The reviewer must check the page; do not promise an SMS/email.

### "I picked the wrong plan/reference or want to change the request"

- While it is still pending, the requesting Client Admin can click **Withdraw
  request**, then submit a new request.
- After a decision, there is no customer-screen undo. If the subscription is
  wrong, treat it as an incident and escalate to the founder; follow the
  rollback instructions in `workstream-b-rollout.md`. Do not edit the request
  row or subscription directly without a reviewed, logged procedure.

### "My request was rejected"

- Rejection does not change access or start a plan. The company keeps its
  current trial/plan state.
- A rejected request is no longer pending, so the customer can submit a new
  request if appropriate. Review any decision note with the reviewer; do not
  guess why it was rejected.
- If a payment was taken externally, escalate to the founder before promising a
  refund or credit. Refund/cancellation policy is not approved yet.

### "I want to cancel or downgrade"

- There is no self-serve cancellation or downgrade in this release. An approved
  manual plan remains active for its one-month period; do not say it auto-renews
  and do not promise a refund.
- Escalate to the founder for a decision. Use the platform-admin override
  controls only if the founder approves a documented exception, with the
  reason and scope recorded in the override reason.

### "I paid but my plan is not active"

1. Confirm the request ID, company, plan, amount and current status on Billing &
   plan. Never accept card details in chat or email.
2. A reviewer must verify the payment and approve. Approval is the step that
   activates the plan; submission alone does not.
3. If the request is pending and payment is verified, the reviewer can approve
   it. If it was rejected/withdrawn or the plan is wrong, escalate; do not
   promise a second charge/refund before the founder decides.
4. If approval succeeded but the customer still reports no access, verify the
   subscription plan/status and effective dates, then escalate as an incident.

### "Can I get a receipt / tax invoice?"

- Automatic receipts and PPN tax-invoice/receipt treatment are **not yet
  approved or available**. Do not promise a document format, PPN rate or
  e-Faktur output.
- Record the request and escalate to the founder/accountant. Receipt wording
  and numbering remain B6 inputs.

### "Can you extend my trial or give me access?"

- Follow the B2 manual override runbook in `workstream-b-rollout.md`: choose the
  smallest time-bounded grant, check the company/plan, and record the reason.
  Feature overrides do not lift the Growth fair-use caps (50 active employees,
  25 projects, 3 active connectors; legacy remains unlimited).
- Manual plan approval is not a substitute for a trial extension. If access is
  removed at trial end, a manual request/reviewer approval can restore a paid
  plan.

## Read-only checks for support

Use the production database only through the approved read-only process. Do not
copy production data into tickets, chat or the repository. A payment reference
may be personal financial data; redact it when escalating.

```sql
select id, company_id, plan_code, amount_cents, status,
       payment_reference, created_at, decided_at, decision_note
from public.billing_manual_requests
where company_id = $1
order by id desc
limit 20;
```

`pending` means no plan change. `approved` means the subscription update and
decision were committed together. `rejected` and `withdrawn` never change the
subscription. The decision note is stored on the request and is also in the app
audit row; it is not shown in a customer notification.

## Escalation and incident rules

- **Wrong plan approved / subscription wrong:** escalate to the founder. Check
  the request's decision note, the subscription row and the audit trail. Do not
  delete requests or audit rows. Use the documented override or backup/restore
  path, not ad-hoc SQL.
- **Duplicate charge or refund request:** do not adjudicate; escalate to the
  founder with the request ID, amount, date and external payment reference.
  Refund policy and authority are not yet approved.
- **Suspected account takeover or data exposure:** stop sharing details across
  companies, preserve audit evidence, escalate immediately and follow the
  security/incident process. Do not ask for a password in chat.
- **Missed trial reminder or reviewer notification:** these are known channel
  gaps, not payment confirmation. Never represent a reminder as an invoice.
- Take a fresh database backup before any migration or corrective database
  operation; the backup/restore procedure is in
  [`database-backup-restore.md`](database-backup-restore.md).

The production rollout record (backup, migration ledger and live smoke checks)
is in `workstream-b-rollout.md`. The 21 December rollout applied migrations
`0033`–`0036` and granted the reviewer flag to one founder-selected user.

## Still missing for a customer-facing support policy

These require founder/accountant/legal input and should not be invented by
support:

- approved Terms of Service, privacy policy, refund/cancellation policy and AI
  data notice, with the legal entity details;
- the public billing-support address and support hours/SLA;
- accountant confirmation of SaaS PPN and receipt/tax-invoice treatment;
- refund authority and handling process, plus cancellation/downgrade policy;
- notification emails for request submission and decisions (not implemented);
- an escalation contact and backup reviewer for when the solo reviewer is
  unavailable.
