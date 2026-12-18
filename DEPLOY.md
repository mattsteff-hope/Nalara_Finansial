# Deploy Nalara POS to pos.nalarafinansial.com

Worker: `nalara-finansial-pos` · Domain: `pos.nalarafinansial.com` (custom domain already attached)
App: `apps/pos` (Nalara POS Brand Book: Paper/Ink/Clay, Fraunces + Manrope)

## Current state (8 Dec 2026)

The Worker is deployed but every database/auth route returns **500**. Live logs
(`wrangler tail nalara-finansial-pos`) show:

```
Error: DATABASE_URL is not set. Copy .env.example to .env.local and fill in your
Supabase connection string.
```

`wrangler secret list --name nalara-finansial-pos` returns `[]` — the Worker has **no secrets**
(or plain-text vars). `/login` and `/signup` return 200 because they do not touch the database;
`/`, `/kitchen`, `/api/auth/*` fail because they do.

## One command

Double-click **`deploy-pos.cmd`**, or:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File deploy-pos.ps1
```

It prompts for the Supabase `DATABASE_URL` and then:

1. runs the 20 Drizzle migrations (`packages/db`, up to `0019_phase31_table_merge_kds_stations`),
2. sets `DATABASE_URL`, `AUTH_SECRET`, `NEXTAUTH_SECRET` on the Worker,
3. builds with OpenNext and deploys to Cloudflare,
4. verifies `/login`, `/api/auth/session`, `/`.

Options: `-DatabaseUrl "postgresql://…"` (skip the prompt), `-SkipMigrate`, `-NodePath`.

## Required environment

| Name | Where | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Worker secret + build env | Supabase Postgres, Transaction pooler (6543) |
| `AUTH_SECRET` | Worker secret | 48 random bytes, base64 (the script generates one) |
| `NEXTAUTH_SECRET` | Worker secret | kept identical to `AUTH_SECRET` |
| `NEXT_PUBLIC_APP_URL` | build env | `https://nalarafinansial.com` |
| `NEXT_PUBLIC_POS_APP_URL` | build env | `https://pos.nalarafinansial.com` |
| `EMAIL_FROM`, `RESEND_API_KEY` | Worker secret | only if POS sends email |
| `R2_*` | Worker secret | ERP documents; not required for POS |

Build-time `NEXT_PUBLIC_*` values are inlined by Next.js — they must be set **before** the build
(the deploy script does this).

## Notes

- The ERP app (`apps/erp`, Worker `nalara-finansial`) currently serves only `/` (200); `/login`,
  `/signup`, `/dashboard`, `/api/auth/*` return **404**, so that deployment is older than the repo.
  Re-deploying the ERP is a separate task.
- `apps/erp` keeps the Nalara Finansial identity; `apps/pos` carries the Nalara POS identity.
- Why a script and not `npm run deploy` directly: this machine has no `npm` on PATH. `tools/npm`
  holds a standalone npm; the script wires Node + npm together.


---

## Live state — 8 Dec 2026

| Host | Worker | Status |
| --- | --- | --- |
| `pos.nalarafinansial.com` | `nalara-finansial-pos` | **live**, Nalara POS Brand Book (Paper/Ink/Clay, Fraunces + Manrope) |
| `erp.nalarafinansial.com` | `nalara-finansial` | live (Finansial identity, older build from the repo) |

Database: Supabase Postgres 17.6, schema at the repo's 20 migrations, journal baselined 20/20.

## Building on Windows (Smart App Control workaround)

Windows Smart App Control blocks Cloudflare's unsigned `workerd.exe`. OpenNext's build-time
platform proxy starts it, which fails with `spawn UNKNOWN`. The repo works around this without
changing the OS security policy:

- `apps/pos/next.config.ts` only calls `initOpenNextCloudflareForDev()` outside production builds.
- `patch-opennext-windows.ps1` (idempotent) guards OpenNext's platform-proxy callers so
  `OPENNEXT_SKIP_PLATFORM_PROXY=1` returns a placeholder context instead of spawning workerd.
- `run-build-pos.ps1` sets that flag, creates an npm/npx shim (this machine has no `npm` on PATH),
  clears `.next`/`.open-next`, applies the patches, then runs the OpenNext build + deploy and
  verifies the public URLs. Output goes to `build.log`.
- It is registered as the scheduled task **"Nalara POS Brand Build"** — start it with:
  `Start-ScheduledTask -TaskName 'Nalara POS Brand Build'`

After a fresh `npm ci`, re-run `patch-opennext-windows.ps1` (or simply start the build task, which
calls it). The `.env.deploy` file supplies build-time placeholders; runtime secrets live on the
Worker (`DATABASE_URL`, `AUTH_SECRET`, `NEXTAUTH_SECRET`, `AUTH_URL`, `NEXTAUTH_URL`).

Known limitations on this Windows machine: `wrangler dev`/local workerd-based preview is blocked by
Smart App Control; deploys and builds work. Pushing the repo to GitHub and building there / on
Cloudflare Workers Builds would remove the workaround entirely.


## Phase 32 P1 — inventory & recipes (9 Dec 2026)

**Live:** `pos.nalarafinansial.com/inventory` (five tabs: Stock, Receiving, Stock take, Recipes & margins, Movements).

Schema: migration `0020_worthless_morbius.sql` (journal now 21/21) adds
`pos_recipe_lines`, `pos_stock_receipts`, `pos_stock_receipt_lines`,
`pos_stock_takes`, `pos_stock_take_lines`, and `category`/`par_level`/`reorder_quantity`
on `inventory_items`.

Flows, all posting to the existing accounting module:

| Flow | Journal entry |
| --- | --- |
| Receive stock (multi-line) | Dr each item's Inventory account / Cr payment account, one Receipt movement per line |
| Sale with a recipe | Dr each ingredient's COGS account / Cr its Inventory account at moving-average cost, one Issue movement per ingredient |
| Stock take | Loss: Dr COGS / Cr Inventory; overage: Dr Inventory / Cr COGS, one Adjustment movement per variance |

Recipes store ingredient quantity in the ingredient's **base unit** (grams, ml, pcs)
because inventory quantities are whole base units — a 200 g rice recipe is quantity 200
with unit "g". A menu item with a recipe ignores the legacy single-item stock link;
without a recipe it keeps the original Phase 30 behaviour.

Staff: Stock/Receiving/Count/Recipe screens require a POS-manage role (Client Admin /
Accountant / Bookkeeper). Recipes and stock screens are per-outlet; the page has an
outlet switcher like the terminal.

No data migration from the standalone HoReCa app was needed for P1: its SQLite database
contains no inventory items, recipes, suppliers or stock movements (only 378 menu items
and 6,838 historical orders), so stock starts clean in Nalara POS. Menu/history import
belongs to the analytics phase.


## Phase 33 P2 — day close + manager analytics (9 Dec 2026)

**Live:** `pos.nalarafinansial.com/closing` and `/manager` (linked from the POS header for
POS-manage roles).

Schema: migration `0021_equal_shatterstar.sql` (journal 22/22) adds `pos_day_closes`
(one row per outlet per business date, unique on outlet+date).

Day close (`/closing`):
- business-date picker (Asia/Bangkok), sales/orders/COGS/gross profit/PPN/stock-variance snapshot
- payment mix, opening float + cash sales vs counted drawer, live variance
- closing posts the over/short to `8102 Other Non-Operating Expense` against `1101 Cash`
  when the drawer is off, and stores the signed-off close (checked-by, note)
- one close per outlet per date; recent closes listed

Manager (`/manager`):
- today / 7-day / 30-day ranges, per-outlet
- revenue, orders, average ticket, COGS, gross profit + margin %, open tabs
- daily sales bars, payment mix, top items, below-par stock, recent day closes
- labour cost intentionally deferred: it will come from ERP payroll once staff time is
  tracked there

Closing totals are snapshots copied into `pos_day_closes` so later corrections never
rewrite a signed-off day.


## Phase 34 P3 — operational reports + historical import (9 Dec 2026)

**Live:** `pos.nalarafinansial.com/reports` (linked from the POS header) and (unchanged)
`/manager`, `/closing`.

Schema: migration `0022_yummy_namora.sql` (journal 24/24) adds
`pos_orders.is_imported`, `pos_orders.external_ref`, plus reporting indexes
(`pos_orders(company_id, warehouse_id, closed_at)`, `pos_order_lines(menu_item_id)`).

Reports screen:
- range 7 / 30 / 90 days, per outlet
- Sales tab: group by day / category / item / payment, with quantity, orders, revenue bars
- Margin tab: per menu item revenue, recipe COGS at moving-average cost, margin and %
- Stock variance tab: recent stock takes with expected / counted / variance lines
- Purchases tab: recent receiving with line detail

Historical import (one-off):
- 27 categories + 378 menu items imported from the old HoReCa SQLite database
- 6,838 paid orders and 29,023 order lines imported with `is_imported = true`,
  `external_ref` (recopos receipt id), order numbers `HIS-<HoReCa order id>`,
  payment methods mapped (cash/card/qr → Cash/Card/QRIS), dates at Asia/Bangkok
- Import is idempotent: rows are skipped when `external_ref` already exists
- Imported history never posts journal entries

Semantics: imported rows are analytics history only.
- Sales reports include them (so history looks continuous)
- **Margin reports exclude them** (no cost basis; current recipes only apply to native sales)
- Manager KPIs and day-close/cash reconciliation exclude them, so operational
  numbers and the drawer stay native-only


## Phase 35 P4 — floor & kitchen upgrades, Recopos retirement (9 Dec 2026)

Schema: migrations `0023_numerous_scarecrow.sql` (pos_categories.course,
pos_order_lines.course) and `0024_slimy_echo.sql` (pos_menu_items.is_imported);
journal 26/26.

Floor:
- tab transfer to another table (existing moveTableAction) and bill split
  (existing splitOrderAction) were already live on the ticket screen
- **merge tabs** is now exposed in the UI: the ticket sidebar lists the other open
  tabs at the outlet, "Merge tabs" moves every line to the target and closes the
  source as Merged (backend mergeTableAction existed since Phase 31, UI landed here)

Kitchen Display:
- categories now carry a **station** (Kitchen / Bar / Grill / Dessert / Cold / Other)
  and a **course** (Starter / Main / Dessert); both are editable when creating a
  category in the Menu tab and shown on the category chip
- each order line snapshots the category's course when added, so a later category
  change never rewrites a live ticket
- KDS has **station filter tabs** (All stations + one per station in use) and groups
  each ticket's lines by **course**, in Starters → Mains → Desserts order, with the
  line's station shown next to the item

Imported menu hygiene:
- menu rows imported from the old HoReCa app are flagged `is_imported = true`
- they are hidden from the Terminal, Floor ticket and Kiosk menus and cannot be
  added to orders (server-side guard), so history never becomes orderable again;
  they remain available to reporting joins and the Menu manager

Recopos:
- the historical import (P3) is the final Recopos data path for Nalara POS; the
  standalone app's Recopos ingestion is frozen and not ported. Nalara POS has no
  runtime Recopos dependency.


## Cleanup & handover (9 Dec 2026)

Done in the cleanup batch:
- **Test tenants removed**: companies 4-8 ("Nalara Test Kitchen", created by automated
  signup replays) deleted with cascade. Remaining companies: 1 (Cendekia Iklim Indonesia),
  2 (Hopemity Consulting), 3 (Ibu Yani Traditional Food).
- **Temporary diagnostics removed**: `/api/diag` route deleted from the POS app, its
  `DIAG_TOKEN` secret deleted, final build deployed (`/api/diag` -> 404).
- **Repo tidy**: Playwright walkthroughs moved to `tools/e2e/` (see `tools/README.md`),
  build/triage/diagnose logs removed from the repo root.
- **Build tooling** stays: scheduled tasks `Nalara POS Brand Build` and
  `Nalara ERP Build`, `patch-opennext-windows.ps1`, `.env.deploy` build placeholders.

Still manual / pending:
- **Supabase backups**: not verifiable from the repo. Check
  Supabase -> Project Settings -> Database -> Backups (and enable PITR if the plan allows).
  Ask for a read-scoped Supabase personal access token if you want this automated.
- **RESEND/R2 secrets** (invites, PDF documents): need
  `RESEND_API_KEY`, verified `EMAIL_FROM`, and `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` /
  `R2_SECRET_ACCESS_KEY` / `R2_BUCKET`, then `wrangler secret put` on both Workers.
- **GitHub push**: no git on this machine. Install portable Git (or upload files) and
  push the repo; then optional Workers Builds CI can retire the Windows workarounds.
- **Ibu Yani test data**: company 3 still holds the P1-P4 walkthrough data (sales
  POS-000005/000006, journals #1-#6, inventory items/receipt/take, the 2026-12-09 day
  close, imported history). Imported history is real analytics data; the operational test
  entries can be voided/reset on request.


### Company-3 reset executed (option A)

Removed from Ibu Yani (company 3): 10 non-imported POS orders (walkthrough sales,
cancelled/merged test tabs), 10 journal entries and their lines, the stock receipt
and stock take, all inventory movements, the 2026-12-09 day close, and the remaining
stock rows. Kept: the 6,838 imported historical orders, menu/categories/recipes,
inventory items, outlets, and the chart of accounts.

State after reset: imported orders 6,838 | journals 0 | stock on hand 0 |
receipts 0 | stock takes 0 | day closes 0.

Note for going live: recipes still exist, but stock is now zero - record a
receiving (Inventory -> Receiving) before selling recipe-based items, or the
sale will fail with "Not enough stock".


## One-button local backup (P5, 10 Dec 2026)

Supabase plan stays free: PITR add-ons ($100/200/400 per month) were declined, so the
database has no point-in-time recovery. Instead the ERP has an on-demand, company-scoped
logical backup:

**ERP -> Settings -> Data backup -> "Download backup (.sql)"** (Client Admin only).

- Route: `apps/erp/src/app/api/backup/route.ts` (`GET /api/backup`, optional
  `?companyId=` for Nalara Platform Admin).
- Streams every public table reachable from the company row through `company_id` or
  foreign keys (so line tables such as `pos_order_lines` and `journal_entry_lines` are
  included), in foreign-key order, plus `setval()` resets for id sequences.
- Excludes NextAuth `sessions`, `accounts` and `verification_tokens`.
- Downloads as `nalara-backup-<company>-<date>.sql` (company 3 currently ~5 MB / ~20 s).
- **The file contains password hashes and business data** - store it somewhere safe and
  never commit it to the repo.

Restore into an empty Postgres database:

```powershell
psql "<connection-string>" -f nalara-backup-3-2026-12-10.sql
```

If the target enforces non-deferrable constraints, run the file through the Supabase SQL
editor as the postgres role (the dump is already in FK order, so this is usually not
needed).

Known limitation: this is a logical snapshot, not continuous protection - run it before
every risky change and archive it off-machine.


## Deploy workflow decision (10 Dec 2026): Git push deploys

Chosen model **B**: GitHub `main` is the code source and Workers Builds is the deploy
pipeline; Cloudflare remains the runtime.

- Any push to `main` triggers Workers Builds for the connected Workers
  (`nalara-finansial` ERP and `nalara-finansial-pos`). Verified: pushes on 10 Dec
  produced fresh deployments at 02:29Z (ERP) and 02:32Z (POS) with no manual build.
- Worker `secret put` operations also create a new Worker version/deployment
  immediately (no rebuild needed).
- The manual scheduled tasks (`Nalara ERP Build` / `Nalara POS Brand Build`) stay as a
  fallback for hotfixes or CI outages; after any manual deploy, commit the working tree
  and push so GitHub stays in sync.
- Keep secrets out of the repo: `.env*` files are git-ignored, and Worker secrets are
  set only via `wrangler secret put`.


## Email & object storage (10 Dec 2026)

Resend (ERP Worker `nalara-finansial`):
- Sending domain `nalarafinansial.com` verified in Resend.
- Worker secrets: `RESEND_API_KEY` (send-only key) and
  `EMAIL_FROM = Nalara Finansial <notifications@nalarafinansial.com>`.
- Verified: direct API send returned a message id, and ERP "Forgot password" reports
  success. Invites, password reset and document-PDF emails use this sender.
- A send-only key returns 401 on Resend management endpoints (`/domains`); that is
  expected - use a full-access key only for domain management.

Cloudflare R2 (ERP Worker):
- Bucket `nalara-finansial` exists (private); S3 round-trip verified (HEAD bucket,
  PUT object, pre-signed GET, DELETE).
- Worker secrets: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
  `R2_BUCKET_NAME=nalara-finansial`.
- Status: helpers in `apps/erp/src/lib/r2.ts` (pre-signed PUT/GET) are **not wired to
  any feature yet**; attachments still store base64 data URLs in Postgres.
- When uploads are wired, add a bucket CORS rule: allowed origin
  `https://erp.nalarafinansial.com`, methods `PUT, GET, HEAD`, allowed headers `*`.


## R2 attachments wired + absolute app URLs (10 Dec 2026)

- Migration `0025_secret_wong.sql`: `attachments.data_url` nullable, new
  `attachments.object_key` column (journal 27).
- New uploads go through `POST /api/attachments/upload` (Client/Accountant/Bookkeeper):
  the Worker writes the file to R2 (`attachments/<company>/<entityType>/<entityId>/...`)
  and stores only the object key + metadata in Postgres. 5 MB cap, 5 file types.
- Listing returns short-lived pre-signed GET URLs; removing an attachment deletes both
  the row and the R2 object. Legacy base64 rows still render.
- Upload proxy (rather than browser->R2 pre-signed PUT) because the bucket-scoped R2
  token cannot set bucket CORS; a dashboard CORS rule (`https://erp.nalarafinansial.com`,
  PUT/GET/HEAD) would allow switching to direct uploads later.
- Verified end-to-end: upload a PNG on an invoice -> R2 object + pre-signed download
  (200 image/png) -> remove -> R2 prefix empty. Temporary test invoice/customer and their
  journal were deleted afterwards; company 3 is back to zero documents.
- Absolute URL fix: password-reset and invite emails now use
  `NEXT_PUBLIC_APP_URL ?? AUTH_URL ?? NEXTAUTH_URL` instead of defaulting to
  localhost; `NEXT_PUBLIC_APP_URL` is now a Worker secret on both apps.


## Empty-tab cancel fix (10 Dec 2026)

Floor ticket "Cancel tab" was gated on `lines.length > 0 && lines.every(New)`, so a tab
opened and left empty could never be closed. The gate is now just
`lines.every(kitchenStatus === "New")` (vacuously true for an empty tab); the server
action still refuses orders that already have lines sent to the kitchen.


## Photo floor plan (Phase 36, 10 Dec 2026)

- Migration `0026_white_mauler.sql`: new `pos_floor_layouts` table (one photo per
  outlet: base64 JPEG + natural width/height) and `pos_tables.floor_x/floor_y/rotation`
  (percent positions on the photo). Journal 28.
- Editor: **Floor tab -> "Edit floor plan"** (owner/manager only), route
  `/floor-layout?outlet=<id>`. Upload a photo or sketch of the room, drag each table to
  its real position (snapped 0-100%), then Save. Table names/seats/shapes stay on the
  Menu tab.
- Floor tab renders the photo with the positioned table tiles (status colours, seats,
  click-through to the ticket). Falls back to the old grouped-tile view when an outlet
  has no photo.
- Photos are compressed client-side to fit **< ~28 KB of base64** because Supabase's
  session pooler drops bound text parameters above roughly 32 KB (`write
  CONNECTION_CLOSED`); the editor steps resolution/quality down until it fits. This is
  fine for floor sketches/plan drawings; large photos lose detail. Moving the photo to
  R2 (pre-signed GET, like ERP attachments) is the upgrade path if richer photos are
  needed.
- Verified end-to-end: uploaded sketch, dragged 4 tables, saved, Floor tab showed
  "4 of 4 table(s) placed on the floor plan". Demo tables T1/T2/T4 + the default
  "Table 1" were added for the test and placed on an illustrative sketch; replace the
  photo with the real floor and rename/move the tables.


## POS settings, tax (PB1/PPN) and required pax (Phase 37, 10 Dec 2026)

- Migration `0027_numerous_loa.sql`: `pos_settings` (one row per outlet: tax mode
  PB1/PPN/NONE, rate bps, prices include tax, service charge bps, pax required,
  shift mode daily/per_shift, receipt header/footer/maps text) and
  `pos_orders.covers`. Journal 29.
- **Setup tab -> POS settings** (owner/manager): edit tax type and rate (default
  PB1 10%), whether menu prices include tax, pax required, shift style, and the
  receipt profile. Saved with `savePosSettingsAction`.
- Settlement now always applies tax from the outlet setting (rate/type), posting
  the credit to account 2103 with a PB1/PPN memo; the terminal shows the applied
  tax automatically instead of a manual 11% checkbox.
- **Pax required**: dine-in tickets show a "Guests (pax)" field; sending to the
  kitchen is blocked until the guest count is saved (server-side enforced), and
  the count is stored on the order for covers reporting.
- Browser-print receipt uses the receipt header/footer/maps text and the PB1/PPN
  label from the same settings.
- Verified live: settings save + persist (rate changed to 9% then restored to 10%),
  terminal shows "PB1", table ticket shows the required pax hint, saving guests
  works, empty tab still cancellable.
- Next slices: 4-digit PIN login + manager approval, shifts/X-Z, offline phase 1.


## Staff PIN + shifts (Phase 38, 11 Dec 2026)

Migration `0028_glossy_demogoblin.sql` (journal 30): `users.pos_pin_hash` and the
`pos_shifts` table.

Staff PIN:
- Setup -> **Staff PINs** (owner/manager): set a unique 4-digit PIN per staff member
  (rejects all-same-digit PINs); stored with the same PBKDF2 hash as passwords.
- `/pin` (linked from the POS header as **Staff PIN**): pick your name, tap the
  keypad, sign in. Works on a shared POS device while a session exists; an expired
  session still needs the email/password login.
- A new Auth.js `pin` credentials provider verifies the userId + PIN and issues the
  normal session, so role/outlet scoping is unchanged.
- **Manager approval**: voiding a completed sale now requires an owner/manager PIN
  (`verifyManagerPin`), entered in the Sales History expander; the acting session
  can be any staff member.

Shifts:
- `/shift` (linked as **Shift** for POS-operating roles): open a shift with the
  cash float, watch the live X figures (orders, sales, cash/card/QRIS), close with
  counted cash; expected cash = float + completed Cash sales since open; variance is
  stored and shown in the history. **Print X/Z** uses browser print.
- Any member can open/close (per the owner's decision); daily vs per-shift style is
  configured in POS Settings (execution is the same page either way).
- Shift variance is recorded for the report but not posted to the journal yet
  (day close still owns the over/short journal posting); revisit if per-shift
  posting is required.

Verified live: owner PIN saved, `/pin` keypad signed in successfully, shift opened
with Rp 500.000 float, closed with counted Rp 500.000 -> Expected Rp 500.000,
Counted Rp 500.000, **Variance Rp 0** in history. One test shift remains in the
history; the owner PIN set during the test is **2580** (change it in Staff PINs).


## Cleanup + Offline Phase 1 (11 Dec 2026)

Cleanup (temporary DB window, then removed):
- Deleted the leftover E2E test tickets POS-008399 / POS-008400 (open orders) and
  reset their tables to Available. Company 3 now has 0 open tabs.
- Floor ticket no longer shows the manual "Add 11% PPN" checkbox: tax comes from
  POS settings (PB1 10%) and displays as an automatic note, same as the terminal.

Offline Phase 1 (shell + cashier queue):
- `public/sw.js` + `manifest.webmanifest` + `/offline` fallback page: static assets
  cache-first, navigations network-first with last-good-page fallback; the POS is
  installable (Add to Home Screen) and pages already visited keep opening offline.
- Shell and KDS show an **offline banner** when `navigator.onLine` is false.
- Terminal cart/discount are persisted in `localStorage` (`nalara-pos-terminal-draft`)
  so a reload or dropped connection never loses the sale.
- Submitting a quick sale while offline stores the full form payload in
  `nalara-pos-offline-queue` and shows "Kirim antrean offline (n)" to replay when
  back online (replay dispatches each queued quick sale through `quickSaleAction`).
- Scope limits (Phase 2 work): floor-ticket mutations (add/send/settle) and KDS
  advance still need connectivity; they are not queued yet. Offline cash settlement,
  conflict handling and print buffering remain Phase 2/3.
- Verified live: 1 service worker registered, manifest linked, cart restored after
  reload, offline banner shown, offline Complete Sale queued in localStorage, queue
  cleared after the test (no sale was created).


## Offline Phase 2 — floor/KDS outbox (11 Dec 2026)

- New client outbox `apps/pos/src/lib/offline-outbox.ts` (localStorage,
  `nalara-pos-offline-ops`) captures floor/KDS actions taken while offline:
  - `addLine` (floor ticket: add a menu item)
  - `sendKitchen` (send the tab to the kitchen)
  - `advanceLine` (KDS MULAI / SIAP per line)
  - `ticketReady` (KDS "Semua siap")
- Replay runs through one server action `syncOfflineOrderActionsAction` (ordered,
  per-action validation, collects errors so one stale action doesn't block the
  rest). It reuses the normal rules: menu active/not imported, outlet access,
  pax before send, allowed kitchen transitions, audit entries.
- UI: `OfflineSync` banner ("N aksi offline menunggu sinkron" + "Sinkron sekarang")
  mounted in the POS shell, the floor ticket and the KDS; it auto-flushes on the
  browser `online` event and after each queued action count change.
  The floor ticket shows "✓ Tersimpan offline" when an add is queued.
- Still network-only (Phase 3): opening a new table/tab offline, move/merge/split,
  remove line, settlement + receipt printing, day close. During the parallel run,
  if the network drops mid-payment use Recopos as the fallback till (training pack).
- Verified live: offline add queued (1 op, banner visible), reconnect auto-synced
  (outbox 0, line appeared in the tab), test tab cancelled afterwards (no data left).


## Offline Phase 3 — offline settlement + receipt (11 Dec 2026)

- Outbox now supports `settleOrder`: the floor ticket's Complete Sale form, when
  offline, queues the settlement payload (order, discount, payment method, deposit
  account) instead of failing.
- Immediately after queueing, the ticket opens a **client-rendered receipt**
  (company/outlet, order no, time, lines, subtotal/discount/tax/total, payment
  method) and prints via the browser, so guests still get a receipt without network.
- Server replay handles settlements through the same `settleOrderCore` as an online
  settlement: journal entry, stock/COGS, loyalty, table status, audit. Replay is
  ordered after any queued add-line/send actions.
- Sync results are per-action (`succeededIds`); successful queued actions are removed
  from the outbox, failed ones stay and are reported (e.g. tab already closed), so a
  stale action can't silently vanish.
- Void/refund form now includes the **manager PIN** input (the action already required
  it) in Sales History.
- Still Phase 4: offline opening a new table/tab, move/merge/split, remove line,
  day close. Verified live: offline Complete Sale queued (1 op), client receipt
  printed, reconnect auto-synced (outbox 0, tab Completed, journal posted).
- Test artifact: one settled sale POS-008403 (Rp 22.000) left from the verification;
  void it from Riwayat penjualan with the manager PIN, or clear it in the next DB window.


### Offline Phase 3 continuation — remove line, pax, move table (11 Dec 2026)

- Outbox now also queues `removeLine`, `setCovers` and `moveTable` from the floor
  ticket, with server-side replay through the same validation as the online actions
  (line still 'New', pax 1-100, target table free at the same outlet, audit on move).
- Per-action sync results keep failed actions in the outbox while successful ones are
  removed, so a stale action can be retried/reported without blocking the rest.
- Still network-only (Phase 4): opening a new table/tab offline, split bill, merge
  tabs, day close, printer-driver buffering.
- Verified: offline remove-line queued and replayed on reconnect (outbox emptied,
  tab returned to a cancellable state; test tab cancelled afterwards).


## Offline Phase 4 — open table, split, merge (11 Dec 2026)

- Outbox additions: `openOrder` (open a table or a takeaway tab), `splitOrder`
  (selected line ids), `mergeTable` (source -> target tab).
- Server replay for openOrder creates the order + order number and marks the table
  Occupied; splitOrder reuses `splitOrderLines` and creates the new tab; mergeTable
  moves lines into the target, closes the source as Merged and recomputes table
  statuses — all with audit entries and outlet/table-clash validation.
- Client hooks: available table cards / New takeaway (FloorGrid) and the ticket's
  Split / Merge forms queue while offline (they pass the selected lines/target).
- Caveat: an offline-opened table has no local ticket UI until the queue syncs; after
  reconnect the tab appears as normal. Split/merge queue targets existing server tabs.
- Verification: the new-table interception could NOT be confirmed in headless
  automation — Playwright CDP offline mode reported `navigator.onLine=false`, but the
  form hook did not write the outbox in that environment (all earlier phases verified
  with the same tooling). Needs a real-device offline test in the dry run.
- Still not offline (Phase 5): day close, printer-driver buffering, split/merge
  conflict resolution when both tabs changed, offline receipt for split/merge.


## Performance pass — 16 Dec 2026

Root cause: the per-request DB client was capped at `max: 1` (packages/db/src/client.ts),
so every query on a page — even inside `Promise.all` — serialized on one Supabase
connection (~250-350ms per round trip). The POS page ran ~15 queries per navigation.

Changes:
- DB pool per request raised `max: 1` -> `max: 5` (still under Supabase pooler limits),
  so parallel query batches actually run concurrently.
- POS page (`apps/pos/src/app/page.tsx`): loads all tabs the role can open in one
  parallel batch (+ one dependent line-stats batch), adds only what each role needs.
- Client-side tab switching: sidebar tab links on `/` update the URL (history.replaceState)
  and switch the Tabs state via a `nalara-pos-switch-tab` event instead of a server
  round trip; the shell prefetches all visible sidebar targets after mount.
- `apps/pos/src/app/loading.tsx`: branded skeleton for instant navigation feedback.
- `getManagerOverview` and the dashboard page: independent queries run in one
  `Promise.all` instead of 8-9 sequential round trips.
- Floor ticket page: all queries in one parallel batch.
- Floor ticket add-line: React `useOptimistic` — the line appears immediately
  ("Menyimpan…"), Send/Cancel/Settle are disabled until it settles; offline adds also
  render optimistically. Optimistic entry is replaced by the real server line.
- Root `loading.tsx` applies to POS routes; kitchen already loads in ~1.1s.

Measured (live, warm):
- Sidebar tab switch: ~2,000ms -> 60-80ms.
- Direct POS load: 5.0-6.5s -> 2.4-2.6s (TTFB terminal 4.6s -> 3.3s; floor 4.1 -> 2.4;
  dashboard 4.9 -> 2.6; inventory 3.0 -> 1.9; kitchen ~1.1s unchanged).
- Open table ticket: ~2.4s.
- Add item on ticket: 4.5s -> 59ms perceived, persisted correctly.
- Verified: waiter PIN flow, optimistic add persistence, tab switches (Kasir/Floor/Riwayat),
  owner/manager restrictions still intact, no test tabs left open.


## Recopos -> Nalara sync (scoped to Apiykemang@gmail.com) — 16 Dec 2026

- New protected route `apps/pos/src/app/api/recopos/sync/route.ts`:
  - `GET` status (target account, last imported date/counts), `POST` import one day chunk
    (`day`, `offset`, `limit`, `dryRun`).
  - Protected by `x-sync-token` = Worker secret `RECOPOS_SYNC_TOKEN`; `x-recopos-token`
    carries the Recopos session token per request (never stored/logged).
  - **Scoped to one account**: resolves the Nalara user by `RECOPOS_SYNC_EMAIL`
    (default `Apiykemang@gmail.com`) and only ever writes to that user's company
    (currently company 3 / Main Outlet). No account parameter is accepted.
  - Imported rows: `is_imported = true`, `external_ref = recopos:<orderUuid>`,
    `order_number = HIS-R-<receipt>`, `status = Completed`, payment mapped
    Cash/Card/QRIS/Other, dates Asia/Bangkok, `created_at/closed_at` = Recopos order time.
    No journal entries; excluded from native sales/margin, included in Laporan history.
  - Idempotent per receipt (`external_ref` or `order_number` already present -> duplicate).
  - Lines map to imported menu items by name; unknown products create a hidden
    `is_imported` menu item under the `Impor Recopos` category (inactive, not orderable).
  - Splits repeat the basket in Recopos (`isSplitSettlement`), skipped like the old importer.
- Backfill/sync runner: `HoReCa System/scripts/recopos-nalara-backfill.mjs`
  - reads Recopos session token from `data/qa/token.json` or the bot Chrome profile
    (`localStorage Admin-Token`), calls the route in chunks, prints per-day counts.
  - `--from 2026-11-24 --to 2026-12-16`, or `--day YYYY-MM-DD --dry-run`.
  - Token file: `C:\Users\Matthew\Downloads\recopos-sync-token.txt` (outside the repo);
    pass as `RECOPOS_SYNC_TOKEN` or env. Sync state: `data/recopos-nalara-sync.json`.
- Verified: GET returns target `apiykemang@gmail.com` / company 3 / outlet 2, 6,838
  imported orders through 2026-11-23; requests without the sync token get 403.
- Status 16 Dec: Recopos browser session expired (401 from order/list); backfill needs a
  fresh owner login (`node scripts/recopos-bot.mjs --login`).

## Dashboard speed — 16 Dec 2026

- `getManagerOverview` accepts `{ includeRecentCloses: false }` and now returns `covers`
  (sum of pax) in its totals query, so the dashboard no longer runs a separate covers
  query, and can skip the unused recent-closes query.
- Dashboard query batch consolidated: open shift + total shifts are one aggregate, and
  imported monthly/top queries run in the same Promise.all (were sequential).
- Verified live: dashboard renders all sections (Omzet, pax, tren, jam sibuk, pembayaran,
  top menu, kategori, performa historis, operasional, stok) at ~2.6-3.5s TTFB
  (was ~5.2-6.7s before the DB pool + parallel work), with the instant loading skeleton.
- Note: a 20s in-process TTL cache was prototyped and reverted after editing the page
  in place corrupted it; page restored from the pushed commit. Caching remains a
  possible follow-up if repeat-load instant response is wanted.


### Recopos backfill completed — 17 Dec 2026

- Window **24 Nov -> 16 Dec 2026** (23 days) imported into company 3 (Apiykemang@gmail.com /
  Main Outlet) only.
- Result: **500 receipts, 2,017 lines, Rp 82.815.500** added as `is_imported` history
  (no journals, excluded from native KPIs, included in Laporan history).
- Nalara historical totals now **7,338 orders / Rp 1.226.680.200**, last imported date
  **16 Dec 2026** (was 6,838 / Rp 1.143.864.700 through 23 Nov).
- Reconciliation: per-day Recopos counts/sums matched; two transient Worker HTTP 503s
  (29 Nov, 6 Dec) left partial imports which the retry completed (18/18 and 30/30
  receipts; 8 already-imported orders reported as duplicates, Rp 1.203.000 counted once).
- Recopos auth note: the working credential is the **`Admin-Token` cookie** from the
  logged-in bot Chrome window; localStorage `Admin-Token` can be stale (use the cookie
  value, see `scripts/recopos-extract-token.mjs` in HoReCa System). Token saved in
  `data/qa/token.json` (local, not committed).
- Scope guard verified again: target resolved only from `RECOPOS_SYNC_EMAIL`
  (Apiykemang@gmail.com), no account parameter accepted; requests without
  `x-sync-token` -> 403. `RECOPOS_SYNC_TOKEN` stored as Worker secret.
- Dashboard "Riwayat impor (Recopos)" now shows 7.338 transaksi / Rp 1.226.680.200 /
  terakhir 16/12/2026; Reports 90-day / historical includes the new data.


### Dashboard cache — 17 Dec 2026

- Dashboard data moved to `apps/pos/src/lib/dashboard-data.ts` with a **20-second
  in-process TTL cache** (keyed by company:outlet:days:business-date, max 60 entries).
  All queries for the page still run in two parallel batches on a cache miss; a cache
  hit skips DB work entirely.
- Measured live: first load ~2.2-2.4s TTFB; repeat loads within the TTL land on the same
  Worker isolate ~0.8-1.3s TTFB (vs 2.5-3.5s before); some requests hit another isolate
  and take the full first-load time.
- Numbers can be at most 20s stale on the owner dashboard; native POS/floor/KDS pages
  are unaffected (no cache there).
- `getManagerOverview`/`getDayClose` behaviour unchanged for Manager/Reports.

### Recopos auto-sync status — 17 Dec 2026

- **No automatic schedule is running right now.** The old `HoReCa Recopos Sync`
  Windows task is Disabled and the old bot is logged out; Nalara's new
  `recopos-nalara-backfill.mjs` is manual-only (last run 17 Dec 00:41, data through
  16 Dec, 500 new receipts).
- Recommended schedule if Recopos stays the till during the parallel run:
  daily 00:15 (after close, imports the full previous day) — optionally a 15:00
  midday pull or every 30-60 min for near-live historical reporting. The sync is
  idempotent, so more frequent runs are safe; the only failure mode is an expired
  Recopos session (401), which needs `node scripts/recopos-bot.mjs --login` again.
- A scheduled run would use the saved cookie token in `data/qa/token.json`
  (or re-read from the bot profile); status is written to
  `data/recopos-nalara-sync.json`.


## Dashboard data sources + Recopos visibility — 17 Dec 2026

Problem reported: owner dashboard KPIs/charts looked empty on Apiykemang@gmail.com.
Cause: the cards intentionally counted **native Nalara POS** orders only (`is_imported=false`);
all Recopos history lived in the separate "Riwayat impor" card + Reports. The backfill had
succeeded (7,338 orders / Rp 1.226.680.200 through 16 Dec).

Changes:
- Dashboard now has a **Sumber data** selector: **Semua (Recopos + POS)** (default),
  **Recopos**, **Nalara POS**. Omzet, rata-rata, tamu, tren, jam sibuk, metode pembayaran,
  top menu and kategori are computed for the selected source (imported history included in
  "Semua"/"Recopos"). `src` query param; cached key includes the source.
- HPP / Laba kotor / Pajak & diskon stay honest: imported Recopos history has no COGS or
  tax/discount split, so those cards show "—" unless there are native Nalara POS orders
  (then HPP = native COGS; hint says "Hanya transaksi Nalara POS"). Selecting
  "Nalara POS" shows exact native HPP/margin.
- Fixed bar chart wrappers (`h-full justify-end`) so Tren omzet and Jam sibuk bars render.
- Reclassified 140 new Recopos-only menu items out of the catch-all "Impor Recopos"
  category into real categories (Ayam, Minuman, Nasi Liwet, Daging Sapi, Ikan Nila,
  IKAN BANDENG, Snack, Pelengkap, ...) via keyword rules; the sync route now classifies
  newly-seen products the same way. Category mix now shows a useful breakdown.
- CSV export (`/dashboard/export`) now honours `src`, with a source line and blank
  HPP/laba/pajak cells when unavailable.
- Verified live (7 days, source Semua): Omzet Rp 24.466.000 · 126 transaksi ·
  Rp 194.175 avg · 146 pax; 30 days: Rp 100.084.700; top menu, payment mix, hourly and
  category charts all populated; HPP/laba/pajak "—".
- Today (17 Dec) is not synced yet: the Recopos session expired again around 12:47
  (order/list 401); re-login via `node scripts/recopos-bot.mjs --login` then run the
  backfill for `--day 2026-12-17`.


## Recopos sync button + server-side session — 17 Dec 2026

- Owner dashboard header now has **"Sinkronkan Recopos"** (owner session only; the API route
  also requires the session email to match RECOPOS_SYNC_EMAIL = Apiykemang@gmail.com).
- The Recopos session token is stored server-side in `recopos_sync_state` (created on first
  use): the script/backfill (which carries `x-recopos-token`) saves the latest token; the
  button reuses it so **no Recopos token ever reaches the browser**. (18 Dec follow-up: the
  owner can also connect/renew that server-side session from the dashboard by pasting the
  Admin-Token cookie value — see "Recopos sync session connect" below.)
- Button flow (client loops, manual only): GET `/api/recopos/sync` status (lastImportedDate,
  today, hasSessionToken) -> for each missing day (last+1..today, capped at 10 days) POST
  chunks `{day, offset, limit:10}` -> refresh dashboard. If Recopos rejects the session
  (401), the button shows "Sesi Recopos berakhir — login ulang lalu tekan Sinkronkan lagi."
- Also allowed owner-session access to GET/POST `/api/recopos/sync`; script access with
  `x-sync-token` unchanged. Sync state row records lastSyncAt/lastSyncMessage.
- Verified: clicked button -> 10.7s -> "Data sudah lengkap (8 transaksi sudah ada)";
  17 Dec partial imported earlier (8 receipts, 23 lines, Rp 2.247.000); imported totals now
  7,346 orders / Rp 1.228.927.200, last date 17 Dec; 7-day dashboard omzet Rp 26.713.000.
- Frequency: **manual button only** (user chose no auto schedule). After a Recopos session
  expiry, run the local login helper/backfill once to refresh the stored token; the button
  then works again. (18 Dec follow-up: the dashboard's "Hubungkan sesi Recopos" modal
  replaces the local helper for renewing the session.)

## Edge cache / <1s loading — 17 Dec 2026

- `lib/edge-cache.ts`: Cloudflare Cache API (shared per colo) + isolate memory fallback.
  Diagnostics confirmed `caches.default` available and round-trip works in the Worker.
- Dashboard: 60s edge cache + 20s memory. Measured **~0.8-1.0s** (was 2.2-3.5s first,
  5-6.7s originally) across requests/isolates.
- POS: static master data cached via `cachedRows` (categories/menu 20s, accounts 120s,
  inventory 60s, settings 15s, floor layout 30s, staff 30s, loyalty 120s) + today's stat
  10s; live tables/open orders/open-tab lines and sales history stay uncached so floor
  and actions stay correct. POS page still **~2.0-2.2s** (auth + live floor/history
  queries + DB region); tab switches remain ~70ms and add-item ~60ms.
  (Tried caching history rows too; cached dates arrive as strings and broke
  createdAt.toISOString, so it was reverted.)
- Getting POS *first load* under 1s needs a DB closer to the Worker (Supabase Singapore /
  read replica) or lazy client-side floor fetching — not done yet.


## Recopos sync button — fast refresh + auto-login note — 17 Dec 2026

- Fast "nothing new" path: `POST /api/recopos/sync` accepts `{checkOnly:true, day}`; it fetches
  only the Recopos order list for the day, checks the `HIS-R-<receipt>` numbers against Nalara
  in one `IN (...)` query, and returns `{upToDate:true,newCount:0}` without touching order
  details/menu mapping. Import path now prefetches existing receipt numbers for the slice
  (one query) instead of one DB check per order, and fetches details only for new receipts.
- Button: uses cached status (30s), does the fast check first, skips days already complete;
  a "nothing new" result is cached client-side for 12s so repeat clicks skip the network.
  Measured: click 1 (check) ~2.7s, clicks 2/3 within 12s ~0.4s (was ~10.7s every click).
- Recopos login: requires phone + PIN + image captcha (`/admin/captchaImage` + `/admin/typeLogin`,
  `rememberMe:true`); no OTP/SMS step, no refresh token in the response, token has no JWT
  `exp` and was observed to last ~12h. Full server auto-login would need captcha solving;
  not implemented (credentials must not be shared in chat; recommend asking Recopos for API
  credentials/long-lived token). Current flow: token saved server-side after a manual login;
  when it expires the button reports "Sesi Recopos berakhir — login ulang…" and one local
  login refreshes it.


## Recopos sync session connect — 18 Dec 2026

- Reported: "Sinkronkan Recopos" still failed even after logging into Recopos in another
  browser tab.
- Root cause: Recopos auth is the `Admin-Token` cookie on `s.recopos.com`. Cookies/storage
  are per-origin, so a login in another tab never reaches Nalara's server. The button only
  used `recopos_sync_state.session_token`, which was refreshed exclusively by the local
  backfill script (`x-recopos-token`) — after that token expired/was missing, the button
  could not sync. The route also returned HTTP 502 for Recopos 401s, so the UI could not
  distinguish an expired session from an upstream failure.
- New **"Hubungkan sesi Recopos"** modal on the owner dashboard (opens automatically when
  the stored session is missing/expired): log in at `s.recopos.com`, copy the
  `Admin-Token` cookie value (F12 → Application → Cookies → s.recopos.com), paste it, and
  press "Simpan & sinkronkan". The value is verified with one lightweight Recopos order-list
  call before replacing the stored session; input accepts a raw token, `Admin-Token=...`,
  a `Cookie:` header fragment, `Bearer ...`, or a URL-encoded cookie value. "Putuskan sesi
  tersimpan" clears the saved token. The token never reaches the browser back or logs.
- New owner-only/script-token endpoint `POST/DELETE /api/recopos/session`
  (`apps/pos/src/app/api/recopos/session/route.ts`) handles connect/clear; scoped to
  `RECOPOS_SYNC_EMAIL` like the sync route.
- Recopos client extracted to `apps/pos/src/lib/recopos-client.ts`; session-state, target
  lookup and owner auth extracted to `apps/pos/src/lib/recopos-sync-state.ts`. Recopos
  auth failures (HTTP 401/403 or `{code:401}` even inside an HTTP 200 body) are now
  classified as session expiry. `/api/recopos/sync` returns HTTP 401 with
  `code: RECOPOS_SESSION_EXPIRED` (and aborts mid-import) instead of a generic 502, so the
  button opens the connect modal with the right message.
- After a successful import the route bumps an edge-cache dashboard version
  (`invalidateDashboardCache`) so `router.refresh()` shows the new data immediately instead
  of waiting out the 60s edge cache.
- Verified: POS typecheck, ESLint on changed files, and `npm run test -w apps/pos`
  (40 tests, including new `recopos-client.test.ts` for token normalization and 401
  classification). Local `DATABASE_URL` rejected authentication, so the production DB and
  a live Recopos token round-trip were not re-verified from this machine.
- Deployed 18 Dec 2026 to Worker `nalara-finansial-pos` in the Nalara account
  (`cb3555b0700f22bef02425a82d792943`), version `feea61fa-6051-4d63-bb1d-adbdfae9c6cc`.
  Production verification: `GET /api/recopos/session` -> 405 (route exists),
  unauthenticated `POST`/`DELETE` -> 403, `/login` -> 200; all Worker secrets
  (`DATABASE_URL`, `AUTH_SECRET`, `NEXTAUTH_SECRET`, `AUTH_URL`, `NEXTAUTH_URL`,
  `NEXT_PUBLIC_APP_URL`, `RECOPOS_SYNC_TOKEN`) intact. The owner still has to paste the
  current Recopos `Admin-Token` once from the dashboard.
- Frequency unchanged: manual button only.


## Data-path & database performance pass — 18 Dec 2026

- Goal: reduce loading time while operating POS, especially the owner dashboard.
- Dashboard cold path reduced from **17 Supabase queries (15 in 3 waves + a 2-query
  sequential second batch)** to **9 queries in one parallel batch** (2 connection waves at
  `max: 5`):
  - totals, per-day, per-payment-method and per-hour are one `GROUPING SETS` SQL query;
    native totals use conditional aggregates over the same rows (no separate query).
  - top items + category mix come from one `pos_order_lines` breakdown grouped by
    description/category and aggregated in memory.
  - low stock + stock summary come from one active-items query.
  - open shift + total shift count come from one `pos_shifts` aggregate.
  - imported total + monthly history come from one grouped-by-month query; imported top
    items moved into the same batch; the COGS query is skipped for `source=imported`.
- Dashboard cache is now **stale-while-revalidate**: fresh for 20s, then served immediately
  from memory/edge (up to 5 minutes old) while one background refresh runs via
  `waitUntil`; the edge envelope keeps a 15-minute TTL. A `dashboard:v2:` key avoids old
  raw cache entries. Recopos sync still bumps the cache version so a sync shows new data
  immediately.
- Active outlets are cached for 30s in `lib/outlets.ts` on every POS page and invalidated
  by the POS outlet create/update/kiosk-link actions. This removes a **sequential DB round
  trip from every page navigation** (including cache-hit dashboard loads).
- The POS shell no longer prefetches every sidebar target. It was firing ~8 full page-data
  prefetches (and their DB queries/connections) on every mount; now it only warms the
  dashboard, and same-page tab links (client-side switches) trigger no server prefetch.
  The `clientTab` effect was also replaced with URL-bound derived state (one less render).
- Other data-path cleanup:
  - `getDaySummary` runs its order/COGS/stock-take aggregates in one parallel batch and
    sums in SQL instead of streaming order rows.
  - `getMarginReport` loads sold items, recipes and stock costs in one parallel batch.
  - `getStockVarianceReport` and `getReceivingReport` fetch the take/receipt header and
    lines in one joined query instead of two sequential queries.
  - Shift page loads open/closed shifts in parallel and aggregates the shift order summary
    in SQL; kitchen page loads its table names alongside ticket rows; inventory page no
    longer loads every stock-receipt line row (grouped count query).
- Database: migration `0030_friendly_dark_phoenix.sql` adds 13 read-path indexes
  (partial native/imported/open/history indexes on `pos_orders`, open/history on
  `pos_shifts`, COGS/list on `inventory_movements`, warehouse on `inventory_stock`,
  list/report indexes on `pos_stock_receipts`/`pos_stock_takes`, report on
  `pos_day_closes`). Request-scoped pool `idle_timeout` reduced 20s -> 5s so Supabase
  pooler slots are released sooner after a response.
- Verified locally: POS typecheck, ESLint on changed files (0 errors), `npm run test -w
  apps/pos` (40 tests), `npm run build -w apps/pos`, and a throwaway PGlite Postgres
  harness exercising the new grouping-sets/filtered-aggregate SQL and the 0030 DDL.
- Index migration applied to production 18 Dec 2026 via a short-lived, fixed-SQL
  maintenance route protected by a one-time secret; it applied all 13 indexes, the
  secret was deleted immediately, and the route was removed from the next build
  (`/api/internal/db-indexes` -> 404). Clean final deployment: Worker
  `nalara-finansial-pos`, version `d61e5806-faa9-457d-921f-83905ec99787`.
  Production verification: `/dashboard` -> 200, `/login` -> 200, `/api/recopos/session`
  -> 405 (GET) / 403 (unauthenticated POST), `/api/recopos/sync` -> 403, all Worker
  secrets intact.
- Freshness trade-off: dashboard numbers can be up to 5 minutes stale only while a
  background refresh is failing or in progress; normally the next request after the 20s
  fresh window gets the refreshed snapshot.


## Dashboard grouped-query hotfix — 18 Dec 2026

- Reported: owner dashboard rendered Next.js "This page couldn't load / A server error
  occurred" for `/dashboard?outlet=2&days=7&src=all`.
- Worker logs showed the new `GROUPING SETS` order aggregate (`loadOrderAggregates`) failing
  inside Drizzle's `db.execute()` with the raw `Date` parameter.
- Root cause: `drizzle-orm/postgres-js` replaces postgres.js's timestamptz
  parser/serializer with an identity function (`driver.js`), so a raw `Date` passed to
  `db.execute(sql`... ${date}`)` is never converted to a string. postgres.js then hands the
  Date to `Buffer.byteLength` and throws:
  `TypeError [ERR_INVALID_ARG_TYPE]: The "string" argument must be of type string or an
  instance of Buffer or ArrayBuffer. Received an instance of Date`.
  Drizzle's typed column queries encode Dates themselves, so they were unaffected.
- Fix: `loadOrderAggregates` now passes `start.toISOString()` into the raw SQL; a comment
  in `dashboard-data.ts` documents the Drizzle driver quirk. Reproduced and verified with
  a local PGlite Postgres-wire server through the exact Drizzle `db.execute` path: Date
  throws with the same cause, ISO string succeeds.
- Deployed `49a1582b-23f0-42df-bafe-0f16f40d26e9`. Production tail after the owner reload:
  `GET /dashboard` -> 200 with no error logs; owner confirmed the dashboard loads.
- The dashboard keeps the 9-query/2-wave cold path and stale-while-revalidate cache from
  the performance pass.
- Prevention (same day): `packages/db/src/client.ts` now restores string-producing
  serializers for the scalar date/time OIDs after Drizzle initializes the postgres.js
  client (Drizzle replaces them with identity functions). Any raw date parameter passed
  through `db.execute()` now serializes correctly, while typed Drizzle columns continue to
  pass their already-encoded strings through unchanged. The helper lives in
  `packages/db/src/serializers.ts`; regression test `packages/db/src/serializers.test.ts`.
- Verified prevention locally with a PGlite Postgres-wire server: raw Date in
  `db.execute` now succeeds, raw ISO still succeeds, and a normal typed Drizzle query with
  a Date filter still returns the expected rows. Full workspace test suite: 136 tests pass.
- Deployed guard version `01113c0f-315f-4fae-94b3-5c33b02334aa`; production tail after the
  reload showed dashboard events with outcome `ok`, zero error-level logs, and the owner
  confirmed the dashboard loads.
