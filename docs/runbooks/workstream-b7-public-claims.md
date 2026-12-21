# Workstream B7 — public claims reconciliation

Status: **deployed 21 December 2026 with rollout commit `4ea05ff`.**

## Decision

Public pages show only capabilities that are shipped for this launch. Each removed
claim may return only after the underlying capability actually ships and the copy is
reviewed again. This follows the plan's recommended B7 position.

## What was removed or changed

Apex marketing landing (`/`, `apps/erp/src/app/page.tsx`,
`src/components/marketing-copy.ts`, `src/components/marketing-home.tsx`):

- Removed the WhatsApp reminders feature, copy and icon.
- Removed the five-trades wheel and all five-industry-module claims, lists, stats,
  section labels, footer links and SEO keywords.
- Replaced the industry list with the shipped product modules: sales and invoicing,
  purchasing and bills, inventory, accounting and reports, and Growth modules
  (payroll, budgets and projects).
- Removed the bank/QRIS direct-reconciliation feature card and the bank/QRIS claims
  in hero, product bullets, platform copy, About copy and metadata.
- Removed POS "delivery sync" from the POS bullet; menu, loyalty, table/floor
  management and kitchen display remain.
- Removed e-Faktur/Coretax transmission claims and the low-stock reorder-alert claim.
  Shipped tax calculations and HPP tracking remain.
- Replaced the five-industry stat with "14 day Growth trial".

ERP-host landing (`/erp`, `src/components/erp-landing-copy.ts` and
`src/components/erp-landing.tsx`):

- Removed the mock-only marketplace/delivery `Sync` module.
- Removed QRIS from the tax module, removed the Coretax reporting phrase from sales
  and removed the Coretax keyword from the page metadata.
- Kept the shipped chart-of-accounts templates (General, Services, Trading,
  Manufacturing, Cooperative); they are configuration templates, not industry
  product modules.

The public `/pricing` page already presents only shipped modules and separately marks
marketplace/delivery connections and the AI assistant as in development. The
in-app Billing & plan screen now labels those modules **In development** and hides the
connector fair-use readout until integrations ship.

## Shipped capability basis

- Real product capabilities retained in the landings include the double-entry ledger,
  sales/invoicing, purchases/bills, inventory, accounting/reports, Indonesian tax
  calculations, and the Growth modules payroll, budgets and projects.
- Code checks on 20 December 2026 showed:
  - payment providers and bank feeds are mock-only, so no live QRIS/bank-feed
    connectivity or direct BCA/Mandiri/BNI/BRI matching is claimed;
  - marketplace and delivery connectors are mock-only, so settlement sync is not
    claimed;
  - `efaktur.ts` generates a locally mocked payload and never transmits to DJP; no
    Coretax/e-Faktur integration claim remains;
  - there is no WhatsApp integration in the product code; and
  - only one vertical (HoReCa) is shipped, so nothing claims a five-vertical suite.
- No low-stock alert implementation was found, so that clause was removed rather
  than advertised.

## Guard and verification

- `apps/erp/src/components/public-claims.test.ts` fails if either landing copy
  reintroduces WhatsApp, five industry modules, mock-only feeds/sync, QRIS,
  e-Faktur/Coretax or low-stock claims. Update the guard consciously when a feature
  actually ships.
- The full Vitest suite, ERP TypeScript and ESLint must pass, and `next build` must
  succeed for `/`, `/erp` and `/pricing`.
- Public landing HTML should be checked for the pricing links and the removal of the
  banned claims after the build.

## Remaining work after the 21 December rollout

The 21 December rollout deployed both landings and `/pricing`; production is at
migration `0036` with the manual request/review flow instead of Xendit checkout.
Automated hosted checkout, receipts and B6 legal/support/tax-invoice readiness
remain outstanding. B7 is no longer a blocker; future shipped capabilities must
be added to the landings only after they are real. Deployment status is recorded
in `workstream-b-rollout.md`.
