# Workstream B5 pricing page

Status: **live since 21 December 2026** (rollout commit `4ea05ff`).

## Page and links

- Route: `/pricing` in the ERP app, implemented by
  `apps/erp/src/app/pricing/page.tsx`, `src/components/pricing-page.tsx` and
  `src/components/pricing-copy.ts`.
- Linked from:
  - the ERP-host landing (`/erp`, also the `erp.nalarafinansial.com` root rewrite)
    in its desktop nav, mobile nav and footer;
  - the apex marketing landing (`/`) in its desktop nav, mobile nav and footer;
  - the sign-in and sign-up screens through the shared `AuthShell` pricing link.
- The page is a client component under the existing `LanguageProvider` and
  `ThemeToggle` so Indonesian and English switch without a reload. It uses the
  ERP System-layer tokens and typography, not the Signal-layer landing styles.
- It is statically prerendered and does not query the database or require a session.

## Founder decisions reflected

- Starter: **Rp99,000** per company per month.
- Growth: **Rp249,000** per company per month.
- Prices exclude PPN. Monthly billing is first; annual billing is not available.
- Every new company gets the existing **14-day Growth trial, no card**.
- Growth fair-use guardrails: 50 active employees, 25 projects and (once available)
  3 active marketplace/delivery connectors. Budgets are uncapped.

The single source of truth for the prices is `apps/erp/src/lib/billing/plans.ts`
(`monthlyPriceCents`, stored in Rupiah cents). Both the `/pricing` page and the
Billing & plan screen read it. A later price change needs one code change and must
be reflected in the public page/FAQ review.

## Truthful capabilities / roadmap

The page deliberately separates:

- **Available now:** core ledger, invoices, bills, tax and financial reports, plus
  Growth payroll, budgets and projects; the 14-day trial.
- **In development:** marketplace and delivery settlement connections, the AI
  assistant, and automated self-serve checkout/renewals. These are not presented
  as available purchases.
- **Separate product:** Nalara POS has its own packaging and is not included in ERP
  pricing.

The connector implementation is still the mock connector, and no AI endpoint exists.
This is why those two modules are labelled in development on the public page even
though their entitlement keys and B2 gates exist. The in-app Billing & plan card uses
the same status and hides the connector fair-use readout until integrations ship.

The page now states that paid activation is reviewed manually: a Client Admin can
request Starter or Growth in Billing & plan, and a Nalara reviewer verifies payment
before activating the plan. It must not imply that automated self-serve checkout,
recurring billing or instant activation is available.

## Still gating full paid launch

- **B7 is resolved.** On 20 December 2026 the founder chose to show only shipped
  capabilities for this launch. Both public landings were updated to remove WhatsApp,
  five industry modules, mock-only feeds/sync, e-Faktur/Coretax transmission and
  low-stock claims; see [`workstream-b7-public-claims.md`](workstream-b7-public-claims.md).
- B3 automated hosted checkout, recurring renewals and receipts; B6 terms/privacy/
  refund/support address and SaaS PPN/receipt confirmation remain outstanding.
  Manual plan request/review is implemented as the current paid path.
- Production smoke check on 21 December 2026: `/pricing` returned 200 with the
  manual-activation copy and both prices, both landings linked to it, and the old
  "paid self-serve activation is not live yet" copy is gone.

## Local verification

- `apps/erp/src/lib/billing/prices.test.ts` covers the price values and both display
  locales.
- Existing plan/entitlement tests and the full test suite still pass.
- `next build` prerenders `/pricing` and the links appear in the built pricing,
  login/sign-up and ERP-landing HTML.
