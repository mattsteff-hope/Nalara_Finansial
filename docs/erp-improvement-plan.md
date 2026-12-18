# Nalara ERP — 90-Day Improvement Plan

**Prepared:** 18 December 2026  
**Owner:** Founder / Product lead  
**Horizon:** Day 0–90 (target 18 March 2027 if started immediately)  
**Execution mode:** Founder + AI agents  
**Primary objective:** Win Indonesian single-entity SMEs head-to-head against Jurnal  
**Baseline:** `main` at `78e95a8`  
**Status:** Draft v1 for founder sign-off

**Inputs:** “12.18 Comparison Nalara with Mekari and Oracle” (18 Dec 2026), “Nalara — Multi-Industry, Multi-Entity Architecture” (8 Dec 2026), and direct inspection of the repository at `78e95a8`.

---

## 0. Executive summary

Nalara's defensible core is already strong: an Indonesian-native compliance ledger that reaches e-Faktur, Coretax, PPh 21/23, PPh Final UMKM, stamp duty, QRIS and PKP status in the same ledger; one shared system with POS; five sign-up chart-of-accounts templates including Koperasi; and a governed emergency-budget workflow. Jurnal is the correct near-term benchmark. NetSuite is a long-term reference, not a target.

The commercial problem is different from the accounting problem:

- Nalara is still hard to buy: no public pricing or paid self-serve checkout, and the free signup has no packaged trial-to-paid path.
- Its most visible ecosystem gaps are real: Shopee, TikTok Shop, Tokopedia, GoFood and GrabFood are represented by mock connectors only.
- Its ledger is deep but does not yet reason over itself: there is no grounded AI layer.

This plan makes those three things first-class for 90 days, while doing the trust work needed to sell a finance system responsibly.

**The plan in one sentence:** make Nalara sellable, connect it to where SMEs actually sell, and make the ledger answer questions with evidence — without weakening double-entry integrity.

**Correcting one input:** the comparison says multi-currency is absent. Basic multi-currency is already implemented (Phase 15): manual exchange rates plus foreign-currency invoices, bills, quotes and purchase orders; invoice and bill postings carry IDR equivalents. The real gap is FX depth (gain/loss, revaluation, multi-book), which is deliberately not part of this 90-day plan. Do not budget a multi-currency rebuild.

**Superseding one earlier sequence:** the 8 Dec architecture brief puts infrastructure hardening first, then Service Industry, then Company Group, with Trading/Manufacturing later. This plan keeps the infrastructure hardening, but puts the user-selected commercial, channel and AI wedge ahead of Service Industry and Company Group for the next 90 days. The earlier brief remains the reference for what comes after this plan.

---

## 1. Validation notes

| Item | What the repo shows | Planning consequence |
|---|---|---|
| Multi-currency | `exchange_rates` table plus `currency` / `exchange_rate_micros` / `foreign_*` fields on invoices, bills, quotes and POs; invoices and bills post with IDR equivalents; rates are admin-entered. No FX gain/loss, revaluation or multi-book. | Correct the comparison row. Do not rebuild multi-currency in this 90 days. Surface FX depth as later work. |
| Manufacturing | No ERP BOM/work-order/WIP flow. POS has recipe/BOM for HoReCa menu costing (Phase 32); that is not a manufacturing suite. | Manufacturing remains a real later-stage vertical decision. Do not scramble it into the 90-day plan. |
| Audit and balance integrity | Application-layer audit log and application-side journal validation; no database-level balance trigger or database-level audit trigger found. The 8 Dec brief already called for this infrastructure pass. | Make database-level balance and audit hardening a mandatory launch gate, not an optional feature. |
| Provider integrations | Provider-agnostic seams exist at `apps/erp/src/lib/marketplace-connector.ts` and `apps/erp/src/lib/delivery-connector.ts`; both support only the `mock` provider today. Marketplace/delivery platform identifiers already exist in schema. | Reuse the seams, but add credential storage, OAuth, scheduling, idempotency and live provider adapters. Partner access is the critical path. |
| Public claims | The live marketing copy still mentions WhatsApp reminders and five industry modules. There is no WhatsApp integration in the product code, and the 8 Dec brief identifies HoReCa as the one shipped vertical. | Resolve before a public paid launch. This is a credibility and conversion risk, not a feature to quietly ignore. |
| Existing payment options | The payment-provider settings already list `mock`, `xendit` and `midtrans`, but the live QRIS path remains mock-only. | Billing is a new integration, not a flip of an existing switch. Decide provider by Day 5. |

The last three items are the plan's main non-obvious risks. They are called out again in the workstreams and risk register.

---

## 2. Objective, outcomes and definition of success

### 2.1 Objective

Win the next 5–10 Indonesian SME accounts against Jurnal by proving three things:

1. **Sellable** — a new customer can understand the price, start a trial, pay and use Nalara without the founder.
2. **Connected** — real marketplace or delivery settlement data can enter Nalara and reach the ledger without duplicate postings.
3. **Intelligent** — Nalara can answer questions about its own ledger with links back to the source, not generic AI prose.

### 2.2 Outcome scorecard

Targets below are proposals to reset after a Week 1 baseline. They are intentionally outcome-based, not activity-based.

| Area | Day-90 outcome | Measure / evidence |
|---|---|---|
| Commercial | Public pricing page, 14-day trial, self-serve hosted checkout, entitlement gates, receipts and renewal reminders | First external paid account by Day 42; 5 paying accounts and 20 activated trials by Day 90 (reset after baseline). A trial is activated when a company issues an invoice, records a payment or journal, and views a financial report within 7 days. |
| Channels | Shopee settlement sync live for pilot stores; one additional marketplace path if access allows; at least one delivery settlement path live via API or CSV fallback | Real merchant data, not mock; 0 duplicate settlements; 100% of posted settlements traceable to a provider record; sync success ≥99% in the pilot. |
| Grounded AI | Read-only “Ask Nalara” beta with citations; 3 high-precision anomaly alert types; monthly close narrative beta for design partners | 50-question evaluation set; ≥90% numeric accuracy; 100% citation coverage for numeric answers; no write actions; 5 design partners given access. |
| Trust foundation | Database-level double-entry balance invariant and audit capture; RLS/tenant-isolation tests; restore drill | Foundation gate passed by Day 28; critical financial write paths covered; no critical accounting-integrity incident. |
| Learning | 5 design partners in active feedback; weekly scorecard; win/loss notes versus Jurnal | Founder-led weekly calls; documented decision log; Day 90 go/no-go for the next horizon. |

### 2.3 Non-goals for the 90 days

No Service Industry module, Company Group/multi-entity consolidation, ERP manufacturing (BOM/work orders/WIP), native mobile app, inventory depth (batch/expiry/serial), FX gain/loss/revaluation/multi-book, CRM, e-commerce storefront, wider HCM, field service/PSA, public developer platform, or NetSuite feature parity.

The public ERP pricing page stays ERP-only, consistent with the recent ERP-only positioning. POS packaging and its public storefront are out of scope for this plan.

This plan does not attempt to make Nalara feature-complete against Jurnal. It is a 90-day wedge to make the existing depth sellable and demonstrably connected.

WhatsApp reminders and the four industry verticals beyond HoReCa are not part of these 90 days. The public claims around them must still be resolved under B7.

---

## 3. Workstreams

Every task below has a named outcome and acceptance condition. Sizes are relative build effort for AI agents, excluding founder review time and external waiting.

### A. Foundation and trust — mandatory gate

**Why:** billing, AI and live integrations all expand the amount of sensitive financial and personal data the product touches. A finance system at this stage needs stronger guarantees than application-only checks.

| ID | Deliverable | Done when | Size |
|---|---|---|---|
| A1 | Database-level double-entry invariant | A deliberately unbalanced journal cannot be committed even through direct SQL; all posting paths (invoice, bill, payment, payroll, tax, opening balance) pass; migration and rollback are documented. | M |
| A2 | Database-level audit capture for critical financial writes | Critical tables and actions (invoices, bills, journals, payments, payroll, tax filings, role changes, billing state, integration connections) emit append-only audit records with company, actor and event context; app-level audit and DB-level audit correlate; audit rows cannot be silently rewritten. | L |
| A3 | RLS and tenant isolation close-out | Finish and verify the in-flight RLS hardening; policy tests prove cross-tenant reads and writes are denied for every new billing, integration and AI table; service-role usage is reviewed. | M |
| A4 | Restore drill and backup runbook | A SQL backup can be restored into an empty database; core tables and counts verify; restore time and RPO are documented. | S |
| A5 | Operational guardrails | Billing webhooks, sync jobs and AI tool failures are logged, retried where safe, and alerted; secrets do not appear in logs; at least one alert is tested end to end. | S |

**Gate A (Day 28):** A1–A3 must be complete and signed off before any public paid launch. A4/A5 do not block a design-partner pilot, but they must be complete before public pricing is live.

**Effort:** roughly 8–10 agent-days. **Owner:** AI build lead, founder sign-off.

### B. Commercial launch — sellable

**Why:** a product with no public price and no self-serve purchase cannot compound. This is the highest leverage commercial gap in the comparison.

| ID | Deliverable | Done when | Size |
|---|---|---|---|
| B1 | Pricing and packaging decision | Founder signs off a one-page plan menu after 5 design-partner conversations; 14-day trial; no credit card required to start; monthly billing first, annual pricing optional. Use the Jurnal range cited in the comparison as an anchor after revalidating current pricing, not as a formula. | S (founder-led) |
| B2 | Entitlements and subscription state | Plans, trial end, subscription status (trialing/active/past-due/cancelled), feature gates and fair-use limits are enforced server-side; admin overrides are audited; all new tables are tenant-scoped. | M |
| B3 | Billing provider and hosted checkout | Primary provider integrates with a hosted checkout and subscription/recurring capability; webhooks are signature-verified and idempotent; payment success activates the plan; failed payment moves to a safe past-due state; receipts and trial reminders are sent. Prefer Xendit as primary and Midtrans as fallback, subject to Day-5 evaluation. | L |
| B4 | Signup-to-trial-to-paid flow | A non-founder can create a company, choose a plan, start a 14-day trial, see entitlements, upgrade, pay and receive access without manual intervention; a basic billing screen exists. | M |
| B5 | Public pricing page and launch assets | Bilingual pricing page on the ERP host, linked from the ERP landing, signup and sign-in; plan comparison, FAQ and a truthful capabilities/roadmap section; visual language stays in the ERP System layer. | M |
| B6 | Billing operations and legal readiness | Terms of Service, privacy policy, refund/cancellation policy, AI data notice, billing support address and manual override runbook are live; accountant confirms SaaS PPN/receipt treatment; billing support runbook is written. | M |
| B7 | Public-claims reconciliation | Decide and implement the public position on WhatsApp reminders and the five industry modules before paid launch. Recommended for this launch: show only capabilities that are shipped, then restore broader claims as the features ship. | S (founder decision) |

**Proposed starting shape (validate by Day 7, do not publish as final without sign-off):**

- Two self-serve plans plus future group tier: **Starter** (core ledger, invoicing, bills, tax, core reports) and **Growth** (adds payroll, budgets/projects, integrations and AI beta, within fair-use limits).
- 14-day trial, no card required to start.
- Monthly billing first. Add annual pricing after conversion data exists.
- Do not price per seat initially; use company, module and fair-use limits to stay SME-friendly.
- POS remains a separate commercial decision. The public ERP pricing page should not silently add POS content.

**Recommended provider path:** Xendit Subscriptions (hosted checkout and recurring capabilities) as primary, with Midtrans Subscriptions as the fallback. Both document recurring subscription APIs; confirm KYC timing, fees, supported recurring payment methods and data terms before committing. See [Xendit fixed-amount subscriptions](https://docs.xendit.co/docs/fixed-amount-subscriptions), [Xendit usage-based subscriptions](https://docs.xendit.co/docs/usage-based-subscriptions) and [Midtrans subscriptions](https://docs.midtrans.com/reference/create-subscription). For cards where auto-debit is not available, fall back to a self-serve payment link plus reminder; do not block checkout on perfect auto-renewal.

**Gate B (Day 42):** public self-serve pricing and trial live, with at least one real external payment and a working entitlement state. Foundation Gate A must already be passed. Founder-sold design partners may be invoiced manually before Gate B; do not delay revenue waiting for perfect automation.

**Effort:** roughly 10–13 agent-days plus founder pricing/sales time.

### C. Channel integrations — connected

**Why:** Jurnal's visible marketplace/retail story is stronger today. Nalara's existing mock connectors and company/chart structure give it a credible starting seam, but the product needs real platform data.

**Scope:** settlement-level sync only. Order-level ingestion into POS, two-way inventory sync and all five platforms live as APIs are not in the 90-day scope.

| ID | Deliverable | Done when | Size |
|---|---|---|---|
| C1 | Integration connection shell | Per-company connections with encrypted credential storage, connect/disconnect UI, sync schedule, last-sync and error status, audit trail and no token leakage in logs. | L |
| C2 | Shopee live settlement connector | Partner application submitted in Week 1; real store OAuth; payout/income data normalized into the existing settlement review/post flow; nightly and manual sync; 30 days of real settlements loaded with zero duplicates. | L |
| C3 | Second marketplace path | TikTok Shop or Tokopedia implemented through its partner API if access is granted; verify whether one Partner Center integration covers both platforms before committing. If access is not ready, keep the connection shell and application status visible in the integration health view. | L (access-gated) |
| C4 | Delivery settlement path | One of GoFood or GrabFood via official partner API if access is granted; otherwise validate exportable settlement-report fields in Week 1 and ship a secure CSV import for the relevant platforms so real delivery data can still be posted. | M |
| C5 | Reconciliation and operations | Idempotent provider settlement identity, retries/backoff, reconciliation to payout and bank deposit, failure reason visibility, support runbook and alerting. | M |

**External reality check:** Shopee's Open Platform documents payment/income and payout endpoints ([Shopee Open Platform payment/income detail](https://open.shopee.cn/documents/v2/v2.payment.get_income_detail?module=97&type=1#2)). TikTok Shop and Tokopedia integrations use a Partner Center app and seller OAuth flow ([Tokopedia/TikTok Shop partner documentation](https://partner.tokopedia.com/docv2/page/generate-test-access-token); [Odoo TikTok Shop connector setup](https://www.odoo.com/documentation/19.0/id/applications/sales/sales/tiktok_connector/setup.html)). GoFood/GrabFood merchant API access is partner-gated; public integration vendors currently describe automatic connections as unavailable until official API access is granted, and order aggregators may not include platform settlement fees ([Aksylo delivery integration guide](https://aksylo.com/panduan/transaksi/integrasi-pesan-antar); [klikit Partner API FAQ](https://klikit.io/en/learn/klikit-partner-api-faq)). Confirm current terms directly with each platform manager. These are external constraints, not engineering blockers we can code around.

**Recommended first lane:** Shopee as the first live marketplace; GoFood or GrabFood as the first delivery path. Second marketplace and delivery API are stretch/gated. The product should show honest connection status: demo/mock, awaiting access, connected, syncing, error.

**Access decision (Day 21):** if delivery API access is not granted, switch to the CSV fallback rather than let the whole bet stall. If Shopee access is blocked, escalate immediately; it is the critical path for the channel bet.

**Gate C (Day 63):** at least one live marketplace settlement path in pilot with real data and no duplicates. **Gate D (Day 77):** live delivery path via API or CSV fallback; second marketplace at least visibly in the connection workflow if access allows.

**Effort:** roughly 14–18 agent-days, plus external approval wait.

### D. Grounded AI — intelligent

**Why:** the single ledger is Nalara's structural advantage. AI can turn that data advantage into a visible product experience and a retention loop, but only if it is grounded, cited, permission-aware and read-only.

**Working product surfaces:** **Ask Nalara** (read-only questions), **Nalara Signals** (anomaly alerts) and a **Monthly Close Narrative**. Names are placeholders and should be checked for brand fit.

| ID | Deliverable | Done when | Size |
|---|---|---|---|
| D1 | Read-only semantic tool layer | 10–15 deterministic tools for cash/bank, AR and AP aging, P&L, balance sheet, trial balance, PPN/PPh summaries, inventory, budgets vs actual and invoice/customer lookup; all scoped by company, role and tenant; each result carries citations. The model selects tools and explains; code computes numbers. | L |
| D2 | Ask Nalara chat UI | ID-first and English; streaming response; cited links to source records; clear “not enough data” state; no write actions; AI query metadata and tool results logged; rate limits and monthly cost cap. | L |
| D3 | Evaluation harness | 50-question bilingual benchmark with answer keys computed directly from the database; automated scoring for numeric accuracy, citation coverage, refusal of out-of-scope questions and latency; CI-runnable. | M |
| D4 | High-precision anomaly alerts | Three types initially, chosen from: duplicate or near-duplicate vendor bill, bank-feed item unmatched for too long, unusual manual journal or round-number pattern, margin spike versus trailing average, PPh/PPN inconsistency. Each alert has an evidence panel and a link to the record. | M |
| D5 | Monthly close narrative beta | A monthly management narrative built only from deterministic report outputs, with citations and no speculative claims; generated for 3 design partners; a human can approve/edit the published version. | M |
| D6 | Model/data policy and guardrails | Provider selected by Day 7 with a data-processing agreement and retention terms; no training on customer data; tenant isolation tests; PII minimization and redaction; prompt-injection tests; spend cap. | S |

**Non-negotiable AI guardrails:**

- No write actions, approvals, payments, filing or deletion from the assistant.
- Numbers come from deterministic server-side queries; the model never invents or recalculates a total.
- Every numeric answer cites its source records or reports.
- No cross-company or cross-tenant retrieval; the AI respects the same role permissions as the UI.
- No customer data used for model training; provider agreement and retention terms confirmed before real data is used.
- If the evaluation gate fails, ship only to design partners; do not expose it as a paid feature.

**Gate D (Day 77):** delivery path live; AI evaluation reviewed. If the evaluation passes, Ask Nalara may enter public beta; if it fails, it remains design-partner-only with a remediation plan. Five design partners have seen Ask Nalara; at least 3 anomaly types and one monthly narrative run are completed. **Day 90:** decide whether to expand AI, refine, or roll back based on evidence.

**Effort:** roughly 12–16 agent-days.

### E. Launch and learning

| ID | Deliverable | Done when | Size |
|---|---|---|---|
| E1 | Design-partner program | 5 design partners across multi-channel retail/F&B and services recruited by Day 14; weekly feedback rhythm; data-use consent or sandbox-only arrangement. | Founder-led |
| E2 | Metrics and scorecard | Instrument trial start, activation events, paywall/upgrade, payment success/failure, AI usage, sync success, design-partner usage; weekly scorecard published. | S |
| E3 | Launch readiness | Support email, help content, incident/rollback runbook, billing exception runbook, terms/privacy/refund pages live; platform and billing provider support contacts documented. | S |
| E4 | Win/loss learning | Every design-partner or prospect conversation records “what you would use instead” and “what would make you switch”; track Jurnal as the named alternative. | Founder-led |
| E5 | Day-90 decision | Written review of commercial, channel, AI and trust results; next-horizon decision with evidence, not sunk-cost logic. | S |

---

## 4. 90-day timeline

Day numbers are calendar days. If Day 1 is 19 December 2026, Day 28 is 15 January 2027, Day 42 is 29 January 2027, Day 63 is 19 February 2027, Day 77 is 5 March 2027 and Day 90 is 18 March 2027.

| Week | Days | Primary delivery | Gate / evidence |
|---|---|---|---|
| 1 | 1–7 | Kickoff; baseline metrics; pricing hypothesis; billing and AI-provider evaluation; platform applications; design-partner recruitment; foundation design; AI benchmark set. | **Day 7:** founder confirms pricing direction, provider, AI data policy, platform order and claims decision. Applications submitted. |
| 2 | 8–14 | A1/A2 foundation build; B1/B2 pricing and entitlement model; C1 connection shell; D1 tool layer; billing-provider onboarding. | Foundation tests under review; design-partner interviews underway. |
| 3 | 15–21 | A3/A4 tenant tests and restore drill; B3 hosted checkout; C2 Shopee build; D1 tool layer; AI eval baseline. | Foundation test suite green. |
| 4 | 22–28 | A5 guardrails; B4 trial/signup; B3 billing webhooks; C2 sandbox; D2 chat UI. | **Gate A (Day 28):** foundation signed off. Public paid launch is still off until this passes. |
| 5 | 29–35 | B5 pricing page; B4 signup flow; B3 checkout in staging; C2 Shopee pilot; D2 Ask alpha; D4 first anomaly rules. | Design partner demos start. |
| 6 | 36–42 | Public self-serve pricing, trial, checkout, receipts and entitlement tests; C2 Shopee pilot; D3 eval runs. | **Gate B (Day 42):** self-serve commercial launch; first external payment. |
| 7 | 43–49 | C3 second marketplace start; C4 delivery access/fallback; B6 legal/support; D2 beta; D4 anomaly UI. | Shopee pilot reliability; delivery path selected. |
| 8 | 50–56 | C2 Shopee reliability; C4 delivery path; D3 eval iteration; D5 narrative prototype; E2 metrics dashboard. | Shopee pilot settlements posting without duplicates. |
| 9 | 57–63 | C3/C4 progress; D3 evaluation; D4 alerts; B7 claims reconciliation; E1 design-partner feedback. | **Gate C (Day 63):** one live marketplace path; AI beta/refusal checks stable. |
| 10 | 64–70 | D5 narrative beta; C5 reconciliation and sync health; B3 renewal/reminder path; support runbooks. | AI beta used by design partners; delivery fallback or API live. |
| 11 | 71–77 | Public AI beta if evaluation passes; C3/C4 completion; GTM/FAQ/case-study drafts; legal/page review. | **Gate D (Day 77):** delivery path live; AI beta approved for public use only if evaluation passes. |
| 12 | 78–84 | Internal hardening, monitoring and reliability; billing operational rehearsal; fix issues found with design partners. | No launch-critical external asks during Idul Fitri week. |
| 13 | 85–90 | Final metrics; incident review; Day 90 retro; next-horizon recommendation. | **Gate E (Day 90):** go/no-go for next horizon. |

**Calendar note:** the 90-day window overlaps the year-end holidays and Ramadan; Indonesia's 2027 Idul Fitri is 10–11 March, with collective leave on 9, 12 and 15 March. Those are calendar days, not fully productive working days. The plan deliberately puts the commercial launch in Week 6 and avoids partner-dependent launch gates in Idul Fitri week. If the founder wants a full 90 effective working days (rather than 90 calendar days), extend the end date past the holiday period rather than squeezing partner-dependent gates into it.

---

## 5. Resourcing and operating cadence

### Ownership

| Area | Build / delivery | Decision owner | Reviews / advice |
|---|---|---|---|
| Foundation A | AI build lead | Founder | Security-minded reviewer if available |
| Commercial B | AI build lead + founder | Founder | Accountant for SaaS tax/receipt treatment; legal counsel for terms/privacy; payment provider |
| Channels C | AI integration lead | Founder (platform relationships) | Platform partner managers |
| AI D | AI build lead | Founder | Accountant/design partners for evaluation; privacy/legal for provider terms |
| Launch E | Founder + AI agents | Founder | Design partners |

### Cadence

- **Monday:** 30-minute planning and decision review. Only decisions that block work; no status theatre.
- **Thursday:** design-partner or partner-manager calls.
- **Friday:** demo, metrics review and retrospective.
- **Daily:** asynchronous written updates; no more than two big build tracks in flight at once.
- **WIP limit:** if more than three substantial tasks are in progress, stop and cut before adding.
- **Decision log:** every pricing, provider, platform, AI-provider and scope decision is recorded with date and owner.

### Capacity assumptions

The plan assumes the founder can give the project meaningful weekly attention for design-partner calls, platform/partner access, pricing decisions and approvals. AI agents do the implementation and documentation, not partner negotiations or customer sales. If founder attention is below roughly two days per week, apply the cut lines in §6 or move to a 6-month horizon.

Sizing in this plan is in effective AI build-days, excluding founder review and external waiting. The total committed estimate is roughly 48–63 AI build-days before optional stretch work. External approval time is not compressible by more agents.

### Budget assumptions

No new headcount in the 90 days. The external spend categories are LLM API usage, payment-processing fees, platform or aggregator access fees if unavoidable, and legal/accounting review. Set a monthly AI cap and a ceiling for any paid integration contract on Day 7. Do not commit to a paid aggregator without a one-page cost/benefit note and data-terms review. Founder time is the binding constraint, not tooling.

---

## 6. Risks, dependencies and cut lines

### Top risks

| Risk | Severity | Mitigation |
|---|---|---|
| Partner API access takes longer than 90 days, especially GoFood/GrabFood or TikTok Shop/Tokopedia | High | Apply Day 1; first lane Shopee; use CSV fallback for delivery; evaluate an authorized aggregator only if necessary; never let the entire channel bet depend on one approval. |
| Payment provider onboarding/KYC or recurring-method limitations | Medium | Start provider onboarding Day 1; hosted checkout only; fallback to self-serve payment links and reminders for unsupported recurring methods; no card data stored by Nalara. |
| Foundation work (balance trigger, DB audit, RLS) slips | High | Timebox, sequence first, and make it the public-launch gate. Cut second marketplace/AI narrative before compromising integrity. |
| Founder capacity becomes the bottleneck | High | Limit active build lanes; use fixed decision windows; bring in a part-time reviewer/accountant for narrow reviews; don't start new verticals. |
| AI privacy, data-processing terms or hallucination | High | Provider DPA/retention review, read-only tools, deterministic numbers, citations, evaluation gate, no write actions and no training on customer data. |
| Customer acquisition slower than expected | High | Recruit 5 design partners in parallel with foundation work and before public launch; founder-led conversations; no paid growth spend until early customer evidence; adjust packaging after at least 20 trial conversations. |
| Scope creep back toward NetSuite parity or the Dec 8 vertical roadmap | High | This plan explicitly defers every unselected workstream; new ideas go to a backlog, not into the 90 days. |
| Integration data mapping/reconciliation errors | Medium | Idempotency keys, provider settlement identity, amount/fee reconciliation tests, audit trail and visible sync errors. |
| Public claims exceed shipped capability | Medium | B7 decision before public paid launch; no new public claims without product sign-off. |
| Year-end, Ramadan and Idul Fitri reduce partner/customer availability | Medium | Commercial launch before Ramadan; no launch-critical external gates during Idul Fitri; use the final weeks for internal hardening. |

### Cut lines if the plan falls behind

Cut in this order:

1. Monthly close narrative and lower-priority anomaly rules; keep Ask Nalara + citations + evaluation.
2. Second marketplace connector.
3. Delivery API implementation; ship the CSV settlement import fallback.
4. Advanced renewal automation; keep self-serve checkout and payment/reminder basics.

Do not cut:

- A1–A3 foundation gates.
- Pricing page, trial, entitlements and self-serve checkout.
- At least one live marketplace path.
- AI permissions, citations, evaluation and read-only guardrails.

If the trust gate misses Day 28, move the public commercial launch and preserve the integrity work. Do not launch a paid finance product on a weakened ledger.

---

## 7. Decisions required

These should be settled in Week 1. If they are not, the plan defaults are used and the schedule continues, except for access applications, which cannot be defaulted.

| Decision | Recommended default | Owner | Due |
|---|---|---|---|
| Public pricing, plans and trial length | Two self-serve plans (Starter/Growth), 14-day trial, monthly first; final numbers after 5 design-partner interviews; revalidate Jurnal's current price and anchor without copying it. | Founder | Day 7 direction; Day 14 numbers |
| Billing provider | Xendit primary, Midtrans fallback, hosted checkout and provider-managed recurring where supported. | Founder | Day 5 |
| AI model provider and data terms | Provider with zero/limited retention and a DPA; no training on customer data; provider-agnostic adapter around tool calls. | Founder with legal/privacy advice | Day 7 |
| Channel order and access | Shopee first; TikTok Shop/Tokopedia second; GoFood or GrabFood for the delivery path; CSV fallback if access is blocked. | Founder | Day 7 |
| Claims alignment | Resolve WhatsApp reminders and five industry modules before public paid launch; recommended default is to narrow the public claim to shipped capabilities for this launch. | Founder | Day 7 |
| POS in public ERP pricing | Keep the ERP pricing page ERP-only; POS packaging separate. | Founder | Day 7 |
| Legal and tax review | Terms, privacy, refunds, data notice, SaaS PPN and receipt treatment reviewed by qualified adviser. | Founder | Day 14 |
| Design partners | Five named SMEs across multi-channel retail/F&B and services; consent or sandbox-only for AI testing. | Founder | Day 14 |

---

## 8. Metrics and weekly scorecard

Publish a one-page scorecard every Friday. Reset target numbers after the Day-7 baseline.

**Commercial:** pricing page visits; trial starts; activation rate; upgrade/checkout starts; payment success rate; paying accounts; MRR; refunds/cancellations; top onboarding friction.

**Channels:** platform applications submitted/approved; connected stores; settlements pulled; settlements posted; duplicate count; unmatched/suspended settlements; sync success rate; reconciliation exceptions; time to first posted settlement.

**AI:** eval score; citation coverage; refusal/out-of-scope accuracy; latency; monthly token cost; weekly design-partner queries; anomalies dismissed as noise; narrative usage.

**Foundation:** critical financial write-path coverage; RLS tests passing; restore-drill status; failed webhook rate; incidents; mean time to detect/restore.

**Learning:** design-partner calls completed; “what would make you switch?” answers; Jurnal win/loss notes; features requested but deliberately deferred.

---

## 9. Next horizon

Only after the Day-90 review, choose the next 90 days based on evidence. The likely candidates, in rough order if the plan succeeds:

1. **Mobile companion (PWA)** — approvals, receipts, snapshots; mobile is a visible Jurnal gap but remains outside this plan.
2. **Advanced inventory** — batch/expiry/serial and barcode flows for F&B/retail.
3. **Service Industry module** — timesheets, milestone billing and PPh 23, the next vertical in the 8 Dec brief.
4. **Collections and dunning** — reminders and follow-up workflows for AR; compare with Jurnal's claimed dunning feature.
5. **Company Group / multi-entity consolidation** — only with 2+ design partners and evidence of paid demand.
6. **FX depth** — gain/loss, revaluation and multi-book; build only for the cross-border ICP if validated.
7. **Manufacturing MVP** — BOM, work orders, WIP and COGM; validate demand before committing.
8. **Trading / marketplace order-level sync** — extend from settlements to orders only after the settlement path is reliable.

Not on the near-term roadmap: CRM, e-commerce storefront, broad HCM, field service/PSA, NetSuite-style developer platform and full enterprise parity.

---

## 10. Source validation and references

### Internal sources

- Comparison PDF “12.18 Comparison Nalara with Mekari and Oracle” (18 Dec 2026).
- “Nalara — Multi-Industry, Multi-Entity Architecture” (8 Dec 2026).
- Repository at `78e95a8`:
  - `packages/db/src/schema.ts` — Phase 15 multi-currency tables/fields, provider check constraints, current audit/integrity shape.
  - `apps/erp/src/lib/exchange-rates.ts` — current multi-currency scope and its explicit limits.
  - `apps/erp/src/lib/marketplace-connector.ts` and `apps/erp/src/lib/delivery-connector.ts` — mock-only provider seams.
  - `apps/erp/src/app/dashboard/accounting/payment-settings-panel.tsx` — existing provider options.
  - `apps/erp/src/app/dashboard/accounting/payment-provider-actions.ts` — accepted provider values.
  - `packages/db/drizzle/` — migration history; no database-level balance/audit trigger found.

### External references checked

- [Shopee Open Platform payment/income detail](https://open.shopee.cn/documents/v2/v2.payment.get_income_detail?module=97&type=1#2)
- [Tokopedia/TikTok Shop Partner Center documentation](https://partner.tokopedia.com/docv2/page/generate-test-access-token)
- [Odoo TikTok Shop connector setup](https://www.odoo.com/documentation/19.0/id/applications/sales/sales/tiktok_connector/setup.html)
- [Aksylo delivery integration guide](https://aksylo.com/panduan/transaksi/integrasi-pesan-antar)
- [klikit Partner API FAQ](https://klikit.io/en/learn/klikit-partner-api-faq)
- [Xendit fixed-amount subscriptions](https://docs.xendit.co/docs/fixed-amount-subscriptions)
- [Xendit usage-based subscriptions](https://docs.xendit.co/docs/usage-based-subscriptions)
- [Midtrans create-subscription reference](https://docs.midtrans.com/reference/create-subscription)
- [Government of Indonesia 2027 holiday calendar](https://www.www2.kemenkopmk.go.id/index.php/pemerintah-tetapkan-18-hari-libur-nasional-dan-8-cuti-bersama-tahun-2027) — Idul Fitri 10–11 March 2027.

Platform and payment-provider terms can change. Reconfirm access requirements, fees and permitted use with each provider before implementation. External references are planning inputs, not commitments that access will be granted.

---

## 11. Definition of done

By Day 90:

- [ ] A new external customer can discover the ERP price, start a trial, pay and receive correct entitlements without founder intervention.
- [ ] At least one real marketplace settlement path is live for a pilot store, with zero duplicates and a working reconciliation trail.
- [ ] At least one real delivery settlement path exists via API or CSV fallback.
- [ ] Ask Nalara answers the evaluated questions with citations; three anomaly types and a monthly narrative beta are in design-partner hands.
- [ ] DB-level balance and audit protections are live; RLS tests pass; restore drill is documented.
- [ ] Five design partners have provided structured feedback; win/loss notes exist; the next 90-day horizon is chosen from evidence.
- [ ] No unapproved claim is made on a public paid surface.
