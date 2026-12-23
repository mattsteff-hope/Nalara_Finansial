# Signature Nalara — ERP operational UI/UX

**Status: 22 December 2026 — implemented for ERP; verification below.**

This pass covers the founder-chosen **D (Signature Nalara)** and **E (One Flow
Pilot)** directions. It does not change POS or the public marketing pages'
structure.

## D — Signature Nalara foundation

- **Atmosphere:** a soft radial canvas, layered paper-like cards, the new
  Nalara Brand Book Edition 01 palette, and a rounded workspace sheet.
- **Shell:** the desktop sidebar carries a calm gradient, the active item has a
  jade inset ring, the top bar is translucent and sticky, and route changes
  enter with a short fade. The global ERP card primitive now uses the same
  layered surface; this is scoped to `.workspace-sheet` so other apps are
  untouched.
- **Dashboard:** the hub is now an operations desk rather than a flat grid:
  - a greeting/date hero with direct **Record a journal** and **Set a budget**
    actions;
  - four at-a-glance KPIs (net income, remaining annual budget, open invoices
    and posted journals);
  - a six-month **bookkeeping rhythm** bar chart computed from posted journals;
  - an **On your radar** list for overdue/open invoices and unfinished setup;
  - recent journals that open a right-side detail sheet;
  - a compact workspace-switcher panel for the existing modules.
- **Contextual sheets:** a shared `SideDrawer` (document-portal, backdrop,
  Escape, body scroll lock, focusable close) is used instead of page jumps.
  It is portaled to `document.body` so the sticky top bar cannot sit on top of
  it inside animated workspaces.
- **Motion and loading:** `nalara-rise`, staggered cards, bar-grow, drawer
  slide/fade and shimmer keyframes; all are disabled under
  `prefers-reduced-motion`. `app/dashboard/loading.tsx` provides a skeleton
  fallback for dashboard routes.
- **Page header:** eyebrow accent rule and a slightly larger heading scale;
  all existing page descriptions/actions remain in place.

## E — Journal entry pilot

The server contract is unchanged: the composer still submits the parallel
`lineAccountId`, `lineDirection`, `lineAmount`, `lineMemo`, `entryDate` and
`memo` fields to `createJournalEntryAction`; `postJournalEntry()` remains the
authoritative balance/audit boundary.

### Guided composer

- **01 · Transaction** — date and memo first.
- **02 · Journal lines** — each line is a two-tier card:
  - a searchable account combobox (`JournalAccountPicker`) grouped by account
    type, filtering code/name in English and Indonesian, with keyboard
    arrow/Enter/Escape handling (and a hidden input preserving the form
    contract);
  - a Debit/Credit segmented toggle, large Rp amount input with `inputMode`,
    optional line memo and delete;
  - **Add line** chooses the lighter side automatically so the next amount
    closes the gap.
- **03 · Review & post** — a sticky review card shows debit, credit, live
  difference and a plain-language balance message. `Tinjau jurnal` opens a
  side sheet with date/memo, account lines and totals; nothing is posted until
  its `Posting jurnal` button (associated with the original form via `form=`)
  confirms.
- **Quick guide** opens a second sheet with a short debit/credit explanation.
- Client validation catches incomplete rows and an unbalanced journal before
  review. Server errors still surface in the form and the review sheet.
- A successful post resets rows/date/memo and shows the existing success copy.

### Journal list

- The table is now a stack of compact entry cards with date tile, source,
  voided badge, account summary and amount.
- Search across memo, id, account code/name and line memo; status filters
  **All / Posted / Voided**; a result count and a reset action.
- **Saved views** (name, search, status filter only — never company data) are
  stored per browser in `localStorage` under `nalara.journal-list.views.v1`.
- A detail side sheet shows full lines and totals; the existing approved
  void/reversing action is available there. After voiding the sheet reflects
  the updated voided entry, and the reversing entry remains visible in the
  list.
- At medium widths the accounting section nav stacks above content; the journal
  composer summary stacks below the form until 2xl, so account names and
  amounts are not squeezed.

## Verification

- `node node_modules/vitest/vitest.mjs run` — all tests pass, including a
  composer-contract regression test that guards the required form field names
  and the external review submit button association.
- ERP `tsc --noEmit`, ESLint for changed source files and `next build` pass.
- Local Postgres throwaway workspace (54 default accounts, two teammates, 20
  balanced journals across six months) was opened in headless Chromium at
  1440px:
  - dashboard light and dark screenshots reviewed;
  - account picker search (`kas`, `4101`) selected accounts;
  - a balanced two-line journal was posted through the review sheet and
    appeared in the list/count;
  - its detail sheet opened, the void action posted a reversing entry and the
    voided badge updated;
  - saved-view chip survived a reload and the guide sheet closed cleanly after
    moving the sheet to a portal.
- Throwaway DB/server were removed after verification; no production data was
  used for the visual test.

## Continuation — invoice composer and invoice list

The signature pattern was extended to the next high-frequency accounting
flow, **Faktur / Invoices**, without changing its server contract:

- **Guided composer:** step 01 collects customer, issue/due dates, currency
  (with rate date for foreign currency) and memo; step 02 collects invoice
  lines with description, quantity, currency-aware unit price and revenue
  account, plus the existing optional inventory item/warehouse path; step 03
  shows subtotal, PPN (with editable rate) and total. A review side sheet opens
  before issuing and the actual `Terbitkan faktur` button is associated with
  the form through its `form` attribute.
- Client validation blocks an incomplete review; the server action still owns
  all accounting, PPN, currency and inventory validation (unchanged).
- **Invoice list:** search across invoice number/customer/memo/lines, quick
  status filters (All, Open, Overdue, Paid, Voided), result count, and saved
  views in localStorage key `nalara.invoice-list.views.v1`. Existing per-card
  expandable payment/Qris/e-Faktur/PDF/stamp-duty/attachment controls remain
  intact.
- **Accounting section memory:** selecting a section writes its key to the URL
  hash (for example `#invoices`); on reload the accounting nav restores that
  leaf and its open group, so saved views and the current workspace stay put.
- Browser verification on the throwaway workspace created an invoice for
  `PT Sinar Nusantara` with one line, PPN 11% and a total of Rp2.775.000,
  confirmed it through the review sheet, saw the success notice and invoice
  card, filtered to it, saved a view, reloaded on `#invoices`, reapplied the
  view, and checked the Paid-empty / Overdue filters.

## New Nalara brand identity applied — Edition 01

The new brand direction is the warm **Composed Paper** system used by the
current POS identity: **Paper, Ink, Clay, Jade and Sand**, with **Fraunces**
for display and **Manrope** for interface copy, and the new N mark (ink field,
paper N, clay dot).

- **ERP tokens:** `:root`, `.dark` and `.data-dense` now map to Paper
  `#f5eee3`, Ink `#1c1915`, Chalk `#fffdf8`, Clay `#b24a2f`, Jade `#2e5b4e`,
  Sand `#efe6d8`, with warm dark surfaces. Status, chart and brand aliases
  follow the same palette. Clay is the primary action, Jade is success/accent.
- **Typography:** added self-hosted Fraunces and Manrope to the ERP; `font-heading`
  maps to Fraunces and the body/UI font to Manrope. Instrument Serif remains for
  the marketing story layer.
- **Mark:** ERP `CompassMark`/`CompassLogo` now use the new N app mark and a
  Fraunces lowercase `nalara` wordmark with a Manrope `FINANSIAL` descriptor.
  The ERP favicon is the new PNG mark. The mark flows through the shell, auth,
  `/erp` landing and pricing page.
- **Signature surfaces:** the dashboard hero now has the four-column paper rule
  grid, geometric clay/jade/gold markers, a Fraunces greeting with the name in
  clay, and warm directional gradients; cards, drawers, journal composer and
  invoice composer inherit the new tokens and typography.
- **Auth shell:** updated its literal dark panel and light ledger-preview token
  objects to the same Paper/Ink/Clay/Jade palette; footer copy now says
  **Edition 01** instead of The Ledger Edition.
- Verified in local Chromium at 1440px and 390px: login, dashboard light/dark,
  journal composer, invoice composer, `/erp` landing and `/pricing`. No body
  mojibake or horizontal overflow. The apex `/` marketing page keeps its
  separate blue/red Signal story palette for now.

## Simpler paths — quick create and first-run flow

- **Global `Buat` menu** in the shell topbar: opens a keyboard-accessible
  menu with `Jurnal baru`, `Faktur baru`, `Tagihan baru` and `Anggaran
  perusahaan`. It closes on action, outside click or Escape and is icon-only
  on narrow screens. Each accounting action deep-links to the right tab
  (`#entries`, `#invoices`, `#bills`), so the destination opens directly on
  the composer instead of the list or journal.
- **Dashboard** now has a `Buat faktur` shortcut beside `Catat jurnal` and
  `Atur anggaran`. The setup checklist's `Terbitkan faktur pertama Anda`
  step now also opens `#invoices` rather than the default journal tab.
- **First customer/vendor:** the Pelanggan/Pemasok panel starts open when its
  list is empty. Enter a customer and submit; the invoice composer appears
  once the customer exists, with no extra panel click required.
- **Same-page deep links:** Next's hash link appended fragments when already
  on Accounting (`#invoices#entries`). Quick actions now replace the URL
  cleanly and dispatch `hashchange`; the accounting nav listens to that event
  and switches the active tab and open group. Verified Faktur -> Jurnal ->
  Tagihan -> Faktur without a reload, plus from the dashboard shortcut.

## Auto-collapsing workspace sidebar (NetSuite-style rail)

- On desktop (`lg+`), the workspace sidebar now opens as a **68px icon rail**
  instead of permanently taking 252px. Section labels collapse to accessible
  screen-reader text and thin dividers; links keep their icons, tooltips and
  active state. The footer workspace card becomes a compact workspace mark.
- Hovering or reaching the rail with keyboard focus expands it to **252px as
  an overlay** with a soft edge shadow, so the workspace does not jump while
  peeking. The content column remains at 68px while peeking.
- Moving the pointer away closes the peek after a short 140ms grace period.
  A mouse click on a destination schedules the same close, so the sidebar is
  out of the way after navigating. Focused keyboard navigation keeps it open
  while focus remains inside and collapses it once focus leaves.
- The top-bar navigation button (now visible at every width) toggles a
  **pinned** state on desktop: pinned opens the sidebar at 252px and shifts
  content to match, persisting in localStorage under
  `nalara.workspace-sidebar.pinned.v1`. Clicking again returns to the rail.
  On mobile the same button still opens the existing 280px modal drawer.
- Escape closes a transient hover/focus peek but leaves a pinned sidebar
  open. The accounting hash sync and quick-create menu are unchanged.
- Browser verified at 1440px: default 68 -> hover 252 -> leave 68; click
  Akuntansi navigates and returns to 68; pin 252 with 252 padding persists
  across reload and unpins back to 68; Tab focus expands and closes on leaving.
  At 390px the drawer opens and both states have zero horizontal overflow.

## Simple journal mode — routine transactions without debit/credit decisions

- The journal composer now defaults to **Sederhana / Simple** with an
  **Akuntan / Accountant** toggle. The manual mode is the previous full
  multi-line debit/credit editor and is unchanged.
- Simple mode asks what happened, takes **one amount**, and automatically
  posts equal debit and credit lines. The amount writes both hidden
  `lineAmount` values; account ids, directions and memos remain aligned with
  the existing `createJournalEntryAction` contract and server-side balance
  validation. No schema or action changes were needed.
- Six optional presets are built from the company's own chart of accounts
  (matched by account type, name and standard codes, and only shown when the
  needed accounts exist): receive a customer payment, receive sales/service
  income, add owner capital, pay rent, pay utilities, buy office supplies.
  Each card shows the actual account pair it will use. Selecting one fills
  both accounts and offers a localized memo when the memo is still empty or
  is the previous auto suggestion; a custom memo is preserved.
- `Ubah akun` opens the two searchable account pickers with plain labels
  (Money goes into / Source of funds for incoming money; Used for / Paid
  from for outgoing money), and `Selesai ubah akun` collapses them while
  leaving the hidden form fields submitted. Without a preset, the summary
  uses Destination account / Source account labels.
- **Recent pairs:** the workspace aggregates posted, non-reversal two-line
  journals in the loaded fiscal year, ranks the most-used account pairs and
  passes up to eight to the form. The form hides pairs already represented
  by a preset, shows up to three with a usage count, and selects one with
  its latest memo (still editable) and an editable amount.
- **Safe mode switch:** switching manual -> simple is allowed only when the
  manual editor has exactly two lines, one debit and one credit, with equal
  amounts. Otherwise a warning explains what to adjust and the form stays in
  Accountant mode. A simple-mode preset/account edit can be reviewed in the
  same sheet before posting, and a successful post resets to Simple.
- Browser verified in the seeded preview: selected **Bayar sewa**
  (Beban Sewa -> Bank), entered Rp1.500.000, checked plain labels and two
  visible account pickers, reviewed and posted (success notice, form reset,
  still in Simple). Then selected the recent **Persediaan -> Utang Usaha**
  pair (2x used, latest memo prefilled), posted Rp1.000.000, and verified
  the manual-mode guard after adding an extra line. 189 tests, tsc, ESLint
  and production build pass.

## Faster invoice completion — defaults, suggestions and inline customers

- **Useful defaults:** a fresh invoice now starts with a due date 14 days
  after the issue date. The due-date field has quick **7 / 14 / 30 hari**
  chips; choosing one sets the due date, changing the issue date shifts a
  term-based due date automatically, and editing the due date directly marks
  it as a custom date. The payment term is carried to the next invoice.
- **Remembered defaults:** a successful issue writes the browser-local
  `nalara.invoice-form.defaults.v1` record containing payment term days,
  currency, whether PPN is included, PPN rate and the first used revenue
  account. The next form load and the post-issue reset use those values;
  unavailable revenue accounts and invalid stored values are ignored. New
  blank rows also inherit the saved revenue account if `Tambah baris` is used.
- **Product/service suggestions:** invoice history is read into up to 40
  distinct suggestions (deduplicated by description, currency, unit price,
  revenue account, item and warehouse; voided invoices are excluded). The
  form shows up to 8 for the current currency with description, price and
  usage count; a stock line also gets a **Stok** badge. Clicking one fills
  the first blank line or appends a new line with description, last
  quantity, unit price, revenue account and — when valid — the inventory
  checkbox, item and warehouse. Everything remains editable before review.
- **Inline `Pelanggan baru`:** the customer label row opens a small side
  drawer (name, email, phone, notes, optional NPWP/NIK) using the existing
  `createCustomerAction`. The action now returns `createdCustomerId`; the
  invoice form adds an optimistic option, auto-selects the new customer and
  calls `router.refresh()` to sync the server list. The old no-customer early
  return was removed, so the quick-add path works even for a first customer.
- **Suggestion data:** invoice line rows expose `revenueAccountId`, `itemId`
  and `warehouseId` so suggestions can faithfully recreate the account and
  optional inventory path without changing any posting contract.
- Browser verified: default due 05 Jan 2027 -> changing issue date shifts it
  by one day -> **30 hari** sets 21 Jan 2027; stock suggestion sets the item,
  warehouse and stock checkbox; two suggestions produce Rp3.700.000 subtotal
  + Rp407.000 PPN = Rp4.107.000; inline customer `Toko Uji Coba` was created
  and auto-selected; review + issue succeeded; after reload the 30-day term,
  PPN enabled, 11% rate and revenue account 4101 were remembered. 189 tests,
  tsc, ESLint and production build pass.

## Draft safety, leave guard and post-issue next actions

- **Autosaved drafts:** invoice and journal forms persist their working state to
  browser storage after a 600ms debounce. The invoice record lives at
  `nalara.invoice-draft.v1` and contains the line array, customer id/name,
  dates, payment term, currency, rate date, memo, PPN settings, derived total
  and saved time. The journal record at `nalara.journal-draft.v1` contains the
  rows, date, memo, Simple/Accountant mode, selected template/pair and total.
  Drafts are restored when the form mounts; malformed/unknown-shape records
  are ignored, inactive accounts and other stale references are cleared.
- A restored/edited form shows a slim banner: **Draft restored** or **This
  draft saves automatically in this browser**, with **Discard draft**. Discard
  asks for confirmation, clears the stored draft and resets the clean form.
  A successful post also clears the draft, restores the clean baseline and
  stops the autosave effect. Restored row keys are re-sequenced to avoid key
  collisions with newly added rows.
- **Leave warning:** a shared `useDraftLeaveGuard` hook installs a native
  `beforeunload` guard and a capture-phase link-click guard while the draft
  is dirty. Reload/close and same-origin link navigation ask before leaving;
  cancel stays on the form. Pointer/router navigation that cannot be
  intercepted still keeps the autosaved draft. The warning is Indonesian /
  English via new `draft.*` keys.
- **Dashboard recent drafts:** a client `RecentDrafts` card reads both draft
  keys on mount, window focus and cross-tab storage events. It shows the
  draft kind, customer/memo, total when present, and saved time, with a
  **Continue** link to the right accounting tab. Draft links use clean full
  navigation; the accounting hash listener now accepts the last hash segment
  so an appended duplicate fragment can never leave the wrong tab active.
- **After issuing an invoice:** `createInvoiceAction` now returns the created
  invoice id and number with its success state. The success panel offers
  **Lihat faktur**, **Catat pembayaran** and **Buat lagi**. View opens and
  scrolls to the new invoice card in the list below (clearing list filters so
  it is visible); payment does the same and focuses the invoice's payment
  amount field; create-another dismisses the panel, resets and focuses the
  customer selector. The panel scrolls into view after posting.
- Browser verified end to end: invoice draft autosaved with customer, memo,
  line and price; same-origin leave confirm dismissed and stayed; reload
  accepted and restored all fields; dashboard recent-draft card resumed the
  invoice draft; discard cleared storage; posting succeeded, draft cleared,
  next actions appeared, **Lihat faktur** expanded the new invoice card and
  **Catat pembayaran** focused its new `pay-amount-*` field; **Buat lagi**
  dismissed the panel and focused the customer. Journal autosave/restored
  Simple preset + amount + memo, then posting cleared both the draft and
  banner. 189 tests, TypeScript, ESLint and production build pass.

## Collecting payments from the invoice list

- Every open invoice (`Unpaid` / `PartiallyPaid`, including overdue) now has
  top-level row actions beside the summary: **Catat pembayaran**, **Tandai
  lunas**, **Kirim pengingat** and the existing **Batalkan** where permitted.
  Clicking **Catat pembayaran** opens a focused payment form directly under
  the invoice header, without expanding the full invoice detail.
- Quick payment reuses `PaymentForm` and `recordInvoicePaymentAction` with
  the same fields and ledger posting. **Tandai lunas** opens the same small
  form with the remaining balance prefilled and the first deposit account
  available for confirmation; nothing posts until the user submits it.
  Quick forms use `pay-quick-*` field ids so they can coexist with the
  detailed form's `pay-*` ids. Partial and full payments revalidate the list;
  a paid invoice hides its payment actions and no longer shows `Sisa Rp 0`.
- **Row reminder:** `sendInvoiceReminderAction` takes one or more invoice ids,
  requires accounting-write access and company ownership, checks open status
  and a valid customer email, rebuilds the invoice PDF, and sends it through
  the existing Resend/PDF pipeline with a localized reminder message. Each
  send writes an `Invoice reminder sent` audit row. Customers without a valid
  email disable the row button (with a tooltip) and are skipped by the server.
- **Overdue bulk reminder:** when any invoice is overdue, a warning bar above
  the list shows the count and a **Kirim pengingat ke semua** action. It asks
  for confirmation, sends only the skipped/eligible processing through the
  same server action, and reports sent and skipped counts. The count and
  action update after a payment marks an invoice paid.
- **Detail controls stay:** clicking the invoice summary still expands the
  original lines, payment history/form, QRIS, e-Faktur, PDF, stamp-duty and
  attachments panels. The quick actions are additive, not replacements.
- Browser verified: partial payment Rp500.000 on the Rp2.000.000 PT Sinar
  Nusantara invoice -> Sisa Rp1.500.000; **Tandai lunas** prefilled
  1.500.000 and then showed Lunas with no payment actions; overdue count went
  from 3 to 2; no-email row reminder was disabled; bulk confirm/cancel and
  accept worked. With Resend mocked locally (no real email sent), single and
  bulk reminder results showed sent 1 and skipped 1, with the Invoice PDF
  attachment logged for `hello@bumi.example`. The same flows produced zero
  horizontal overflow at 390px. 189 tests, TypeScript, ESLint and production
  build pass.

## Ctrl/Cmd+K command palette — actions and records

- The topbar search and keyboard shortcut now open one **command palette**
  combining quick actions, pages, invoice search and customer search. The
  placeholder and dialog label are updated through new
  `shell.quickFind.placeholderAll` / `titleAll` keys.
- **Quick actions** appear first with the **Buat cepat** section label:
  `Catat jurnal`, `Buat faktur` and `Tagihan baru`. They deep-link to the
  matching accounting composer (`#entries`, `#invoices`, `#bills`). Palette
  entries with query/hash use clean full navigation to avoid Next's
  same-route hash duplication.
- **Live record search:** typing 2+ characters triggers a 240ms-debounced
  server action, `searchPaletteRecords`, that requires a session and scopes
  both queries to the signed-in user's company. Invoice results match
  invoice number or customer name (newest first, up to 5); customer results
  match active customers by name, email or phone (up to 5). Results show an
  amount (IDR ledger value) and due date for invoices, and email for
  customers. A searching status and a dedicated no-records empty message are
  shown.
- **Keyboard model:** actions, pages and server records form one list. Arrow
  up/down cycles through all of them (highlighting the last item safely if
  the list shrinks); Enter opens the active entry; query changes reset the
  active row; mouse hover still selects a row. Stale server responses are
  ignored via a request sequence counter.
- **Deep links:** invoice results navigate to
  `/dashboard/accounting?invoice=ID#invoices`; `InvoicesView` reads the
  search param, opens and scrolls to that invoice card. Customer results
  navigate to `/dashboard/accounting?customer=NAME#invoices`; `InvoicesTable`
  starts with the customer name in its search box, filtering the list to
  their invoices.
- Browser verified: Ctrl+K on the dashboard showed `Catat jurnal`, `Buat
  faktur`, `Tagihan baru`, then pages; ArrowDown + Enter opened the invoice
  composer. Typing `Bumi` showed `INV-000002 · CV Bumi Lestari` and customer
  `CV Bumi Lestari` (email hint); Enter on the invoice opened
  `?invoice=2#invoices` with its card and payment form visible. From the
  dashboard, ArrowDown + Enter on the customer result opened
  `?customer=CV Bumi Lestari#invoices` with the search box populated and one
  of two invoices shown. `INV-000001` search opened invoice 1; a no-match
  query showed the dedicated empty message. The palette fit at 390px with no
  horizontal overflow. 189 tests, TypeScript, ESLint and production build
  pass.

## Helpful invoice and journal validation

- Both guided composers now derive field-specific error lists while typing
  rather than showing only one generic message at the bottom. After an
  invalid **Tinjau faktur** / **Tinjau jurnal**, a `role="alert"` summary
  appears at the top of the form and scrolls into view. Every item is a link
  that scrolls to and focuses the exact field by id. The summary stays visible
  and recomputes as fields are corrected; it disappears when no errors remain.
- **Invoice field checks:** customer selection, issue date, due date, a due
  date before the issue date, at least one effective line, line description,
  positive whole quantity, positive unit price, revenue account, inventory
  item and warehouse when selling inventory, and a valid PPN rate (0-100)
  when PPN is included. Invalid fields receive a destructive border/ring and
  `aria-invalid`; line fields use stable `invoice-line-<key>-*` ids.
- **Invoice hints beside the fields:** due date explains that it is shown on
  the invoice and drives overdue status; the PPN control explains that PPN is
  calculated from the subtotal at that rate; foreign currency explains that
  line prices stay in the chosen currency while IDR totals use the rate
  effective on the selected rate date. Existing rate-date guidance remains.
- **Journal field checks:** journal date, description, positive amount on
  each line, account on each line (with the simple-mode destination/source
  labels), and a balanced journal. The unbalanced message states debit,
  credit and the exact difference (e.g. Rp90.000 vs Rp100.000 differ by
  Rp10.000) and links to the first amount field. Simple-mode missing-account
  links open the hidden account pickers and then focus the exact picker;
  collapsed account cards also show the destructive border. The account
  picker accepts an `invalid` prop for its border/ring and no unsupported
  ARIA is placed on the button.
- Browser verified: empty invoice review listed customer and no-line errors;
  after selecting the customer the summary stayed live; entering a line
  without price/account showed both exact line errors and only those inputs
  had `aria-invalid`; clicking the account link focused
  `invoice-line-1-revenueAccountId`; fixing fields cleared the summary.
  Invoice due-date, PPN and foreign-rate helpers were all rendered. Clearing
  PPN rate or due date produced their specific links and focused
  `ppnRatePercent` / `dueDate`; with valid fields the review drawer opened.
  Empty journal review listed memo, amount, destination account and source
  account; its account link revealed the picker and focused
  `journal-account-3`; choosing a preset and filling the amount cleared the
  summary. In accountant mode, changing the debit from 100000 to 90000 showed
  the Rp10.000 imbalance and focused `journal-amount-3`; restoring balance
  cleared the summary and opened the review drawer. 189 tests, TypeScript,
  ESLint and production build pass.

## Sidebar rail refinements

- **One-time hover hint:** on desktop, an unpinned sidebar that has not shown
  the hint before gets a small coachmark beside the rail explaining that
  hovering reveals labels. It is hidden on mobile, has a **Mengerti / Got it**
  button, and is dismissed when the user hovers/focuses the sidebar or toggles
  it. The preference is persisted in
  `nalara.workspace-sidebar.hover-hint-seen.v1`; once shown it does not return
  after reload. If the sidebar is already pinned or the hint has been seen,
  it is skipped.
- **Custom rail tooltips:** native `title` attributes on rail links and the
  workspace avatar are gone. Hovering a rail icon updates a fixed,
  high-contrast tooltip (`role="tooltip"`) positioned 10px beyond the 68px rail,
  showing the same label text that is available to screen readers. Leaving,
  scrolling the nav, pressing Escape or opening the command palette clears it.
- **Hover intent:** the rail now waits about 260ms before expanding to 252px,
  so the tooltip is readable before the overlay opens; the tooltip then
  unmounts as the full labels appear. Focus-visible expansion and the existing
  140ms close delay are retained. The pin/unpin controls and collapsed/expanded
  width state are still the existing `nalara.workspace-sidebar.pinned.v1`.
- **Pin control inside the sidebar:** the expanded sidebar footer has a
  full-width **Sematkan sidebar / Pin sidebar** button (with Pin icon), changing
  to **Lepas sematan sidebar / Unpin sidebar** and `aria-pressed="true"` while
  pinned. Unpinning from inside the footer keeps the sidebar hover-expanded
  until the pointer leaves, then it collapses. The topbar toggle remains
  available. The mobile drawer deliberately has no pin control.
- **Recent shortcuts:** successful navigation to a known internal sidebar
  route records its href in `nalara.workspace-sidebar.recent.v1` (most recent
  first, unique, max 4). Recents hydrate from storage, filter to routes still
  available to the current user, and render as links with their icons above
  all sidebar sections under **Terbaru / Recent**. The active route is marked
  with `aria-current`; clicking a recent shortcut navigates and moves it to
  the front. The block is hidden when collapsed and shown in both the desktop
  expanded sidebar and the mobile drawer.
- Browser verified: first desktop load at `/dashboard` showed the hint and
  persisted the seen flag plus `recent=["/dashboard"]`; the rail was 68px.
  Hovering Accounting showed the custom `Akuntansi` tooltip at 68px, then
  expanded to 252px and removed it. `title` was `null`. Clicking **Sematkan
  sidebar** set `aria-pressed=true`, survived reload at 252px, and no hint
  reappeared. Navigating Accounting -> Annual budget -> Settings -> Projects
  produced `["Proyek","Pengaturan","Anggaran perusahaan","Akuntansi"]`,
  with Recents above **Ruang kerja** (top 72 vs 261); clicking recent
  **Pengaturan** moved it to the front, still persisted after reload.
  Unpinning then leaving the rail collapsed to 68px after the close delay and
  hid recents; reload stayed collapsed with no hint and no recent block,
  while hovering reopened the persisted recents. The **Mengerti** button hid
  the hint and left the seen flag set. At 390px the mobile drawer showed
  **TERBARU** and links, no pin control, and zero horizontal overflow.
  189 tests, TypeScript, ESLint and production build pass.

## FAQ-first support tickets and onboarding inbox

- **Customer Help Center:** `/dashboard/support` (linked as **Bantuan & dukungan**
  in the workspace nav for company users) starts with eight searchable FAQ
  entries covering invoice entry, payment, simple journal, drafts, billing /
  trial, validation, access and ticket handling. FAQ search filters the
  question and answer text in the active language and shows a no-results
  state. A ticket form is revealed only from the CTA below the FAQ.
- **Structured ticket form:** name and reply email are prefilled from the
  signed-in user (editable). Subject, description and an impact radio group
  are required. Impact is the only severity input:
  `critical -> P1`, `blocked -> P2`, `question -> P3`; customers do not choose
  a priority directly. The form stores the current page URL and validates
  length/email/company/session server-side. A submitted ticket is durable
  before receipt or team-alert emails are attempted (both best-effort).
- **SLA math:** `apps/erp/src/lib/support/sla.ts` maps impact to priority and
  adds business hours in Asia/Jakarta, Mon-Fri 09:00-17:00 WIB. P1 = 4 business
  hours, P2 = 8 (one business day), P3 = 16 (two business days). The clock
  starts at the next opening if submitted after hours, skips weekends, and
  splits correctly across 17:00 close. **Indonesian public holidays are not
  encoded yet**; add an operating calendar before making SLA contractual.
  The six tests cover mapping, same-day, after-hours, weekend rollover and
  overdue classification.
- **Customer tracking:** successful submission shows ticket number, automatic
  priority and the formatted first-response target, and the latest own tickets
  are listed below. `/dashboard/support/[ticketId]` requires the same company
  and user; it shows the original message, status, SLA dates and the thread of
  replies. The customer reply view was verified after an admin reply.
- **Schema - migration 0037:** adds `support_tickets` and
  `support_ticket_replies` with company/user references, copied requester
  name/email, impact, priority, status, page URL, responseDueAt,
  firstResponseAt, resolvedAt, timestamps and indexes. No existing table was
  changed. Apply `packages/db/drizzle/0037_support_tickets.sql` before deploying
  code that queries these tables.
- **Internal sub-admin inbox:** `/dashboard/platform-admin/support`, reachable
  from the **Kotak masuk dukungan** link in the existing Nalara Platform Admin
  dashboard (the repo has no separate literal "sub-admin" role). Both pages
  call `requirePlatformAdmin`. The inbox compiles P1/P2/P3 awaiting-response
  counts, past-deadline count, first-response SLA compliance percentage,
  median first response, plus the full ticket table sorted open/in-progress
  before resolved and unanswered P1 first by due time. A warning appears when
  `SUPPORT_NOTIFICATION_EMAIL` is not configured; tickets still arrive in the
  inbox.
- **Ticket detail:** `/dashboard/platform-admin/support/[ticketId]` shows
  requester/company, priority/impact, status, customer message, page URL,
  deadlines and reply history. The reply form stores a team reply in
  `support_ticket_replies`, sets firstResponseAt on the first reply (only
  then) and moves open/resolved tickets to in_progress. Status can then be set
  to open/in_progress/resolved with resolvedAt updated. Replies are visible on
  the customer ticket page. Receipt and reply emails use existing Resend
  config; reply email is best-effort and the UI explicitly warns if it fails.
  New-ticket alerts are sent to `SUPPORT_NOTIFICATION_EMAIL` when that env var
  is set (added documentation in `.env.example`).
- Browser verified with local seeded data and migration 0037 applied:
  FAQ search `jurnal` returned 3 entries and a no-match query showed the empty
  state; the form prefilled Nadia/demo@nalara.local. Three submissions created
  P1/P2/P3 tickets with deadlines 24 Dec 09.18, 24 Dec 13.18 and 25 Dec 13.18
  WIB from a 23 Dec 13.18 submission. With ticket 1's due time moved to the
  past for the test, the inbox showed P1/P2/P3 awaiting 1 each and overdue 1.
  After replying to ticket 1 (overdue) and ticket 2 (P2), the inbox showed
  compliance 50%, median 1 minute, and ticket 1 was marked resolved. The
  customer page showed the reply and Selesai status. Local email credentials
  were not configured, so receipt/reply failed gracefully with the warning;
  production delivery still needs `RESEND_API_KEY` and a monitored
  `SUPPORT_NOTIFICATION_EMAIL`. 195 tests, TypeScript, ESLint and production
  build pass.
- **Production rollout - 23 December 2026:** migration 0037 requires new tables,
  so before pushing code I took and verified
  `C:\Nalara Finansial\backups\nalara-full-20261223T062529Z.dump`
  (1,355,748 bytes, SHA-256
  `d4e4a1c3ad264f03b66f0afaf570fcf88b3ba4ab872bc81966f4a8c65fc2aa56`;
  `pg_restore --list` exit 0, 1,653 lines). Read-only preflight was coherent at
  ledger 0036 with 0037 pending. Drizzle applied 0037; production now reports
  38 applied migrations, RLS 92/92 public tables, zero anon/authenticated
  grants, 4/4 ledger guard triggers with zero unbalanced entries, and
  35/35 audit checks passing. The migration includes explicit RLS enable and
  revokes for both new tables/sequences, matching migration 0029's standard.
