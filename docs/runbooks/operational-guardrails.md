# Operational guardrails (Workstream A5)

**Implementation:** [`apps/erp/src/lib/operational-guardrails.ts`](../../apps/erp/src/lib/operational-guardrails.ts)  
**Tests:** [`apps/erp/src/lib/operational-guardrails.test.ts`](../../apps/erp/src/lib/operational-guardrails.test.ts)

## What it provides

- `reportOperationalFailure({ area, event, error, companyId, metadata })` logs a
  structured JSON failure line and, when `OPS_ALERT_WEBHOOK_URL` is configured,
  POSTs a redacted JSON payload to that operator webhook.
- `withRetry(operation, { attempts, baseDelayMs })` retries an explicitly
  idempotent operation with exponential backoff.
- `sanitizeOperationalText(...)` and
  `buildOperationalFailurePayload(...)` support redaction and testing.

Alert payloads are redacted. Keys such as `password`, `token`, `secret`,
`apiKey`, `authorization`, `credential` and `session` are removed/replaced, and
common `secret=...`, `Bearer ...` and Postgres connection-URL forms are masked in
free text. Metadata depth and array length are bounded. Do not pass raw request
bodies or credentials as metadata; the redactor is a safety net, not a licence to
log sensitive inputs.

If alert delivery fails, the failure is logged generically without the webhook
URL or raw provider error. The caller's original failure path is never masked by
an alert-delivery exception.

## Configuration

```text
OPS_ALERT_WEBHOOK_URL=https://operator-alert-endpoint.example/...
```

- Optional. With no URL set, failures are still logged and no network request is
  made.
- Treat the URL as a secret; configure it as a Worker secret (or local `.env.local`),
  never in a `NEXT_PUBLIC_*` variable.
- The webhook receives `nalara.ops.failure` JSON payloads with `area`, `event`,
  `companyId`, a sanitized error name/message/code and redacted metadata.

## Wired today

- **Company backup** (`GET /api/backup`): setup/query failures and streaming
  failures raise backup-area failures. The failed file marker no longer embeds the
  raw exception message.
- **Marketplace settlement pulls:** provider fetches are retried up to three times
  with backoff; terminal fetch failures and import-transaction failures raise
  sync-area failures.
- **Delivery settlement pulls:** same retry and alert treatment.

The mock marketplace/delivery connectors currently make success/failure paths easy
to exercise locally. When live connectors replace them, these paths are already
the integration point.

## Required when Billing and AI endpoints land

- Billing webhooks: log/alert signature-verification, provider, and persistence
  failures; use idempotency by provider event id; only retry operations that are
  safe to repeat.
- AI tool failures: report failures with the tool/event name, but never the raw
  prompt, customer record, or model credential. Do not include provider request
  headers in metadata.
- Add these callers before exposing the features; a mock-only endpoint does not
  discharge A5.

## Verification

```powershell
node node_modules/vitest/vitest.mjs run apps/erp/src/lib/operational-guardrails.test.ts
```

The suite includes a real end-to-end alert test: it starts a local HTTP receiver,
configures `OPS_ALERT_WEBHOOK_URL`, raises a failure containing credential-shaped
data, and verifies that the receiver gets a redacted `nalara.ops.failure`
payload. It also covers retry success/exhaustion and unreachable-webhook
behaviour (never throws into the caller).

## Limits

- No alert is delivered unless `OPS_ALERT_WEBHOOK_URL` is configured in the target
  environment.
- The webhook transport is retried twice with a 2 s request timeout; this is not
  an at-least-once guaranteed notification system for a full outage.
- Billing webhook and AI tool failures remain to be wired as those features are
  implemented.
