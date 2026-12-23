import { sql } from "drizzle-orm";
import {
  pgTable,
  serial,
  bigserial,
  text,
  integer,
  real,
  bigint,
  jsonb,
  boolean,
  timestamp,
  date,
  primaryKey,
  uniqueIndex,
  index,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

/**
 * Nalara Finansial - Drizzle schema
 *
 * Ported from the budgeting module's reference backend
 * (`backend/database/schema.sql`, PostgreSQL + Express prototype) to the
 * confirmed production stack: Next.js + Drizzle ORM + Supabase Postgres.
 *
 * Architecture rule #1 (see project's tech-stack guide): all monetary
 * balances are stored as INTEGER in the smallest subunit (cents / sen),
 * never floating point / NUMERIC. The reference backend used
 * NUMERIC(16,2) columns; every money column below has been converted to
 * `integer` cents on the way in.
 */

// ---------- companies (tenants) ----------
export const companies = pgTable("companies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  logoDataUrl: text("logo_data_url"),
  accentColor: text("accent_color").notNull().default("#1C2B4A"), // Nalara Indigo default
  // Company profile — used on invoice/bill PDFs (task #128 onward) and
  // the settings "Company profile" card. Nullable: existing companies
  // predate this field and fill it in from Settings when ready.
  address: text("address"),
  phone: text("phone"),
  contactEmail: text("contact_email"),
  // Loyalty program settings (Phase 27). Off by default: a company opts
  // in from Settings and sets its own earn/redeem rates, there is no
  // platform-wide default rate. Both rate columns are in "cents" (the
  // same Rupiah*100 integer unit as every other money column here, see
  // money.ts), 0 means "not configured yet" so earning/redeeming stays
  // inert even if loyaltyEnabled somehow got flipped on first.
  loyaltyEnabled: boolean("loyalty_enabled").notNull().default(false),
  // Net sale (post-discount, pre-PPN) cents required to earn 1 point,
  // e.g. 1000000 = Rp 10,000 spent earns 1 point.
  loyaltyEarnRateCents: integer("loyalty_earn_rate_cents").notNull().default(0),
  // Rupiah-cents value of 1 point when redeemed as a flat discount,
  // e.g. 10000 = Rp 100 off per point redeemed.
  loyaltyRedeemValueCents: integer("loyalty_redeem_value_cents").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- users ----------
// Doubles as the NextAuth.js (Auth.js) "users" table for the Drizzle
// adapter, plus Nalara's own app-level fields (companyId, role,
// passwordHash). Auth.js's adapter tables use text/uuid ids by
// convention, so `id` is text here (not serial like the rest of the
// schema).
export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  companyId: integer("company_id").references(() => companies.id, { onDelete: "cascade" }),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: timestamp("email_verified", { withTimezone: true }),
  image: text("image"),
  // bcrypt hash. Nullable so the column stays compatible with a future
  // OAuth/SSO provider (those users would have no password), but the
  // Credentials authorize() flow requires it to be set, see src/auth.ts.
  passwordHash: text("password_hash"),
  // 4-digit POS PIN (waiters/kitchen quick login, manager approvals). Hashed
  // with the same PBKDF2 helper as passwords; null until an owner sets one.
  posPinHash: text("pos_pin_hash"),
  // App-level role, DB-enforced via CHECK below. 'Nalara Platform Admin'
  // is the cross-client, scoped/logged role described in the budgeting
  // module spec, distinct from any per-company role, its companyId is
  // null (not scoped to one tenant). Phase 19 (operational gaps,
  // "role-based permissions") replaced the old flat Client Admin/Team
  // Member split with a small segregation-of-duties ladder for
  // accounting: Accountant and Bookkeeper can both do day-to-day data
  // entry, but only Accountant (and Client Admin) can void, approve, or
  // reconcile. See packages/auth/src/permissions.ts for that matrix.
  // Viewer is read-only everywhere. Existing 'Team Member' rows were
  // migrated to 'Bookkeeper' by the Phase 19 migration.
  // Phase 26 (Table/Floor + Kitchen Display + Kiosk) added two
  // POS-only operational roles, deliberately outside that accounting
  // ladder since neither should ever touch Accounting: Waiter can open
  // a table, take orders, and settle a bill; Kitchen can only see the
  // Kitchen Display and advance a ticket's status. See
  // packages/auth/src/pos-access.ts for their capability predicates.
  role: text("role").notNull().default("Client Admin"),
  // Additional, scoped permission for the manual billing review queue
  // (Workstream B3, migration 0036). Independent of the user's primary role;
  // the first reviewer is granted explicitly after migration.
  billingReviewer: boolean("billing_reviewer").notNull().default(false),
  // Home outlet for a POS-scoped teammate (Phase 26). Nullable and
  // meaningful for every role, not just Waiter/Kitchen, a Client
  // Admin/Accountant/Bookkeeper managing one physical location can be
  // scoped here too, but Waiter/Kitchen genuinely need it set before
  // they can do anything useful in the Terminal/Floor/Kitchen screens,
  // see requirePosStaff() in packages/auth/src/pos-access.ts, which
  // returns a friendly "ask your Client Admin to assign you to an
  // outlet" error rather than a DB constraint failure. Deliberately
  // NOT a NOT NULL/CHECK pair with role, a freshly-accepted invite has
  // to land somewhere before an outlet can be assigned to it.
  warehouseId: integer("warehouse_id").references(() => warehouses.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_users_company").on(table.companyId),
  warehouseIdx: index("idx_users_warehouse").on(table.warehouseId),
  roleCheck: check(
    "users_role_check",
    sql`${table.role} IN ('Client Admin','Accountant','Bookkeeper','Viewer','Waiter','Kitchen','Nalara Platform Admin')`,
  ),
}));

// ---------- invites (pending teammate invitations) ----------
// A Client Admin invites a teammate by email; we generate a one-time
// token and email an accept link (via Resend, see src/lib/email.ts). The
// invited user only gets a `users` row once they actually accept and set
// a password, matching how the spec describes company signup ("each
// client company gets exactly one Client Admin account who ... invites
// teammates").
export const invites = pgTable("invites", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  // Any per-company role can be granted by invite (Client Admin
  // included, e.g. a co-owner); Nalara Platform Admin is never
  // self-service. See users.role above for the Phase 19 role ladder
  // and the Phase 26 Waiter/Kitchen additions.
  role: text("role").notNull().default("Bookkeeper"),
  token: text("token").notNull().unique(),
  invitedByUserId: text("invited_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_invites_company").on(table.companyId),
  roleCheck: check("invites_role_check", sql`${table.role} IN ('Client Admin','Accountant','Bookkeeper','Viewer','Waiter','Kitchen')`),
}));

// ---------- commercial subscriptions and entitlements (Workstream B2) ----------
// One subscription per company. The plan catalogue itself lives in code
// (apps/erp/src/lib/billing/plans.ts) so a changed plan definition is a
// reviewed deploy rather than an out-of-band database edit. `legacy` is the
// grandfathered plan assigned by migration 0032 to companies that existed
// before paid plans were introduced.
export const companySubscriptions = pgTable("company_subscriptions", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id, { onDelete: "cascade" }),
  planCode: text("plan_code").notNull(),
    status: text("status").notNull(),
    trialStartedAt: timestamp("trial_started_at", { withTimezone: true }),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    // One-time trial-ending reminder marker used by the provider-neutral
    // billing reminder job (migration 0034). NULL until claimed for delivery.
    trialReminderSentAt: timestamp("trial_reminder_sent_at", { withTimezone: true }),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  // Billing-provider linkage (Workstream B3). These identifiers are populated
  // only after a provider-hosted checkout/payment has been verified; legacy
  // and trial subscriptions have no provider subscription yet.
  billingProvider: text("billing_provider"),
  billingProviderSubscriptionId: text("billing_provider_subscription_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyUnique: uniqueIndex("uq_company_subscriptions_company").on(table.companyId),
  billingProviderSubscriptionUnique: uniqueIndex("uq_company_subscriptions_billing_provider_subscription").on(
    table.billingProvider,
    table.billingProviderSubscriptionId,
  ),
  planIdx: index("idx_company_subscriptions_plan").on(table.planCode),
  statusIdx: index("idx_company_subscriptions_status").on(table.status),
  planCheck: check(
    "company_subscriptions_plan_code_check",
    sql`${table.planCode} IN ('starter','growth','legacy')`,
  ),
  statusCheck: check(
    "company_subscriptions_status_check",
    sql`${table.status} IN ('trialing','active','past_due','cancelled')`,
  ),
}));

// Explicit per-company feature overrides for support/commercial exceptions.
// Every insert/update/delete is also captured by the database audit triggers
// installed in migration 0032; admin actions must add an app audit row so the
// actor resolves through audit_log.txid.
export const companyEntitlementOverrides = pgTable("company_entitlement_overrides", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id, { onDelete: "cascade" }),
  featureKey: text("feature_key").notNull(),
  enabled: boolean("enabled").notNull(),
  reason: text("reason").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyFeatureUnique: uniqueIndex("uq_company_entitlement_overrides_company_feature").on(
    table.companyId,
    table.featureKey,
  ),
  companyIdx: index("idx_company_entitlement_overrides_company").on(table.companyId),
  featureCheck: check(
    "company_entitlement_overrides_feature_key_check",
    sql`${table.featureKey} IN ('payroll','budgets','projects','integrations','ai')`,
  ),
}));

// ---------- billing provider webhook ledger (Workstream B3) ----------
// Provider-agnostic idempotency ledger. A provider-specific adapter must verify
// the webhook signature and map the raw provider payload to canonical event
// fields before calling the ingestion service. Only canonical fields and a
// SHA-256 of the raw body are stored here — never the raw provider payload.
// The event row is inserted in the same transaction as the subscription
// change, so duplicate deliveries are acknowledged without re-applying them.
export const billingWebhookEvents = pgTable("billing_webhook_events", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  providerEventId: text("provider_event_id").notNull(),
  eventType: text("event_type").notNull(),
  providerSubscriptionId: text("provider_subscription_id"),
  providerCheckoutSessionId: text("provider_checkout_session_id"),
  planCode: text("plan_code"),
  periodStart: timestamp("period_start", { withTimezone: true }),
  periodEnd: timestamp("period_end", { withTimezone: true }),
  payloadHash: text("payload_hash").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull(),
}, (table) => ({
  providerEventUnique: uniqueIndex("uq_billing_webhook_events_provider_event").on(
    table.provider,
    table.providerEventId,
  ),
  companyIdx: index("idx_billing_webhook_events_company").on(table.companyId),
  receivedIdx: index("idx_billing_webhook_events_received").on(table.receivedAt),
  planCheck: check(
    "billing_webhook_events_plan_code_check",
    sql`${table.planCode} IS NULL OR ${table.planCode} IN ('starter','growth','legacy')`,
  ),
}));

// Durable hosted-checkout attempts (Workstream B3/B4). Provider-neutral:
// adapters receive a pending row through the checkout service, create a
// provider session and return its ID/URL; the row then becomes open until a
// verified webhook event resolves the subscription. Amounts use the app's
// rupiah-cents convention. Only public plans can be purchased.
export const billingCheckoutSessions = pgTable("billing_checkout_sessions", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id, { onDelete: "cascade" }),
  planCode: text("plan_code").notNull(),
  provider: text("provider").notNull(),
  reference: text("reference").notNull(),
  providerSessionId: text("provider_session_id"),
  checkoutUrl: text("checkout_url"),
  status: text("status").notNull().default("pending"),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  currency: text("currency").notNull().default("IDR"),
  createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  referenceUnique: uniqueIndex("uq_billing_checkout_sessions_reference").on(table.reference),
  providerSessionUnique: uniqueIndex("uq_billing_checkout_sessions_provider_session").on(
    table.provider,
    table.providerSessionId,
  ),
  companyStatusIdx: index("idx_billing_checkout_sessions_company_status").on(table.companyId, table.status),
  planCheck: check(
    "billing_checkout_sessions_plan_code_check",
    sql`${table.planCode} IN ('starter','growth')`,
  ),
  statusCheck: check(
    "billing_checkout_sessions_status_check",
    sql`${table.status} IN ('pending','open','completed','cancelled','expired','failed')`,
  ),
  amountCheck: check("billing_checkout_sessions_amount_check", sql`${table.amountCents} > 0`),
  currencyCheck: check("billing_checkout_sessions_currency_check", sql`${table.currency} = 'IDR'`),
}));

// Manual plan-request queue (Workstream B3, migration 0036). Before an
// automated provider is enabled, a Client Admin submits a request for a
// public plan and an explicitly flagged billing reviewer verifies payment and
// approves/rejects it. Approval is the only path that changes the plan and
// starts a one-month active period; every decision is audited.
export const billingManualRequests = pgTable("billing_manual_requests", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id, { onDelete: "cascade" }),
  planCode: text("plan_code").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  currency: text("currency").notNull().default("IDR"),
  status: text("status").notNull().default("pending"),
  requestedByUserId: text("requested_by_user_id").references(() => users.id, { onDelete: "set null" }),
  paymentReference: text("payment_reference"),
  decisionNote: text("decision_note"),
  decidedByUserId: text("decided_by_user_id").references(() => users.id, { onDelete: "set null" }),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyStatusIdx: index("idx_billing_manual_requests_company_status").on(table.companyId, table.status),
  statusCreatedIdx: index("idx_billing_manual_requests_status_created").on(table.status, table.createdAt),
  onePendingPerCompany: uniqueIndex("uq_billing_manual_requests_company_pending")
    .on(table.companyId)
    .where(sql`${table.status} = 'pending'`),
  planCheck: check(
    "billing_manual_requests_plan_code_check",
    sql`${table.planCode} IN ('starter','growth')`,
  ),
  statusCheck: check(
    "billing_manual_requests_status_check",
    sql`${table.status} IN ('pending','approved','rejected','withdrawn')`,
  ),
  amountCheck: check("billing_manual_requests_amount_check", sql`${table.amountCents} > 0`),
  currencyCheck: check("billing_manual_requests_currency_check", sql`${table.currency} = 'IDR'`),
}));

// ---------- NextAuth.js (Auth.js) adapter tables ----------
// Standard Drizzle adapter shape (@auth/drizzle-adapter) for Postgres,
// wired to the Supabase-hosted database. This is NextAuth talking to our
// own Postgres via Drizzle, not the separate Supabase Auth product.
export const accounts = pgTable(
  "accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => ({
    pk: primaryKey({ columns: [account.provider, account.providerAccountId] }),
  }),
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { withTimezone: true }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { withTimezone: true }).notNull(),
  },
  (vt) => ({
    pk: primaryKey({ columns: [vt.identifier, vt.token] }),
  }),
);

// ---------- projects ----------
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  periodLabel: text("period_label"),
  // ISO 4217 code. Purely a display setting (matches the prototype's
  // per-workspace currency selector), no FX conversion is implemented.
  currency: text("currency").notNull().default("IDR"),
  // Whole percent (0-100). Drives the auto-calculated Contingency line,
  // see recalcContingencyLine() in src/lib/budgeting.ts. "Contingency is
  // auto-calculated, never manually created" per the spec.
  contingencyPercent: integer("contingency_percent").notNull().default(10),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_projects_company").on(table.companyId),
  contingencyPercentCheck: check(
    "projects_contingency_percent_check",
    sql`${table.contingencyPercent} >= 0 AND ${table.contingencyPercent} <= 100`,
  ),
}));

// ---------- budget_lines ----------
export const budgetLines = pgTable("budget_lines", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  item: text("item").notNull(),
  // 'Direct' | 'Indirect' | 'Contingency', DB-enforced via CHECK below,
  // matching the reference backend's schema.sql exactly.
  category: text("category").notNull(),
  // Cents. Was NUMERIC(16,2) in the reference backend.
  budgetCents: bigint("budget_cents", { mode: "number" }).notNull().default(0),
  notes: text("notes"),
  // 'Approved' | 'Pending' | 'Review' | 'Rejected', DB-enforced via CHECK
  // below, per the budgeting module spec's line-item status workflow.
  status: text("status").notNull().default("Pending"),
  // True for the one auto-managed Contingency line per project, see
  // recalcContingencyLine(). Never set true by a user-facing action.
  isAutoContingency: boolean("is_auto_contingency").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  projectIdx: index("idx_budget_lines_project").on(table.projectId),
  categoryCheck: check(
    "budget_lines_category_check",
    sql`${table.category} IN ('Direct','Indirect','Contingency')`,
  ),
  statusCheck: check(
    "budget_lines_status_check",
    sql`${table.status} IN ('Approved','Pending','Review','Rejected')`,
  ),
}));

// ---------- actuals (transaction history, never a single overwritten number) ----------
export const actuals = pgTable("actuals", {
  id: serial("id").primaryKey(),
  budgetLineId: integer("budget_line_id").notNull().references(() => budgetLines.id, { onDelete: "cascade" }),
  spendDate: date("spend_date").notNull(),
  // Cents. Was NUMERIC(16,2) in the reference backend.
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  note: text("note"),
  source: text("source").notNull().default("manual"), // 'manual' | 'import'
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  lineIdx: index("idx_actuals_line").on(table.budgetLineId),
  sourceCheck: check("actuals_source_check", sql`${table.source} IN ('manual','import')`),
}));

// ---------- audit_log (append-only) ----------
// No update/delete is ever exposed against this table from the app layer,
// per the Integrity pillar and the budgeting module spec's audit-trail
// requirement. Enforce this in the DB too (e.g. REVOKE UPDATE/DELETE for
// the app role) once the production role/grants are set up.
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  projectId: integer("project_id").references(() => projects.id, { onDelete: "set null" }),
  userName: text("user_name").notNull(),
  action: text("action").notNull(),
  detail: text("detail"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  txid: bigint("txid", { mode: "number" }).default(sql`txid_current()`),
}, (table) => ({
  companyIdx: index("idx_audit_company").on(table.companyId),
  projectIdx: index("idx_audit_project").on(table.projectId),
  createdIdx: index("idx_audit_created").on(table.createdAt),
  txidIdx: index("idx_audit_log_txid").on(table.txid),
}));

// ---------- database-level audit trail (Workstream A2) ----------
// Written by the database triggers installed in the audit-capture migration;
// this definition keeps the Drizzle schema/snapshot in sync with the physical
// table. There is deliberately no FK to companies: audit history must outlive
// the tenant row it describes.
export const auditEvents = pgTable("audit_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  txid: bigint("txid", { mode: "number" }).notNull().default(sql`txid_current()`),
  tableName: text("table_name").notNull(),
  operation: text("operation").notNull(),
  rowId: text("row_id").notNull(),
  companyId: integer("company_id"),
  oldRow: jsonb("old_row"),
  newRow: jsonb("new_row"),
  dbRole: text("db_role").notNull(),
}, (table) => ({
  companyOccurredIdx: index("idx_audit_events_company_occurred").on(table.companyId, table.occurredAt),
  tableRowIdx: index("idx_audit_events_table_row").on(table.tableName, table.rowId, table.occurredAt),
  txidIdx: index("idx_audit_events_txid").on(table.txid),
  operationCheck: check(
    "audit_events_operation_check",
    sql`${table.operation} IN ('INSERT','UPDATE','DELETE')`,
  ),
}));

// ---------- company_wide_summary ----------
export const companyWideSummary = pgTable("company_wide_summary", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  fiscalYear: text("fiscal_year").notNull(),
  // Cents. Was NUMERIC(16,2) in the reference backend.
  totalBudgetCents: bigint("total_budget_cents", { mode: "number" }).notNull().default(0),
  spentYtdCents: bigint("spent_ytd_cents", { mode: "number" }).notNull().default(0),
  emergencyAdditionsYtdCents: bigint("emergency_additions_ytd_cents", { mode: "number" }).notNull().default(0),
  emergencyRequestsCount: integer("emergency_requests_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyFiscalYearUnique: uniqueIndex("company_wide_summary_company_fiscal_year_key").on(
    table.companyId,
    table.fiscalYear,
  ),
}));

// ---------- chart_of_accounts ----------
// Each company gets its own CoA (seeded by default from the Indonesian
// PSAK/tax-based template in src/lib/coa.ts, see seedDefaultChartOfAccounts,
// but stored per-company so a client can add/deactivate accounts without
// touching anyone else's). Bilingual by design: `nameEn` is the base
// language, `nameId` is the Indonesian label shown when the app's
// language toggle is set to ID, see src/lib/i18n.tsx.
export const chartOfAccounts = pgTable("chart_of_accounts", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  nameEn: text("name_en").notNull(),
  nameId: text("name_id").notNull(),
  // Top-level PSAK financial statement classification.
  accountType: text("account_type").notNull(),
  // Sub-classification, e.g. "Current Asset", "Operating Expense", "Tax".
  // Free text (not DB-enforced) since it's descriptive/groupable, not a
  // workflow gate like status columns elsewhere in this schema.
  category: text("category").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_coa_company").on(table.companyId),
  companyCodeUnique: uniqueIndex("chart_of_accounts_company_code_key").on(table.companyId, table.code),
  accountTypeCheck: check(
    "chart_of_accounts_account_type_check",
    sql`${table.accountType} IN ('Asset','Liability','Equity','Revenue','Expense')`,
  ),
}));

// ---------- company_budget_lines ----------
// The "Annual Company Budget" detail view (spec extension, 2026-08-17):
// same shape as project-level budget_lines, but scoped to companyId +
// fiscalYear instead of a project, and each line is tied to one Chart of
// Accounts account rather than a free-text item, so company-wide budgets
// roll up the same way a real GL/PSAK-based budget would.
export const companyBudgetLines = pgTable("company_budget_lines", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  fiscalYear: text("fiscal_year").notNull(),
  coaAccountId: integer("coa_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  budgetCents: bigint("budget_cents", { mode: "number" }).notNull().default(0),
  notes: text("notes"),
  status: text("status").notNull().default("Pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyFiscalIdx: index("idx_company_budget_lines_company_fy").on(table.companyId, table.fiscalYear),
  // One budget line per account per fiscal year, matching the spec's
  // "budget by account" model, edit the existing line instead of
  // creating a duplicate.
  oneLinePerAccountPerYear: uniqueIndex("company_budget_lines_company_fy_account_key").on(
    table.companyId,
    table.fiscalYear,
    table.coaAccountId,
  ),
  statusCheck: check(
    "company_budget_lines_status_check",
    sql`${table.status} IN ('Approved','Pending','Review','Rejected')`,
  ),
}));

// ---------- company_budget_actuals ----------
export const companyBudgetActuals = pgTable("company_budget_actuals", {
  id: serial("id").primaryKey(),
  companyBudgetLineId: integer("company_budget_line_id").notNull().references(() => companyBudgetLines.id, { onDelete: "cascade" }),
  spendDate: date("spend_date").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  note: text("note"),
  source: text("source").notNull().default("manual"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  lineIdx: index("idx_company_budget_actuals_line").on(table.companyBudgetLineId),
  sourceCheck: check("company_budget_actuals_source_check", sql`${table.source} IN ('manual','import')`),
}));

// ---------- journal_entries / journal_entry_lines (Phase 10: real double-entry bookkeeping) ----------
// The general ledger. Every posting is a balanced set of debit/credit
// lines against Chart of Accounts accounts, exactly like a real
// bookkeeping product (Accurate/Jurnal.id/Xero) — this is what
// "Company Budget Level"'s actual-spend figures are now computed from
// (see src/lib/ledger.ts), replacing the old company_budget_actuals
// free-text spend log. company_budget_actuals stays in the schema
// (never dropped — Integrity pillar, no destructive migrations against
// a live production table) but nothing writes to it anymore.
//
// Never edited or hard-deleted once posted, per the same
// never-a-single-overwritten-number principle as `actuals` and the
// append-only `audit_log`: correcting a mistake means voiding the entry
// (status -> 'Voided') and posting an automatic reversing entry, both
// inside one transaction, see src/lib/ledger.ts#voidJournalEntry.
export const journalEntries = pgTable("journal_entries", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  entryDate: date("entry_date").notNull(),
  memo: text("memo").notNull(),
  // 'manual' (full Journal Entry form) | 'quick-spend' (the Company
  // Budget Level "Log spend" convenience form, which now posts a real
  // 2-3 line entry under the hood) | 'reversal' (auto-generated when
  // voiding another entry).
  source: text("source").notNull().default("manual"),
  status: text("status").notNull().default("Posted"),
  reversalOfEntryId: integer("reversal_of_entry_id"),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyDateIdx: index("idx_journal_entries_company_date").on(table.companyId, table.entryDate),
  sourceCheck: check("journal_entries_source_check", sql`${table.source} IN ('manual','quick-spend','reversal')`),
  statusCheck: check("journal_entries_status_check", sql`${table.status} IN ('Posted','Voided')`),
}));

export const journalEntryLines = pgTable("journal_entry_lines", {
  id: serial("id").primaryKey(),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "cascade" }),
  coaAccountId: integer("coa_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  debitCents: bigint("debit_cents", { mode: "number" }).notNull().default(0),
  creditCents: bigint("credit_cents", { mode: "number" }).notNull().default(0),
  memo: text("memo"),
  sortOrder: integer("sort_order").notNull().default(0),
  // Bank Reconciliation (Phase 11): set once this line has been matched
  // against a bank statement line and confirmed by the user, see
  // src/lib/reconciliation.ts. Null = outstanding/uncleared. Only
  // meaningful for lines against a bank/cash Asset account, but not
  // restricted at the DB level to keep this column simple.
  clearedAt: timestamp("cleared_at", { withTimezone: true }),
}, (table) => ({
  entryIdx: index("idx_journal_entry_lines_entry").on(table.journalEntryId),
  accountIdx: index("idx_journal_entry_lines_account").on(table.coaAccountId),
  // Every line is either a debit OR a credit, never both, and never
  // zero on both sides.
  oneSidedCheck: check(
    "journal_entry_lines_one_sided_check",
    sql`(${table.debitCents} > 0 AND ${table.creditCents} = 0) OR (${table.creditCents} > 0 AND ${table.debitCents} = 0)`,
  ),
}));

// ---------- emergency_budget_requests ----------
// Approval-gated addition on top of a fiscal year's locked baseline,
// never overwrites companyWideSummary.totalBudgetCents. Any signed-in
// user can request; only a Client Admin can decide. Deciding "Approved"
// atomically bumps companyWideSummary.emergencyAdditionsYtdCents /
// emergencyRequestsCount, see src/lib/budgeting.ts.
export const emergencyBudgetRequests = pgTable("emergency_budget_requests", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  fiscalYear: text("fiscal_year").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("Pending"),
  requestedByUserId: text("requested_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  decidedByUserId: text("decided_by_user_id").references(() => users.id, { onDelete: "set null" }),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_emergency_requests_company").on(table.companyId),
  statusCheck: check(
    "emergency_budget_requests_status_check",
    sql`${table.status} IN ('Pending','Approved','Rejected')`,
  ),
}));

// ---------- customers / vendors (Phase 11: invoicing + AP/AR) ----------
// Lightweight contact lists, just enough to attach to invoices/bills and
// reuse across them (autocomplete, a per-customer/vendor balance view) —
// not a CRM. Deactivating (not deleting) keeps every past invoice/bill
// pointing at a real row, same "never delete financial history" principle
// as the rest of the schema.
export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  notes: text("notes"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // Phase 20 (Coretax e-Faktur): buyer tax identity, pre-populated onto
  // generated e-Faktur documents. NPWP for a PKP/corporate buyer, NIK
  // (16-digit national ID, usable as a substitute since Coretax accepts
  // NIK for non-PKP individual buyers) otherwise — either may be blank
  // until the customer record is completed.
  npwp: text("npwp"),
  nik: text("nik"),
  // Loyalty program (Phase 27). Materialized running balance, kept in
  // sync with loyaltyPointMovements the same way inventoryStock is kept
  // in sync with inventoryMovements, fast to read at checkout without
  // summing the whole movement history, with the movement table as the
  // audit trail behind it.
  loyaltyPointsBalance: integer("loyalty_points_balance").notNull().default(0),
}, (table) => ({
  companyIdx: index("idx_customers_company").on(table.companyId),
}));

export const vendors = pgTable("vendors", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  notes: text("notes"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_vendors_company").on(table.companyId),
}));

// ---------- invoices (Accounts Receivable) ----------
// Issuing an invoice posts immediately (no separate Draft/Send step, same
// "quick and real" philosophy as Log Spend): one balanced journal entry,
// Dr Accounts Receivable (the invoice total) / Cr one line per invoice
// line's revenue account / Cr VAT Output (PPN Keluaran) if PPN applies.
// Each payment received posts its own entry, Dr the deposit account / Cr
// Accounts Receivable, so partial payments are just multiple rows here —
// `status` is derived from SUM(invoice_payments.amountCents) vs
// totalCents, recomputed on every payment, not maintained by a trigger.
export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
  invoiceNumber: text("invoice_number").notNull(),
  issueDate: date("issue_date").notNull(),
  dueDate: date("due_date").notNull(),
  memo: text("memo"),
  // Always the IDR-equivalent figure — what the ledger, payment-balance
  // math, and every report already run on. Unaffected by Phase 15.
  subtotalCents: bigint("subtotal_cents", { mode: "number" }).notNull(),
  ppnCents: bigint("ppn_cents", { mode: "number" }).notNull().default(0),
  totalCents: bigint("total_cents", { mode: "number" }).notNull(),
  // 'Unpaid' | 'PartiallyPaid' | 'Paid' | 'Voided'. "Overdue" is a display
  // state layered on top (Unpaid/PartiallyPaid + dueDate in the past),
  // not stored, so it's always correct as of "now" without a cron job.
  status: text("status").notNull().default("Unpaid"),
  // The entry posted when this invoice was issued. onDelete: restrict —
  // an invoice's originating entry is never removable out from under it.
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // Phase 15 (Multi-currency): 'IDR' (default) or one of the starter
  // foreign currencies. When not IDR, foreign*Cents hold the face value
  // in that currency (display/document only) and exchangeRateMicros
  // holds the Bank Indonesia rate used to convert to the IDR figures
  // above at issue time — line items are entered in the foreign currency,
  // subtotal/ppn/totalCents are the converted IDR result.
  currency: text("currency").notNull().default("IDR"),
  exchangeRateMicros: bigint("exchange_rate_micros", { mode: "number" }).notNull().default(1_000_000),
  foreignSubtotalCents: bigint("foreign_subtotal_cents", { mode: "number" }),
  foreignPpnCents: bigint("foreign_ppn_cents", { mode: "number" }),
  foreignTotalCents: bigint("foreign_total_cents", { mode: "number" }),
  // Task #132 ("The Table Stakes"): Bea Meterai (Indonesian stamp duty,
  // UU No. 10/2020) applies to documents of proof — invoices/kwitansi
  // included — with a nominal value above Rp 5,000,000. Whether it's
  // REQUIRED is derived from totalCents at read time (see
  // src/lib/bea-meterai.ts), never stored, so it can't drift from the
  // real amount; only the manual "I've affixed/paid the stamp duty"
  // acknowledgement is persisted, since that's a real-world action this
  // app has no way to observe on its own (e-meterai is purchased and
  // affixed via Peruri, outside this app).
  stampDutyStamped: boolean("stamp_duty_stamped").notNull().default(false),
  stampDutyStampedAt: timestamp("stamp_duty_stamped_at", { withTimezone: true }),
}, (table) => ({
  companyIdx: index("idx_invoices_company").on(table.companyId),
  customerIdx: index("idx_invoices_customer").on(table.customerId),
  numberUnique: uniqueIndex("uq_invoices_company_number").on(table.companyId, table.invoiceNumber),
  statusCheck: check("invoices_status_check", sql`${table.status} IN ('Unpaid','PartiallyPaid','Paid','Voided')`),
  currencyCheck: check("invoices_currency_check", sql`${table.currency} IN ('IDR','USD','CNY','MYR','SGD','EUR')`),
}));

export const invoiceLines = pgTable("invoice_lines", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: bigint("unit_price_cents", { mode: "number" }).notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  revenueAccountId: integer("revenue_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  sortOrder: integer("sort_order").notNull().default(0),
  // Phase 12 (Inventory): optional — when set, issuing the invoice also
  // posts Dr Cost of Goods Sold / Cr Inventory at the item's current
  // moving-average cost and records an inventory_movements 'Issue' row,
  // alongside the normal Dr AR / Cr revenueAccountId posting above. Both
  // columns are set together or not at all (enforced in the action, not
  // the DB) — a plain line with no item behaves exactly as before.
  itemId: integer("item_id").references(() => inventoryItems.id, { onDelete: "restrict" }),
  warehouseId: integer("warehouse_id").references(() => warehouses.id, { onDelete: "restrict" }),
}, (table) => ({
  invoiceIdx: index("idx_invoice_lines_invoice").on(table.invoiceId),
}));

export const invoicePayments = pgTable("invoice_payments", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  paymentDate: date("payment_date").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  depositToAccountId: integer("deposit_to_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  invoiceIdx: index("idx_invoice_payments_invoice").on(table.invoiceId),
}));

// ---------- bills (Accounts Payable) ----------
// Mirrors invoices exactly, the other side of the same double-entry
// coin: Dr one line per bill line's expense account / Dr VAT Input (PPN
// Masukan) if PPN applies / Cr Accounts Payable (the bill total) on
// entry, then Dr Accounts Payable / Cr the paid-from account per payment.
export const bills = pgTable("bills", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  vendorId: integer("vendor_id").notNull().references(() => vendors.id, { onDelete: "restrict" }),
  billNumber: text("bill_number").notNull(),
  billDate: date("bill_date").notNull(),
  dueDate: date("due_date").notNull(),
  memo: text("memo"),
  subtotalCents: bigint("subtotal_cents", { mode: "number" }).notNull(),
  ppnCents: bigint("ppn_cents", { mode: "number" }).notNull().default(0),
  totalCents: bigint("total_cents", { mode: "number" }).notNull(),
  status: text("status").notNull().default("Unpaid"),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // Phase 15 (Multi-currency) — same shape as invoices, see there.
  currency: text("currency").notNull().default("IDR"),
  exchangeRateMicros: bigint("exchange_rate_micros", { mode: "number" }).notNull().default(1_000_000),
  foreignSubtotalCents: bigint("foreign_subtotal_cents", { mode: "number" }),
  foreignPpnCents: bigint("foreign_ppn_cents", { mode: "number" }),
  foreignTotalCents: bigint("foreign_total_cents", { mode: "number" }),
  // Phase 20 (PPh 23 withholding): when the vendor's line items are
  // services subject to Art. 23 withholding, the company withholds
  // pph23RateBps (default 2%) of the subtotal instead of paying it to the
  // vendor — netPayableCents (= totalCents - pph23Cents) is what's
  // actually owed/paid, and is what recordBillPaymentAction /
  // payBillsBatchAction track "remaining balance" against, not
  // totalCents. Equals totalCents whenever pph23Applicable is false.
  pph23Applicable: boolean("pph23_applicable").notNull().default(false),
  pph23RateBps: integer("pph23_rate_bps").notNull().default(200),
  pph23Cents: bigint("pph23_cents", { mode: "number" }).notNull().default(0),
  netPayableCents: bigint("net_payable_cents", { mode: "number" }).notNull().default(0),
  // Task #132 — see the identical fields on `invoices` above for the
  // full reasoning (Bea Meterai / UU No. 10/2020).
  stampDutyStamped: boolean("stamp_duty_stamped").notNull().default(false),
  stampDutyStampedAt: timestamp("stamp_duty_stamped_at", { withTimezone: true }),
}, (table) => ({
  companyIdx: index("idx_bills_company").on(table.companyId),
  vendorIdx: index("idx_bills_vendor").on(table.vendorId),
  numberUnique: uniqueIndex("uq_bills_company_number").on(table.companyId, table.billNumber),
  statusCheck: check("bills_status_check", sql`${table.status} IN ('Unpaid','PartiallyPaid','Paid','Voided')`),
  currencyCheck: check("bills_currency_check", sql`${table.currency} IN ('IDR','USD','CNY','MYR','SGD','EUR')`),
}));

export const billLines = pgTable("bill_lines", {
  id: serial("id").primaryKey(),
  billId: integer("bill_id").notNull().references(() => bills.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: bigint("unit_price_cents", { mode: "number" }).notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  // Nullable as of Phase 12: exactly one of expenseAccountId or itemId is
  // set per line (enforced in the action, not the DB — Drizzle/Postgres
  // don't make a clean CHECK across nullable FKs here). A plain expense
  // line behaves exactly as before Phase 12.
  expenseAccountId: integer("expense_account_id").references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  sortOrder: integer("sort_order").notNull().default(0),
  // Phase 12 (Inventory): when set, entering the bill posts this line to
  // the item's Inventory account instead (Dr Inventory / Cr Accounts
  // Payable), blends unitPriceCents into the item's moving-average cost,
  // and records an inventory_movements 'Receipt' row.
  itemId: integer("item_id").references(() => inventoryItems.id, { onDelete: "restrict" }),
  warehouseId: integer("warehouse_id").references(() => warehouses.id, { onDelete: "restrict" }),
}, (table) => ({
  billIdx: index("idx_bill_lines_bill").on(table.billId),
}));

export const billPayments = pgTable("bill_payments", {
  id: serial("id").primaryKey(),
  billId: integer("bill_id").notNull().references(() => bills.id, { onDelete: "cascade" }),
  paymentDate: date("payment_date").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  paidFromAccountId: integer("paid_from_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  billIdx: index("idx_bill_payments_bill").on(table.billId),
}));

// ---------- bank_reconciliations (history) ----------
// One row per completed reconciliation session — not the matching itself
// (that lives on journal_entry_lines.clearedAt), just an audit record of
// "this account was reconciled against a statement as of this date, and
// it tied out", so Bank Reconciliation has its own visible history the
// same way every other module here does.
export const bankReconciliations = pgTable("bank_reconciliations", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  coaAccountId: integer("coa_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "cascade" }),
  statementDate: date("statement_date").notNull(),
  statementEndingBalanceCents: bigint("statement_ending_balance_cents", { mode: "number" }).notNull(),
  clearedCount: integer("cleared_count").notNull().default(0),
  reconciledByUserId: text("reconciled_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyAccountIdx: index("idx_bank_reconciliations_company_account").on(table.companyId, table.coaAccountId),
}));

// ==================== Phase 12: Inventory (core, no manufacturing) ====================
// Weighted-average costing, multi-warehouse. inventory_stock is a
// materialized running balance (quantity + moving-average cost) per
// item/warehouse — unlike invoice/bill "status" elsewhere in this app,
// a moving average genuinely needs sequential running state, not
// something re-derivable by summing in any order. It is only ever
// updated in the same transaction as the inventory_movements row that
// caused it, so the movements table remains the append-only audit trail
// this app's Integrity pillar expects, and the stock table is always
// re-derivable by replaying movements in order if it's ever in doubt.

// A warehouse is Nalara's one physical-location concept, an inventory
// store since Phase 12. Phase 26 (Table/Floor + Kitchen Display + Kiosk)
// reuses it directly as the "outlet" concept too, rather than adding a
// second table, since it was already threaded through every menu item,
// order line, invoice line, bill line, quote line, and purchase order
// line in the app. A restaurant/cafe's outlet is its warehouse; a
// service business with one location just has the one warehouse it
// already had. address/phone are optional, filled in once a warehouse
// starts doubling as a front-of-house outlet. kioskToken is a random,
// unguessable slug (not the row's serial id) so a self-order kiosk's
// public URL can't be enumerated to browse another company's menu.
export const warehouses = pgTable("warehouses", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  kioskToken: text("kiosk_token"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_warehouses_company").on(table.companyId),
  kioskTokenUnique: uniqueIndex("uq_warehouses_kiosk_token").on(table.kioskToken),
}));

export const inventoryItems = pgTable("inventory_items", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  sku: text("sku").notNull(),
  name: text("name").notNull(),
  unit: text("unit").notNull().default("pcs"),
  // Which Asset account this item's on-hand value sits in, and which
  // Expense account absorbs it on sale — usually the CoA's shared
  // "Inventory" (1105) and "Cost of Goods Sold" (5101), but stored per
  // item so a company can split, e.g., raw materials vs finished goods.
  inventoryAccountId: integer("inventory_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  cogsAccountId: integer("cogs_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  // Stock-management fields (Phase 32, HoReCa parity): a coarse category for
  // the inventory list, a par level so the stock screen can flag "below par"
  // before anything runs out, and a suggested reorder quantity for the
  // receiving screen. All optional/defaulted so existing ERP/POS rows are valid.
  category: text("category").notNull().default("Food"),
  parLevel: integer("par_level").notNull().default(0),
  reorderQuantity: integer("reorder_quantity").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_inventory_items_company").on(table.companyId),
  skuUnique: uniqueIndex("uq_inventory_items_company_sku").on(table.companyId, table.sku),
}));

export const inventoryStock = pgTable("inventory_stock", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id").notNull().references(() => inventoryItems.id, { onDelete: "cascade" }),
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "cascade" }),
  // Whole units only in this starter version (no fractional/decimal
  // quantities, e.g. kg with 3dp) — a known limitation, same simplifying
  // choice invoice/bill line quantities already made.
  quantityOnHand: integer("quantity_on_hand").notNull().default(0),
  averageCostCents: bigint("average_cost_cents", { mode: "number" }).notNull().default(0),
}, (table) => ({
  itemWarehouseUnique: uniqueIndex("uq_inventory_stock_item_warehouse").on(table.itemId, table.warehouseId),
  warehouseIdx: index("idx_inventory_stock_warehouse").on(table.warehouseId),
}));

export const inventoryMovements = pgTable("inventory_movements", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  itemId: integer("item_id").notNull().references(() => inventoryItems.id, { onDelete: "restrict" }),
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "restrict" }),
  // 'Receipt' (stock in, from a bill or a manual +adjustment) | 'Issue'
  // (stock out, from an invoice or a manual -adjustment) | 'Adjustment'
  // reserved for a future manual count correction UI distinct from
  // Receipt/Issue if that's ever needed — today adjustments post as
  // Receipt/Issue too, just with referenceType 'adjustment'.
  movementType: text("movement_type").notNull(),
  // Signed: positive for stock in, negative for stock out.
  quantity: integer("quantity").notNull(),
  unitCostCents: bigint("unit_cost_cents", { mode: "number" }).notNull(),
  totalCostCents: bigint("total_cost_cents", { mode: "number" }).notNull(),
  referenceType: text("reference_type"), // 'bill' | 'invoice' | 'adjustment' | null
  referenceId: integer("reference_id"),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  memo: text("memo"),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_inventory_movements_company").on(table.companyId),
  itemIdx: index("idx_inventory_movements_item").on(table.itemId),
  cogsIdx: index("idx_inventory_movements_cogs").on(table.companyId, table.warehouseId, table.movementType, table.referenceType, table.createdAt),
  listIdx: index("idx_inventory_movements_list").on(table.companyId, table.warehouseId, table.id),
  movementTypeCheck: check("inventory_movements_type_check", sql`${table.movementType} IN ('Receipt','Issue','Adjustment')`),
}));

// ==================== Phase 13: Fixed Assets & Depreciation ====================
// Straight-line, commercial (book) depreciation only — no Indonesian
// fiscal/tax depreciation groups in this pass. Registering an asset posts
// its own acquisition entry immediately (Dr the asset account / Cr a
// chosen paid-from-or-payable account), same "quick and real" posting
// philosophy as everything else here, rather than requiring a separate
// manual journal entry first.
export const fixedAssets = pgTable("fixed_assets", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  assetAccountId: integer("asset_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  accumulatedDepreciationAccountId: integer("accumulated_depreciation_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  depreciationExpenseAccountId: integer("depreciation_expense_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  acquisitionDate: date("acquisition_date").notNull(),
  acquisitionCostCents: bigint("acquisition_cost_cents", { mode: "number" }).notNull(),
  usefulLifeMonths: integer("useful_life_months").notNull(),
  salvageValueCents: bigint("salvage_value_cents", { mode: "number" }).notNull().default(0),
  // 'Active' | 'FullyDepreciated' | 'Disposed'. FullyDepreciated is set
  // automatically once accumulated depreciation reaches the depreciable
  // base; Disposed is manual (not yet a disposal action in this pass —
  // an asset can be marked Disposed to stop it from future depreciation
  // runs even without a disposal-entry workflow yet).
  status: text("status").notNull().default("Active"),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_fixed_assets_company").on(table.companyId),
  statusCheck: check("fixed_assets_status_check", sql`${table.status} IN ('Active','FullyDepreciated','Disposed')`),
}));

export const depreciationEntries = pgTable("depreciation_entries", {
  id: serial("id").primaryKey(),
  assetId: integer("asset_id").notNull().references(() => fixedAssets.id, { onDelete: "cascade" }),
  periodDate: date("period_date").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  assetIdx: index("idx_depreciation_entries_asset").on(table.assetId),
  // One run per asset per period — the same guardrail that makes "Run
  // depreciation for this period" safe to click more than once.
  assetPeriodUnique: uniqueIndex("uq_depreciation_entries_asset_period").on(table.assetId, table.periodDate),
}));

// ==================== Phase 14: Basic Payroll ====================
// Gross/deductions/net only — no PPh 21 progressive withholding or BPJS
// contribution-splitting engine in this pass (deductions are a single
// manually-entered number per employee per pay run, posted to one
// company-chosen liability account, e.g. "Income Tax Payable — Art. 21"
// if that's what they represent — the app doesn't compute the figure).
export const employees = pgTable("employees", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email"),
  position: text("position"),
  baseSalaryCents: bigint("base_salary_cents", { mode: "number" }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // Phase 20 (PPh 21 engine): NPWP drives the TER lookup (no-NPWP
  // employees are subject to a 20% withholding surcharge per PMK
  // 168/2023 — see src/lib/pph21.ts); ptkpStatus (marital/dependents
  // status, e.g. TK/0, K/2) selects which of the three TER categories
  // (A/B/C) applies to that employee's monthly gross income.
  npwp: text("npwp"),
  ptkpStatus: text("ptkp_status").notNull().default("TK0"),
}, (table) => ({
  companyIdx: index("idx_employees_company").on(table.companyId),
  ptkpStatusCheck: check("employees_ptkp_status_check", sql`${table.ptkpStatus} IN ('TK0','TK1','TK2','TK3','K0','K1','K2','K3')`),
}));

// One pay run posts one balanced entry for every employee in it at once:
// Dr Salary Expense (sum of gross) / Cr Salaries Payable (sum of net) /
// Cr the chosen deductions account (sum of deductions, only if > 0).
export const payRuns = pgTable("pay_runs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  periodLabel: text("period_label").notNull(),
  payDate: date("pay_date").notNull(),
  totalGrossCents: bigint("total_gross_cents", { mode: "number" }).notNull(),
  totalDeductionsCents: bigint("total_deductions_cents", { mode: "number" }).notNull().default(0),
  totalNetCents: bigint("total_net_cents", { mode: "number" }).notNull(),
  // 'Unpaid' | 'PartiallyPaid' | 'Paid' | 'Voided' — same convention as
  // invoices/bills, recomputed from SUM(pay_run_payments) each time.
  status: text("status").notNull().default("Unpaid"),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // Phase 20 (PPh 21 engine): the auto-computed TER withholding total for
  // this run, credited to Income Tax Payable — Art. 21 (2104) as its own
  // journal line, separate from the generic deductionsCents (which still
  // posts to whatever account the run chose, e.g. a BPJS clearing
  // account) — netCents already nets this out per employee.
  totalPph21Cents: bigint("total_pph21_cents", { mode: "number" }).notNull().default(0),
}, (table) => ({
  companyIdx: index("idx_pay_runs_company").on(table.companyId),
  statusCheck: check("pay_runs_status_check", sql`${table.status} IN ('Unpaid','PartiallyPaid','Paid','Voided')`),
}));

export const payslips = pgTable("payslips", {
  id: serial("id").primaryKey(),
  payRunId: integer("pay_run_id").notNull().references(() => payRuns.id, { onDelete: "cascade" }),
  employeeId: integer("employee_id").notNull().references(() => employees.id, { onDelete: "restrict" }),
  grossCents: bigint("gross_cents", { mode: "number" }).notNull(),
  deductionsCents: bigint("deductions_cents", { mode: "number" }).notNull().default(0),
  netCents: bigint("net_cents", { mode: "number" }).notNull(),
  notes: text("notes"),
  // Phase 20: this payslip's share of totalPph21Cents above — already
  // subtracted out of netCents, shown on the payslip so the employee can
  // see what was withheld.
  pph21Cents: bigint("pph21_cents", { mode: "number" }).notNull().default(0),
}, (table) => ({
  payRunIdx: index("idx_payslips_pay_run").on(table.payRunId),
}));

export const payRunPayments = pgTable("pay_run_payments", {
  id: serial("id").primaryKey(),
  payRunId: integer("pay_run_id").notNull().references(() => payRuns.id, { onDelete: "cascade" }),
  paymentDate: date("payment_date").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  paidFromAccountId: integer("paid_from_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  payRunIdx: index("idx_pay_run_payments_pay_run").on(table.payRunId),
}));

// ==================== Phase 15: Multi-currency (invoices/bills only) ====================
// A company-maintained daily rate table (source: Bank Indonesia's
// published rate — entered by an admin, not auto-fetched in this pass).
// invoices/bills gain a currency + the rate used; their existing *Cents
// columns keep meaning what they've always meant — the IDR-equivalent
// figure the ledger, payment-balance math, and every report already run
// on — so nothing downstream of those fields needs to change. The
// foreign-currency face amounts live in new foreign*Cents columns,
// display/document-only.
export const exchangeRates = pgTable("exchange_rates", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  currency: text("currency").notNull(),
  rateDate: date("rate_date").notNull(),
  // IDR per 1 unit of foreign currency, stored ×1,000,000 for precision
  // beyond 2dp (BI's published rate carries several decimal places) —
  // e.g. a rate of Rp15,750.25/USD is stored as 15750250000.
  rateToIdrMicros: bigint("rate_to_idr_micros", { mode: "number" }).notNull(),
  source: text("source").notNull().default("Bank Indonesia"),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_exchange_rates_company").on(table.companyId),
  companyCurrencyDateUnique: uniqueIndex("uq_exchange_rates_company_currency_date").on(table.companyId, table.currency, table.rateDate),
  currencyCheck: check("exchange_rates_currency_check", sql`${table.currency} IN ('USD','CNY','MYR','SGD','EUR')`),
}));

// ==================== Phase 17: Sales automation (Quotes, Recurring Invoices, Credit Notes) ====================

// ---------- quotes / quote_lines ----------
// Pre-accounting documents — creating/sending/accepting a quote posts
// nothing to the ledger. Only "Convert to invoice" posts, using the exact
// same Dr Accounts Receivable / Cr revenue(+VAT) pattern a normal invoice
// uses (see convertQuoteToInvoiceAction in quotes-actions.ts), at which
// point the quote is marked ConvertedToInvoice and linked via
// convertedInvoiceId. Mirrors invoices' shape (lines, PPN, multi-currency,
// optional inventory item/warehouse per line) so conversion is a straight
// copy of the quote's own figures rather than a re-entry.
export const quotes = pgTable("quotes", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
  quoteNumber: text("quote_number").notNull(),
  issueDate: date("issue_date").notNull(),
  expiryDate: date("expiry_date"),
  memo: text("memo"),
  subtotalCents: bigint("subtotal_cents", { mode: "number" }).notNull(),
  ppnCents: bigint("ppn_cents", { mode: "number" }).notNull().default(0),
  totalCents: bigint("total_cents", { mode: "number" }).notNull(),
  // 'Draft' | 'Sent' | 'Accepted' | 'Declined' | 'ConvertedToInvoice' | 'Voided'
  status: text("status").notNull().default("Draft"),
  convertedInvoiceId: integer("converted_invoice_id").references(() => invoices.id, { onDelete: "set null" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  currency: text("currency").notNull().default("IDR"),
  exchangeRateMicros: bigint("exchange_rate_micros", { mode: "number" }).notNull().default(1_000_000),
  foreignSubtotalCents: bigint("foreign_subtotal_cents", { mode: "number" }),
  foreignPpnCents: bigint("foreign_ppn_cents", { mode: "number" }),
  foreignTotalCents: bigint("foreign_total_cents", { mode: "number" }),
}, (table) => ({
  companyIdx: index("idx_quotes_company").on(table.companyId),
  customerIdx: index("idx_quotes_customer").on(table.customerId),
  numberUnique: uniqueIndex("uq_quotes_company_number").on(table.companyId, table.quoteNumber),
  statusCheck: check("quotes_status_check", sql`${table.status} IN ('Draft','Sent','Accepted','Declined','ConvertedToInvoice','Voided')`),
  currencyCheck: check("quotes_currency_check", sql`${table.currency} IN ('IDR','USD','CNY','MYR','SGD','EUR')`),
}));

export const quoteLines = pgTable("quote_lines", {
  id: serial("id").primaryKey(),
  quoteId: integer("quote_id").notNull().references(() => quotes.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: bigint("unit_price_cents", { mode: "number" }).notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  revenueAccountId: integer("revenue_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  sortOrder: integer("sort_order").notNull().default(0),
  itemId: integer("item_id").references(() => inventoryItems.id, { onDelete: "restrict" }),
  warehouseId: integer("warehouse_id").references(() => warehouses.id, { onDelete: "restrict" }),
}, (table) => ({
  quoteIdx: index("idx_quote_lines_quote").on(table.quoteId),
}));

// ---------- recurring_invoices / recurring_invoice_lines / recurring_invoice_runs ----------
// A saved template + schedule. "Generate due now" (generateDueRecurringAction
// in recurring-actions.ts) finds every Active template whose nextRunDate is
// on or before the chosen as-of date and posts a real invoice from it,
// exactly like a normal manual invoice, then advances nextRunDate by the
// template's frequency and logs a recurring_invoice_runs row. No background
// job runs this automatically in this pass — a person (or a scheduled task
// hitting this same action) triggers it, the same bulk-action pattern as
// Run Depreciation. Deliberately IDR-only and no inventory-item lines to
// keep generation side-effect-free (no FX-rate-missing or
// stock-insufficient failure silently skipping a scheduled invoice) — add
// item/currency support once real usage shows it's needed.
export const recurringInvoices = pgTable("recurring_invoices", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
  templateName: text("template_name").notNull(),
  frequency: text("frequency").notNull(),
  startDate: date("start_date").notNull(),
  nextRunDate: date("next_run_date").notNull(),
  endDate: date("end_date"),
  includePpn: boolean("include_ppn").notNull().default(false),
  ppnRatePercent: integer("ppn_rate_percent"),
  memo: text("memo"),
  status: text("status").notNull().default("Active"), // 'Active' | 'Paused' | 'Ended'
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_recurring_invoices_company").on(table.companyId),
  frequencyCheck: check("recurring_invoices_frequency_check", sql`${table.frequency} IN ('Weekly','Monthly','Quarterly','Yearly')`),
  statusCheck: check("recurring_invoices_status_check", sql`${table.status} IN ('Active','Paused','Ended')`),
}));

export const recurringInvoiceLines = pgTable("recurring_invoice_lines", {
  id: serial("id").primaryKey(),
  recurringInvoiceId: integer("recurring_invoice_id").notNull().references(() => recurringInvoices.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: bigint("unit_price_cents", { mode: "number" }).notNull(),
  revenueAccountId: integer("revenue_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  sortOrder: integer("sort_order").notNull().default(0),
}, (table) => ({
  recurringInvoiceIdx: index("idx_recurring_invoice_lines_recurring_invoice").on(table.recurringInvoiceId),
}));

export const recurringInvoiceRuns = pgTable("recurring_invoice_runs", {
  id: serial("id").primaryKey(),
  recurringInvoiceId: integer("recurring_invoice_id").notNull().references(() => recurringInvoices.id, { onDelete: "cascade" }),
  runDate: date("run_date").notNull(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  recurringInvoiceIdx: index("idx_recurring_invoice_runs_recurring_invoice").on(table.recurringInvoiceId),
}));

// ---------- recurring_bills / recurring_bill_lines / recurring_bill_runs ----------
// The purchase-side mirror of recurring invoices — same scoping choices
// (IDR-only, no item lines), same "Generate due now" bulk-action pattern.
export const recurringBills = pgTable("recurring_bills", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  vendorId: integer("vendor_id").notNull().references(() => vendors.id, { onDelete: "restrict" }),
  templateName: text("template_name").notNull(),
  frequency: text("frequency").notNull(),
  startDate: date("start_date").notNull(),
  nextRunDate: date("next_run_date").notNull(),
  endDate: date("end_date"),
  includePpn: boolean("include_ppn").notNull().default(false),
  ppnRatePercent: integer("ppn_rate_percent"),
  memo: text("memo"),
  status: text("status").notNull().default("Active"),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_recurring_bills_company").on(table.companyId),
  frequencyCheck: check("recurring_bills_frequency_check", sql`${table.frequency} IN ('Weekly','Monthly','Quarterly','Yearly')`),
  statusCheck: check("recurring_bills_status_check", sql`${table.status} IN ('Active','Paused','Ended')`),
}));

export const recurringBillLines = pgTable("recurring_bill_lines", {
  id: serial("id").primaryKey(),
  recurringBillId: integer("recurring_bill_id").notNull().references(() => recurringBills.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: bigint("unit_price_cents", { mode: "number" }).notNull(),
  expenseAccountId: integer("expense_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  sortOrder: integer("sort_order").notNull().default(0),
}, (table) => ({
  recurringBillIdx: index("idx_recurring_bill_lines_recurring_bill").on(table.recurringBillId),
}));

export const recurringBillRuns = pgTable("recurring_bill_runs", {
  id: serial("id").primaryKey(),
  recurringBillId: integer("recurring_bill_id").notNull().references(() => recurringBills.id, { onDelete: "cascade" }),
  runDate: date("run_date").notNull(),
  billId: integer("bill_id").notNull().references(() => bills.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  recurringBillIdx: index("idx_recurring_bill_runs_recurring_bill").on(table.recurringBillId),
}));

// ---------- credit_notes / credit_note_lines / credit_note_applications / credit_note_refunds ----------
// Issuing posts immediately, same "quick and real" philosophy as
// invoices/bills: Dr one line per credit line's revenue account (reversing
// revenue) + Dr VAT Output if PPN applies / Cr Accounts Receivable (the
// total) — this is the real reduction of what the customer owes, not
// deferred until "applied" (issuing a credit note is itself an
// AR-reducing event, same as it would be in a real ledger). Allocating a
// credit note against a specific invoice (creditNoteApplications) is
// bookkeeping only, no further journal entry — it records which invoice's
// balance this credit offsets, and that invoice's own status is
// recomputed the same way a cash payment would (see invoices-actions.ts /
// credit-notes-actions.ts). Any amount never allocated to an invoice can
// instead be refunded in cash (Dr Accounts Receivable / Cr the paid-from
// account), closing the credit note out. IDR-only and no inventory-item
// lines in this pass, same scoping choice as Recurring Invoices above.
export const creditNotes = pgTable("credit_notes", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
  creditNoteNumber: text("credit_note_number").notNull(),
  issueDate: date("issue_date").notNull(),
  memo: text("memo"),
  relatedInvoiceId: integer("related_invoice_id").references(() => invoices.id, { onDelete: "set null" }),
  subtotalCents: bigint("subtotal_cents", { mode: "number" }).notNull(),
  ppnCents: bigint("ppn_cents", { mode: "number" }).notNull().default(0),
  totalCents: bigint("total_cents", { mode: "number" }).notNull(),
  // 'Open' (some/all still unallocated) | 'Closed' (fully allocated and/or
  // refunded) | 'Voided'. Recomputed from SUM(applications)+SUM(refunds)
  // vs totalCents, the same derived-not-stored convention as invoice
  // status.
  status: text("status").notNull().default("Open"),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_credit_notes_company").on(table.companyId),
  customerIdx: index("idx_credit_notes_customer").on(table.customerId),
  numberUnique: uniqueIndex("uq_credit_notes_company_number").on(table.companyId, table.creditNoteNumber),
  statusCheck: check("credit_notes_status_check", sql`${table.status} IN ('Open','Closed','Voided')`),
}));

export const creditNoteLines = pgTable("credit_note_lines", {
  id: serial("id").primaryKey(),
  creditNoteId: integer("credit_note_id").notNull().references(() => creditNotes.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: bigint("unit_price_cents", { mode: "number" }).notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  revenueAccountId: integer("revenue_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  sortOrder: integer("sort_order").notNull().default(0),
}, (table) => ({
  creditNoteIdx: index("idx_credit_note_lines_credit_note").on(table.creditNoteId),
}));

export const creditNoteApplications = pgTable("credit_note_applications", {
  id: serial("id").primaryKey(),
  creditNoteId: integer("credit_note_id").notNull().references(() => creditNotes.id, { onDelete: "cascade" }),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "restrict" }),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  appliedDate: date("applied_date").notNull(),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  creditNoteIdx: index("idx_credit_note_applications_credit_note").on(table.creditNoteId),
  invoiceIdx: index("idx_credit_note_applications_invoice").on(table.invoiceId),
}));

export const creditNoteRefunds = pgTable("credit_note_refunds", {
  id: serial("id").primaryKey(),
  creditNoteId: integer("credit_note_id").notNull().references(() => creditNotes.id, { onDelete: "cascade" }),
  refundDate: date("refund_date").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  paidFromAccountId: integer("paid_from_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  creditNoteIdx: index("idx_credit_note_refunds_credit_note").on(table.creditNoteId),
}));

// ==================== Phase 18: Purchase automation (Purchase Orders, Expense Claims, Batch Bill Payments) ====================

// ---------- purchase_orders / purchase_order_lines ----------
// Mirrors Quotes on the purchase side: a pre-accounting document. "Convert
// to bill" posts a real bill from it (Dr expense/inventory account + VAT
// Input if PPN applies / Cr Accounts Payable), exactly like entering that
// bill by hand — see convertPurchaseOrderToBillAction in
// purchase-orders-actions.ts. Batch Bill Payments (Phase 18's third piece)
// needed no new table — it reuses bill_payments, posting several rows that
// share one journal_entry_id, see payBillsBatchAction in bills-actions.ts.
export const purchaseOrders = pgTable("purchase_orders", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  vendorId: integer("vendor_id").notNull().references(() => vendors.id, { onDelete: "restrict" }),
  poNumber: text("po_number").notNull(),
  issueDate: date("issue_date").notNull(),
  expectedDate: date("expected_date"),
  memo: text("memo"),
  subtotalCents: bigint("subtotal_cents", { mode: "number" }).notNull(),
  ppnCents: bigint("ppn_cents", { mode: "number" }).notNull().default(0),
  totalCents: bigint("total_cents", { mode: "number" }).notNull(),
  // 'Draft' | 'Sent' | 'ConvertedToBill' | 'Voided'
  status: text("status").notNull().default("Draft"),
  convertedBillId: integer("converted_bill_id").references(() => bills.id, { onDelete: "set null" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  currency: text("currency").notNull().default("IDR"),
  exchangeRateMicros: bigint("exchange_rate_micros", { mode: "number" }).notNull().default(1_000_000),
  foreignSubtotalCents: bigint("foreign_subtotal_cents", { mode: "number" }),
  foreignPpnCents: bigint("foreign_ppn_cents", { mode: "number" }),
  foreignTotalCents: bigint("foreign_total_cents", { mode: "number" }),
}, (table) => ({
  companyIdx: index("idx_purchase_orders_company").on(table.companyId),
  vendorIdx: index("idx_purchase_orders_vendor").on(table.vendorId),
  numberUnique: uniqueIndex("uq_purchase_orders_company_number").on(table.companyId, table.poNumber),
  statusCheck: check("purchase_orders_status_check", sql`${table.status} IN ('Draft','Sent','ConvertedToBill','Voided')`),
  currencyCheck: check("purchase_orders_currency_check", sql`${table.currency} IN ('IDR','USD','CNY','MYR','SGD','EUR')`),
}));

export const purchaseOrderLines = pgTable("purchase_order_lines", {
  id: serial("id").primaryKey(),
  purchaseOrderId: integer("purchase_order_id").notNull().references(() => purchaseOrders.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: bigint("unit_price_cents", { mode: "number" }).notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  expenseAccountId: integer("expense_account_id").references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  sortOrder: integer("sort_order").notNull().default(0),
  itemId: integer("item_id").references(() => inventoryItems.id, { onDelete: "restrict" }),
  warehouseId: integer("warehouse_id").references(() => warehouses.id, { onDelete: "restrict" }),
}, (table) => ({
  purchaseOrderIdx: index("idx_purchase_order_lines_purchase_order").on(table.purchaseOrderId),
}));

// ---------- expense_claims / expense_claim_lines / expense_claim_reimbursements ----------
// Employee-submitted reimbursable spend, distinct from a vendor Bill.
// Submitting records nothing to the ledger (it isn't yet the company's
// obligation). Approving posts Dr each line's expense account / Cr
// Accrued Expenses (2108 — the same clearing account Payroll already
// reuses for salaries payable) for the total, now a real liability.
// Reimbursing posts Dr Accrued Expenses / Cr the paid-from account, the
// same payment pattern as bills/pay runs, supporting partial
// reimbursement the same way. No receipt/file attachment or OCR in this
// pass — a line's `description` is where a receipt reference goes.
export const expenseClaims = pgTable("expense_claims", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  employeeId: integer("employee_id").notNull().references(() => employees.id, { onDelete: "restrict" }),
  claimNumber: text("claim_number").notNull(),
  claimDate: date("claim_date").notNull(),
  memo: text("memo"),
  totalCents: bigint("total_cents", { mode: "number" }).notNull(),
  // 'Submitted' | 'Approved' | 'Rejected' | 'PartiallyReimbursed' | 'Reimbursed' | 'Voided'
  status: text("status").notNull().default("Submitted"),
  approvalJournalEntryId: integer("approval_journal_entry_id").references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_expense_claims_company").on(table.companyId),
  employeeIdx: index("idx_expense_claims_employee").on(table.employeeId),
  numberUnique: uniqueIndex("uq_expense_claims_company_number").on(table.companyId, table.claimNumber),
  statusCheck: check("expense_claims_status_check", sql`${table.status} IN ('Submitted','Approved','Rejected','PartiallyReimbursed','Reimbursed','Voided')`),
}));

export const expenseClaimLines = pgTable("expense_claim_lines", {
  id: serial("id").primaryKey(),
  expenseClaimId: integer("expense_claim_id").notNull().references(() => expenseClaims.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  expenseAccountId: integer("expense_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
}, (table) => ({
  expenseClaimIdx: index("idx_expense_claim_lines_expense_claim").on(table.expenseClaimId),
}));

export const expenseClaimReimbursements = pgTable("expense_claim_reimbursements", {
  id: serial("id").primaryKey(),
  expenseClaimId: integer("expense_claim_id").notNull().references(() => expenseClaims.id, { onDelete: "cascade" }),
  paymentDate: date("payment_date").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  paidFromAccountId: integer("paid_from_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  expenseClaimIdx: index("idx_expense_claim_reimbursements_expense_claim").on(table.expenseClaimId),
}));

// ==================== Phase 19: Operational gaps (attachments, role-based permissions, audit trail) ====================
// File/receipt attachments (invoices, bills, expense claims). Same
// storage pattern as the company logo (src/components/branding/
// logo-uploader.tsx): a base64 data: URL in a text column — no S3/blob
// service configured for this app, and receipts are small enough
// (MAX_ATTACHMENT_BYTES in attachments-actions.ts) that this is the
// "quick and real" choice over standing up object storage. entityType/
// entityId is a lightweight polymorphic reference rather than three
// nullable FK columns, since the set of attachable documents will keep
// growing; there's no DB-level FK to enforce entityId's validity, so
// every read/write goes through attachments-actions.ts which re-checks
// the parent row's companyId itself (never trust entityId alone).
export const attachments = pgTable("attachments", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id").notNull(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  dataUrl: text("data_url"),
  objectKey: text("object_key"),
  uploadedByUserId: text("uploaded_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  uploadedByName: text("uploaded_by_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  entityIdx: index("idx_attachments_entity").on(table.entityType, table.entityId),
  companyIdx: index("idx_attachments_company").on(table.companyId),
  entityTypeCheck: check("attachments_entity_type_check", sql`${table.entityType} IN ('invoice','bill','expense_claim')`),
}));

// ==================== Phase 20: Tier 1 — Indonesian tax compliance & QRIS ====================
// Three independent additions (see the "Beyond Xero" roadmap): (1) a PPh
// 21/23/Final UMKM withholding-tax engine posting to the liability/expense
// accounts already seeded by src/lib/coa.ts (2104/2105/2107/7102) — see
// the new columns on employees/payslips/pay_runs/bills above and
// src/lib/pph21.ts; (2) Coretax e-Faktur generation — data model + filing
// UI only, no live DJP/ASP submission wired up (efakturDocuments below,
// "Filed" is a simulated status transition, not a network call); (3) a
// provider-agnostic QRIS/payment-gateway layer (paymentProviderConfigs +
// paymentRequests) with a working mock/sandbox provider so the invoice
// payment flow demos end-to-end without committing to a specific gateway.

// ---------- Company-level tax settings (1:1 with companies) ----------
export const companyTaxSettings = pgTable("company_tax_settings", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }).unique(),
  npwp: text("npwp"),
  // PKP = Pengusaha Kena Pajak (VAT-registered) — affects e-Faktur
  // transaction-code defaults and whether PPN is expected on sales.
  isPkp: boolean("is_pkp").notNull().default(false),
  // Elects the PP 23/2018 (now PP 55/2022) 0.5% final tax on gross
  // monthly turnover instead of standard progressive/corporate PPh —
  // gates the "PPh Final UMKM" report from computing/posting anything.
  pphFinalUmkmEnabled: boolean("pph_final_umkm_enabled").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- PPh Final UMKM (0.5% of monthly gross turnover) ----------
// One record per company per calendar month — computed from that month's
// non-voided invoice subtotals (see pph-final-umkm-actions.ts), posted as
// Dr Final Income Tax Expense (7102) / Cr Final Income Tax Payable (2107)
// the moment it's calculated, then paid off exactly like a bill.
export const pphFinalUmkmRecords = pgTable("pph_final_umkm_records", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  periodMonth: date("period_month").notNull(), // always the 1st of the month
  grossRevenueCents: bigint("gross_revenue_cents", { mode: "number" }).notNull(),
  taxRateBps: integer("tax_rate_bps").notNull().default(50), // 0.5%
  taxCents: bigint("tax_cents", { mode: "number" }).notNull(),
  status: text("status").notNull().default("Unpaid"),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_pph_final_umkm_company").on(table.companyId),
  // One calculation per company per month — "Calculate" is safe to load
  // twice, the second visit just shows the existing record.
  periodUnique: uniqueIndex("uq_pph_final_umkm_company_period").on(table.companyId, table.periodMonth),
  statusCheck: check("pph_final_umkm_status_check", sql`${table.status} IN ('Unpaid','Paid','Voided')`),
}));

export const pphFinalUmkmPayments = pgTable("pph_final_umkm_payments", {
  id: serial("id").primaryKey(),
  recordId: integer("record_id").notNull().references(() => pphFinalUmkmRecords.id, { onDelete: "cascade" }),
  paymentDate: date("payment_date").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  paidFromAccountId: integer("paid_from_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  recordIdx: index("idx_pph_final_umkm_payments_record").on(table.recordId),
}));

// ---------- Coretax e-Faktur documents ----------
// One row per generated e-Faktur, tied to the invoice it was generated
// from. Not unique on invoiceId: a Faktur Pengganti (replacement,
// e.g. after a price correction) inserts a NEW row with
// replacesEfakturId pointing at the old one, which is itself marked
// 'Replaced' — so an invoice's history is the chain, and "the current
// one" is whichever non-Replaced/non-Cancelled row has the highest id.
export const efakturDocuments = pgTable("efaktur_documents", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  // '01' domestic to PKP · '02'/'03' government treasury · '04' other DPP
  // basis · '06' to non-PKP end consumer · '07' export/VAT-facility ·
  // '08' VAT-exempt facility · '09' leased-asset transfer.
  transactionCode: text("transaction_code").notNull().default("01"),
  // Nomor Seri Faktur Pajak (NSFP) — DJP-assigned on "filing". Null until
  // then. Format mocked as 010.XXX-XX.XXXXXXXX in the filing action, see
  // src/lib/efaktur.ts — no real NSFP block is ever requested from DJP.
  fakturNumber: text("faktur_number"),
  buyerNpwp: text("buyer_npwp"),
  buyerNik: text("buyer_nik"),
  buyerName: text("buyer_name").notNull(),
  buyerAddress: text("buyer_address"),
  dppCents: bigint("dpp_cents", { mode: "number" }).notNull(),
  ppnCents: bigint("ppn_cents", { mode: "number" }).notNull(),
  ppnRateBps: integer("ppn_rate_bps").notNull().default(1100),
  status: text("status").notNull().default("Draft"),
  // The generated Coretax-shaped JSON payload (invoice → e-Faktur field
  // mapping per PMK 81/2024), captured at generation time and again
  // whenever the document is (re)filed — inspectable from the UI, never
  // actually transmitted (see the file-level comment above).
  payloadJson: text("payload_json"),
  filedAt: timestamp("filed_at", { withTimezone: true }),
  filedByUserId: text("filed_by_user_id").references(() => users.id, { onDelete: "set null" }),
  replacesEfakturId: integer("replaces_efaktur_id"),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_efaktur_company").on(table.companyId),
  invoiceIdx: index("idx_efaktur_invoice").on(table.invoiceId),
  transactionCodeCheck: check("efaktur_transaction_code_check", sql`${table.transactionCode} IN ('01','02','03','04','06','07','08','09')`),
  statusCheck: check("efaktur_status_check", sql`${table.status} IN ('Draft','ReadyToFile','Filed','Replaced','Cancelled')`),
}));

// ---------- Provider-agnostic payment gateway (QRIS) ----------
// One config per company selecting which PaymentProvider implementation
// (src/lib/payment-provider.ts) invoice QR payments use — only 'mock' is
// actually wired up (a working sandbox that demos the full flow without
// committing to Xendit/Midtrans/etc — see the Tier 1 scoping decision),
// the other values are accepted so a real gateway can be dropped in later
// without another migration.
export const paymentProviderConfigs = pgTable("payment_provider_configs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }).unique(),
  provider: text("provider").notNull().default("mock"),
  merchantName: text("merchant_name"),
  // Which account a paid QRIS request deposits into — mirrors invoice
  // payments' depositToAccountId, just company-configured once instead of
  // chosen per payment.
  depositAccountId: integer("deposit_account_id").references(() => chartOfAccounts.id, { onDelete: "set null" }),
  isActive: boolean("is_active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  providerCheck: check("payment_provider_configs_provider_check", sql`${table.provider} IN ('mock','xendit','midtrans')`),
}));

// One row per QR code generated for an invoice. Paying it (via the mock
// provider's "Simulate payment received" control, standing in for a real
// gateway's webhook) inserts a normal invoicePayments row through the
// same posting path recordInvoicePaymentAction uses, and links back here
// via invoicePaymentId — a paid QRIS request is indistinguishable from
// any other invoice payment everywhere except this table.
export const paymentRequests = pgTable("payment_requests", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  providerReferenceId: text("provider_reference_id").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  status: text("status").notNull().default("Pending"),
  qrPayloadText: text("qr_payload_text").notNull(),
  qrImageDataUrl: text("qr_image_data_url"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  invoicePaymentId: integer("invoice_payment_id").references(() => invoicePayments.id, { onDelete: "set null" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_payment_requests_company").on(table.companyId),
  invoiceIdx: index("idx_payment_requests_invoice").on(table.invoiceId),
  statusCheck: check("payment_requests_status_check", sql`${table.status} IN ('Pending','Paid','Expired','Cancelled')`),
}));

// ==================== Tier 2 (Beyond Xero roadmap): live bank feeds
// (mock aggregator) + marketplace settlement sync (mock connector) ====
// Both follow the exact provider-agnostic seam pattern established by
// Tier 1's paymentProviderConfigs/paymentRequests above: a config table
// selecting an implementation of src/lib/bank-feed-provider.ts or
// src/lib/marketplace-connector.ts (only "mock" is wired up today), and
// a staged-data table the UI reviews before anything touches the
// ledger. See reconciliation-actions.ts / bank-feed-actions.ts and
// marketplace-actions.ts for the posting logic.

// ---------- Live bank feeds ----------
// One config per (company, bank/cash account) selecting the feed
// provider for that account. Pulling the feed inserts new
// bank_feed_transactions rows (deduped per provider transaction id);
// nothing clears a ledger line until the user reviews and confirms a
// match, exactly like the existing CSV-paste reconciliation flow.
export const bankFeedProviderConfigs = pgTable("bank_feed_provider_configs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  coaAccountId: integer("coa_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().default("mock"),
  bankName: text("bank_name"),
  accountNumberMasked: text("account_number_masked"),
  isActive: boolean("is_active").notNull().default(true),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_bank_feed_provider_configs_company").on(table.companyId),
  companyAccountUnique: uniqueIndex("uq_bank_feed_provider_configs_company_account").on(table.companyId, table.coaAccountId),
  providerCheck: check("bank_feed_provider_configs_provider_check", sql`${table.provider} IN ('mock','brick','moota')`),
}));

export const bankFeedTransactions = pgTable("bank_feed_transactions", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  coaAccountId: integer("coa_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  providerTransactionId: text("provider_transaction_id").notNull(),
  transactionDate: date("transaction_date").notNull(),
  description: text("description").notNull(),
  // Signed: positive = money in (debit to the bank account), negative =
  // money out (credit) — same convention as UnclearedLineRow/CSV rows.
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  status: text("status").notNull().default("Unmatched"),
  matchedJournalEntryLineId: integer("matched_journal_entry_line_id").references(() => journalEntryLines.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyAccountIdx: index("idx_bank_feed_transactions_company_account").on(table.companyId, table.coaAccountId),
  dedupeUnique: uniqueIndex("uq_bank_feed_transactions_company_account_provider_txn").on(
    table.companyId,
    table.coaAccountId,
    table.providerTransactionId,
  ),
  statusCheck: check("bank_feed_transactions_status_check", sql`${table.status} IN ('Unmatched','Matched','Ignored')`),
}));

// ---------- Marketplace settlement sync ----------
// One config per (company, marketplace) naming which revenue, platform
// -fee expense, and deposit accounts a posted settlement books against.
// Pulling stages marketplace_settlements rows; "Post" books a single
// balanced journal entry per settlement — Dr deposit account (net
// payout) + Dr fee expense account (commission + other fees) = Cr
// revenue account (gross sale) — see marketplace-actions.ts.
export const marketplaceConnectorConfigs = pgTable("marketplace_connector_configs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  marketplace: text("marketplace").notNull(),
  provider: text("provider").notNull().default("mock"),
  storeName: text("store_name"),
  revenueAccountId: integer("revenue_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  feeExpenseAccountId: integer("fee_expense_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  depositAccountId: integer("deposit_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  isActive: boolean("is_active").notNull().default(true),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_marketplace_connector_configs_company").on(table.companyId),
  companyMarketplaceUnique: uniqueIndex("uq_marketplace_connector_configs_company_marketplace").on(table.companyId, table.marketplace),
  marketplaceCheck: check("marketplace_connector_configs_marketplace_check", sql`${table.marketplace} IN ('shopee','tokopedia','tiktok_shop')`),
  providerCheck: check("marketplace_connector_configs_provider_check", sql`${table.provider} IN ('mock')`),
}));

export const marketplaceSettlements = pgTable("marketplace_settlements", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  marketplace: text("marketplace").notNull(),
  providerSettlementId: text("provider_settlement_id").notNull(),
  settlementDate: date("settlement_date").notNull(),
  orderReference: text("order_reference").notNull(),
  grossSalesCents: bigint("gross_sales_cents", { mode: "number" }).notNull(),
  commissionFeeCents: bigint("commission_fee_cents", { mode: "number" }).notNull(),
  otherFeeCents: bigint("other_fee_cents", { mode: "number" }).notNull().default(0),
  netPayoutCents: bigint("net_payout_cents", { mode: "number" }).notNull(),
  status: text("status").notNull().default("Pending"),
  journalEntryId: integer("journal_entry_id").references(() => journalEntries.id, { onDelete: "restrict" }),
  postedByUserId: text("posted_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyMarketplaceIdx: index("idx_marketplace_settlements_company_marketplace").on(table.companyId, table.marketplace),
  dedupeUnique: uniqueIndex("uq_marketplace_settlements_company_marketplace_provider_id").on(
    table.companyId,
    table.marketplace,
    table.providerSettlementId,
  ),
  statusCheck: check("marketplace_settlements_status_check", sql`${table.status} IN ('Pending','Posted','Ignored')`),
}));

// ---------- Delivery-platform settlement sync (Phase 28) ----------
// GoFood, GrabFood — same provider-agnostic seam as bank feeds and
// marketplace settlement sync just above: a config table naming which
// revenue, platform-fee expense, and deposit accounts a posted payout
// books against, and a staged-data table the user reviews before
// anything touches the ledger. This mirrors marketplaceConnectorConfigs
// / marketplaceSettlements deliberately (same shape, new provider) —
// a delivery-platform payout is settled by the platform after the fact
// exactly like a marketplace payout is, so it gets the same
// stage-then-post treatment rather than trying to intake delivery
// orders live into pos_orders (a materially different, order-intake
// problem, not attempted this phase). See delivery-connector.ts /
// delivery-actions.ts for the provider seam and posting logic.
export const deliveryProviderConfigs = pgTable("delivery_provider_configs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(),
  provider: text("provider").notNull().default("mock"),
  storeName: text("store_name"),
  revenueAccountId: integer("revenue_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  feeExpenseAccountId: integer("fee_expense_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  depositAccountId: integer("deposit_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  isActive: boolean("is_active").notNull().default(true),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_delivery_provider_configs_company").on(table.companyId),
  companyPlatformUnique: uniqueIndex("uq_delivery_provider_configs_company_platform").on(table.companyId, table.platform),
  platformCheck: check("delivery_provider_configs_platform_check", sql`${table.platform} IN ('gofood','grabfood')`),
  providerCheck: check("delivery_provider_configs_provider_check", sql`${table.provider} IN ('mock')`),
}));

export const deliverySettlements = pgTable("delivery_settlements", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(),
  providerSettlementId: text("provider_settlement_id").notNull(),
  settlementDate: date("settlement_date").notNull(),
  orderReference: text("order_reference").notNull(),
  grossSalesCents: bigint("gross_sales_cents", { mode: "number" }).notNull(),
  commissionFeeCents: bigint("commission_fee_cents", { mode: "number" }).notNull(),
  otherFeeCents: bigint("other_fee_cents", { mode: "number" }).notNull().default(0),
  netPayoutCents: bigint("net_payout_cents", { mode: "number" }).notNull(),
  status: text("status").notNull().default("Pending"),
  journalEntryId: integer("journal_entry_id").references(() => journalEntries.id, { onDelete: "restrict" }),
  postedByUserId: text("posted_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyPlatformIdx: index("idx_delivery_settlements_company_platform").on(table.companyId, table.platform),
  dedupeUnique: uniqueIndex("uq_delivery_settlements_company_platform_provider_id").on(
    table.companyId,
    table.platform,
    table.providerSettlementId,
  ),
  statusCheck: check("delivery_settlements_status_check", sql`${table.status} IN ('Pending','Posted','Ignored')`),
}));

// ---------- SAK EMKM statement notes (task #131, "The Table Stakes") ----------
// The free-text "Catatan atas Laporan Keuangan" (Notes to the Financial
// Statements) content a Client Admin/Accountant composes per fiscal
// year — SAK EMKM para 3.12 requires at minimum a SAK-EMKM-compliance
// statement and an accounting-policy summary (both rendered as fixed
// boilerplate by src/lib/sak-emkm-pdf.ts, not stored here) plus
// narrative detail on specific line items, which is genuinely
// company/period-specific and belongs in the database so it survives
// between visits and re-downloads rather than being retyped every time.
// One row per company per fiscal year, same fiscalYear-scoping pattern
// as companyBudgetLines above.
export const financialStatementNotes = pgTable("financial_statement_notes", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  fiscalYear: text("fiscal_year").notNull(),
  notesText: text("notes_text").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyFiscalUnique: uniqueIndex("uq_financial_statement_notes_company_fy").on(table.companyId, table.fiscalYear),
}));

// ==================== Phase 22: Point of Sale (Restaurant & Cafe) ====================
// User request: "Nalara Finansial POS System for Hotel Restaurant Cafe",
// scoped via AskUserQuestion to: build it into this app (not a separate
// spec/mockup), Restaurant & Cafe first (hotel room-charge folio billing
// deferred to a later phase), Core sales + integration depth — menu/
// items, order entry, checkout, auto stock deduction/COGS, auto sales
// journal posting — no table/floor layout or shift/cash-drawer
// management in this pass.
//
// A sale posts immediately at checkout, same "quick and real" posting
// philosophy as every other module here (Log Spend, Invoices, Bills):
// one balanced entry, Dr the chosen Cash/Bank account (the till the
// payment landed in) / Cr each line's revenue account / Cr VAT Output
// if PPN applies, exactly like an invoice except the "receivable" step
// is skipped, since a POS sale is paid in full at the counter. A line
// that sells a tracked inventoryItem also posts a second COGS entry and
// an inventory_movements Issue row, reusing applyStockMovement() from
// inventory-actions.ts, the same pattern invoice lines already use.
// Voiding a completed order reverses only the sale entry (via
// voidJournalEntry) and marks the order Voided — it deliberately does
// NOT reverse any COGS entry or restore stock, matching the existing,
// already-accepted limitation on invoice void (see voidInvoiceAction)
// rather than inventing a new, untested reversal path.
//
// Indonesian restaurants/hotels typically charge PB1 (a regional
// restaurant/hotel tax collected by local government), not PPN — PB1 is
// NOT modeled here. The PPN toggle below reuses the same VAT Output
// (2103) mechanism Invoices already use, so a company that is itself
// PPN-registered can still charge it; PB1 support is a natural next
// phase once requested.

export const posCategories = pgTable("pos_categories", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  // Kitchen Display station (Phase 31) — a free-text label like
  // "Kitchen", "Bar", "Dessert", "Grill" that groups this category's
  // items into one of the Kitchen Display's color-coded queues (see
  // kitchen-board.tsx). Defaults to "Kitchen" so every category created
  // before this phase (and any new one that doesn't care) still shows
  // up correctly with no migration backfill needed.
  station: text("station").notNull().default("Kitchen"),
  // Course this category belongs to (Phase 35, P4): Starter | Main | Dessert.
  // Order lines snapshot it so a later category change never rewrites history;
  // the Kitchen Display groups each ticket's lines by course.
  course: text("course").notNull().default("Main"),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_pos_categories_company").on(table.companyId),
}));

export const posMenuItems = pgTable("pos_menu_items", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  categoryId: integer("category_id").references(() => posCategories.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  priceCents: bigint("price_cents", { mode: "number" }).notNull(),
  // Which Revenue account a sale of this item credits — usually the
  // CoA's shared "Sales Revenue" (4101), but stored per item so a
  // hotel/restaurant/cafe combo can split e.g. F&B vs. Room Service
  // revenue later.
  revenueAccountId: integer("revenue_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  // Whether this item's sale price includes PPN when the order-level PPN
  // toggle is on — lets a menu mix taxable and non-taxable items (e.g. a
  // service charge line vs. a delivery fee) in one order.
  isTaxable: boolean("is_taxable").notNull().default(true),
  // True for menu rows imported from the old HoReCa app for historical
  // reporting only (Phase 35 P4). Imported items are hidden from the sale
  // menus (terminal/floor/kiosk) so history never becomes orderable again.
  isImported: boolean("is_imported").notNull().default(false),
  // Optional link into Inventory (Phase 12): when set, selling this item
  // also issues that quantity of stock and posts COGS at the item's
  // current moving-average cost, exactly like an invoice line's optional
  // itemId/warehouseId. Both columns are set together or not at all
  // (enforced in the action layer, not the DB) — a plain menu item with
  // neither behaves as a pure "service" sale (no stock effect), which is
  // the right default for most restaurant/cafe menu items whose
  // ingredient-level stock isn't tracked individually.
  itemId: integer("item_id").references(() => inventoryItems.id, { onDelete: "restrict" }),
  warehouseId: integer("warehouse_id").references(() => warehouses.id, { onDelete: "restrict" }),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_pos_menu_items_company").on(table.companyId),
  categoryIdx: index("idx_pos_menu_items_category").on(table.categoryId),
}));

// A physical table on the floor, scoped to one outlet (Phase 26). status
// is a live convenience flag for the Floor screen, the real source of
// truth for whether a table is actually busy is whether it has an
// open pos_orders row, this column just avoids a join for the common
// "show me the floor" query and gets corrected any time a table's
// order opens/closes/moves, see pos-actions.ts.
export const posTables = pgTable("pos_tables", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  // Free-text floor zone ("Main Floor", "Patio", "Bar") rather than a
  // visual canvas with x/y coordinates, a lightweight grouping is
  // enough to be useful and a full drag-and-drop floor plan editor is a
  // natural next step, not this pass.
  section: text("section"),
  seats: integer("seats"),
  // Visual-only (Phase 30) — which shape floor-grid.tsx renders this
  // tile as (round/square/rectangle), purely cosmetic to look like an
  // actual restaurant floor rather than plain buttons. Not a position,
  // see the section comment above: still no x/y canvas.
  shape: text("shape").notNull().default("square"),
  // Free-form floor-plan position as percentages of the uploaded layout
  // image (0-100); null until the outlet has a photo layout and this table
  // has been placed on it. See posFloorLayouts below.
  floorX: real("floor_x"),
  floorY: real("floor_y"),
  rotation: real("rotation").notNull().default(0),
  status: text("status").notNull().default("Available"),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_pos_tables_company").on(table.companyId),
  warehouseIdx: index("idx_pos_tables_warehouse").on(table.warehouseId),
  statusCheck: check("pos_tables_status_check", sql`${table.status} IN ('Available','Occupied','NeedsBill','Reserved')`),
  shapeCheck: check("pos_tables_shape_check", sql`${table.shape} IN ('square','round','rectangle')`),
}));

// ---------- pos_settings (Phase 37) ----------
// Per-outlet POS configuration: which tax applies (PB1 restaurant tax / PPN /
// none) and at what rate, whether menu prices include tax, whether the guest
// count (pax) must be captured, shift style, and the receipt profile shown by
// the browser-print receipt page. One row per outlet; defaults apply otherwise.
export const posSettings = pgTable("pos_settings", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "cascade" }),
  taxMode: text("tax_mode").notNull().default("PB1"),
  taxRateBps: integer("tax_rate_bps").notNull().default(1000),
  pricesIncludeTax: boolean("prices_include_tax").notNull().default(false),
  serviceChargeBps: integer("service_charge_bps").notNull().default(0),
  paxRequired: boolean("pax_required").notNull().default(true),
  shiftMode: text("shift_mode").notNull().default("daily"),
  receiptHeader: text("receipt_header"),
  receiptFooter: text("receipt_footer"),
  receiptMapsUrl: text("receipt_maps_url"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  warehouseUnique: uniqueIndex("uq_pos_settings_warehouse").on(table.warehouseId),
  companyIdx: index("idx_pos_settings_company").on(table.companyId),
  taxModeCheck: check("pos_settings_tax_mode_check", sql`${table.taxMode} IN ('PB1','PPN','NONE')`),
  shiftModeCheck: check("pos_settings_shift_mode_check", sql`${table.shiftMode} IN ('daily','per_shift')`),
}));

// ---------- pos_shifts (Phase 38) ----------
// Cashier shift: any member opens a shift with the drawer float, serves, then
// closes it with a counted-cash figure. Expected cash comes from completed Cash
// sales between openedAt and closedAt; the variance is stored for the X/Z report.
export const posShifts = pgTable("pos_shifts", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("Open"),
  openedByUserId: text("opened_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  openedByName: text("opened_by_name").notNull(),
  openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
  openingFloatCents: bigint("opening_float_cents", { mode: "number" }).notNull().default(0),
  closedByUserId: text("closed_by_user_id").references(() => users.id, { onDelete: "restrict" }),
  closedByName: text("closed_by_name"),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  countedCashCents: bigint("counted_cash_cents", { mode: "number" }),
  expectedCashCents: bigint("expected_cash_cents", { mode: "number" }),
  varianceCents: bigint("variance_cents", { mode: "number" }),
  notes: text("notes"),
}, (table) => ({
  companyIdx: index("idx_pos_shifts_company").on(table.companyId),
  warehouseIdx: index("idx_pos_shifts_warehouse").on(table.warehouseId),
  openIdx: index("idx_pos_shifts_open").on(table.companyId, table.warehouseId).where(sql`${table.status} = 'Open'`),
  historyIdx: index("idx_pos_shifts_history").on(table.companyId, table.warehouseId, table.closedAt).where(sql`${table.status} = 'Closed'`),
  statusCheck: check("pos_shifts_status_check", sql`${table.status} IN ('Open','Closed')`),
}));

// ---------- pos_floor_layouts (photo floor plan, Phase 36) ----------
// One uploaded photo/sketch of an outlet's floor. Tables store their x/y as
// percentages of this image, so the Floor tab can render the real room and
// waiters tap tables where they actually stand.
export const posFloorLayouts = pgTable("pos_floor_layouts", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "cascade" }),
  imageData: text("image_data").notNull(),
  imageWidth: integer("image_width").notNull().default(0),
  imageHeight: integer("image_height").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  warehouseUnique: uniqueIndex("uq_pos_floor_layouts_warehouse").on(table.warehouseId),
  companyIdx: index("idx_pos_floor_layouts_company").on(table.companyId),
}));


// One row per sale, open or settled. Phase 22 shipped this as a
// single-shot, pay-immediately record; Phase 26 (Table/Floor + Kitchen
// Display + Kiosk) turned it into a running tab: a table (or a
// takeaway/kiosk ticket with no table) opens an order in 'Open' status
// with no payment fields set yet, lines get added and sent to the
// kitchen incrementally, and the payment/journal/stock-issue side (the
// part Phase 22 already got right) only happens at settle time, see
// settlePosOrderAction in pos-actions.ts. orderLabel is now an optional
// free note ("extra napkins", a walk-in's name), the table itself is
// the structured identifier.
export const posOrders = pgTable("pos_orders", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  // Which outlet this sale happened at (Phase 26). NOT NULL, every sale
  // belongs to exactly one physical location even in a single-outlet
  // company, matching how warehouseId already works on inventory rows.
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "restrict" }),
  // Nullable: a takeaway sale or a counter-service kiosk order has no
  // table. Set for a dine-in tab; see also posTables above.
  tableId: integer("table_id").references(() => posTables.id, { onDelete: "restrict" }),
  // Guest count captured when the tab is opened (pax required, Phase 37).
  covers: integer("covers"),
  orderNumber: text("order_number").notNull(),
  orderLabel: text("order_label"),
  // Where this order was opened from, for reporting/audit — a Kiosk
  // order has no createdByUserId (see below), a real customer, not a
  // logged-in staff member, opened it.
  source: text("source").notNull().default("Terminal"),
  // Historical data imported from the old standalone HoReCa app (Phase 34, P3).
  // Imported rows are analytics history only: they never post journal entries,
  // never count toward a cash-drawer close, and can be identified/filtered.
  isImported: boolean("is_imported").notNull().default(false),
  externalRef: text("external_ref"),
  subtotalCents: bigint("subtotal_cents", { mode: "number" }).notNull().default(0),
  discountCents: bigint("discount_cents", { mode: "number" }).notNull().default(0),
  ppnCents: bigint("ppn_cents", { mode: "number" }).notNull().default(0),
  totalCents: bigint("total_cents", { mode: "number" }).notNull().default(0),
  // The next four columns stay null for the life of an Open tab and get
  // set together, exactly once, at settle time (see settlePosOrderAction).
  paymentMethod: text("payment_method"),
  // Which Asset account the payment landed in, the till/cash drawer for
  // Cash, or a bank/merchant-settlement account for Card/QRIS/Other.
  depositAccountId: integer("deposit_account_id").references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  journalEntryId: integer("journal_entry_id").references(() => journalEntries.id, { onDelete: "restrict" }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  status: text("status").notNull().default("Open"),
  // Nullable (Phase 26): a Kiosk order has no logged-in staff member.
  createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "cascade" }),
  // Loyalty program (Phase 27). Nullable: most sales still have no
  // customer attached (walk-up counter service, a kiosk order nobody
  // identified). Set at settle time only, same timing as
  // paymentMethod/depositAccountId below. onDelete "set null" rather
  // than "restrict": deleting a customer record should never block
  // deleting/archiving old sales history.
  customerId: integer("customer_id").references(() => customers.id, { onDelete: "set null" }),
  loyaltyPointsEarned: integer("loyalty_points_earned").notNull().default(0),
  loyaltyPointsRedeemed: integer("loyalty_points_redeemed").notNull().default(0),
  // Table merge (Phase 31). Set when this order was merged into another
  // still-open tab (see mergeTableAction in pos-actions.ts) — the
  // order's own lines move onto the target and it becomes status
  // 'Merged'; this column is just the audit trail pointing at where
  // they went. Self-referencing FK, nullable, "set null" so
  // deleting/archiving the target order later never blocks this row.
  mergedIntoOrderId: integer("merged_into_order_id").references((): AnyPgColumn => posOrders.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_pos_orders_company").on(table.companyId),
  warehouseIdx: index("idx_pos_orders_warehouse").on(table.warehouseId),
  reportIdx: index("idx_pos_orders_report").on(table.companyId, table.warehouseId, table.closedAt),
  nativeReportIdx: index("idx_pos_orders_native_report")
    .on(table.companyId, table.warehouseId, table.closedAt)
    .where(sql`${table.status} = 'Completed' AND ${table.isImported} = false`),
  importedReportIdx: index("idx_pos_orders_imported_report").on(table.companyId, table.warehouseId, table.closedAt).where(sql`${table.isImported} = true`),
  openIdx: index("idx_pos_orders_open").on(table.companyId, table.warehouseId).where(sql`${table.status} = 'Open'`),
  historyIdx: index("idx_pos_orders_history").on(table.companyId, table.warehouseId, table.createdAt),
  tableIdx: index("idx_pos_orders_table").on(table.tableId),
  customerIdx: index("idx_pos_orders_customer").on(table.customerId),
  numberUnique: uniqueIndex("uq_pos_orders_company_number").on(table.companyId, table.orderNumber),
  statusCheck: check("pos_orders_status_check", sql`${table.status} IN ('Open','Completed','Voided','Cancelled','Merged')`),
  sourceCheck: check("pos_orders_source_check", sql`${table.source} IN ('Terminal','Kiosk')`),
  paymentMethodCheck: check("pos_orders_payment_method_check", sql`${table.paymentMethod} IS NULL OR ${table.paymentMethod} IN ('Cash','Card','QRIS','Other')`),
}));

export const posOrderLines = pgTable("pos_order_lines", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => posOrders.id, { onDelete: "cascade" }),
  menuItemId: integer("menu_item_id").notNull().references(() => posMenuItems.id, { onDelete: "restrict" }),
  // Snapshot of the menu item's name/price at sale time, so a later menu
  // price change never rewrites history, same principle as an invoice
  // line's own description/unitPriceCents.
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: bigint("unit_price_cents", { mode: "number" }).notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  revenueAccountId: integer("revenue_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  itemId: integer("item_id").references(() => inventoryItems.id, { onDelete: "restrict" }),
  warehouseId: integer("warehouse_id").references(() => warehouses.id, { onDelete: "restrict" }),
  sortOrder: integer("sort_order").notNull().default(0),
  // Kitchen ticket lifecycle (Phase 26). 'New': added to the tab but not
  // sent yet, a waiter can still freely edit/remove it. 'Sent': visible
  // on the Kitchen Display. 'Preparing'/'Ready' are set by kitchen
  // staff, 'Served' by floor staff once it's delivered to the table.
  kitchenStatus: text("kitchen_status").notNull().default("New"),
  // Snapshot of the menu category's course at the time the line was added
  // (P4 course timing). 'Starter' | 'Main' | 'Dessert'.
  course: text("course").notNull().default("Main"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
}, (table) => ({
  orderIdx: index("idx_pos_order_lines_order").on(table.orderId),
  menuItemIdx: index("idx_pos_order_lines_menu_item").on(table.menuItemId),
  kitchenStatusCheck: check("pos_order_lines_kitchen_status_check", sql`${table.kitchenStatus} IN ('New','Sent','Preparing','Ready','Served')`),
}));

// ---------- loyalty_point_movements (Phase 27) ----------
// Append-only audit trail behind customers.loyaltyPointsBalance, same
// "materialized balance + movement log" shape as
// inventoryStock/inventoryMovements. Every row is one event: a sale
// earning points, a sale redeeming points, or a manual adjustment. The
// balance column on customers is the fast read at checkout; this table
// is what a "how did this customer's balance get here" report replays.
export const loyaltyPointMovements = pgTable("loyalty_point_movements", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  // Nullable: a manual adjustment (correcting a balance) has no sale
  // behind it. "set null" rather than "restrict" so voiding/deleting an
  // old order never blocks, the movement row itself is the permanent
  // record either way.
  orderId: integer("order_id").references(() => posOrders.id, { onDelete: "set null" }),
  // 'Earn': points credited from a sale. 'Redeem': points debited for a
  // discount on a sale. 'Adjust': a manual correction (either sign).
  movementType: text("movement_type").notNull(),
  // Signed: positive for Earn and an upward Adjust, negative for Redeem
  // and a downward Adjust.
  points: integer("points").notNull(),
  // Snapshot of customers.loyaltyPointsBalance right after this
  // movement, so history reads don't need to replay the whole log to
  // show a running balance at any point in time.
  balanceAfter: integer("balance_after").notNull(),
  memo: text("memo"),
  createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_loyalty_movements_company").on(table.companyId),
  customerIdx: index("idx_loyalty_movements_customer").on(table.customerId),
  orderIdx: index("idx_loyalty_movements_order").on(table.orderId),
  typeCheck: check("loyalty_point_movements_type_check", sql`${table.movementType} IN ('Earn','Redeem','Adjust')`),
}));

// ---------- POS recipes / BOM (Phase 32, HoReCa parity) ----------
// A menu item's ingredient list. Selling one unit of the menu item issues
// `quantity` base units of each ingredient, costed at the ingredient's current
// moving-average cost, and posts the COGS journal entry in the same settlement
// transaction (see settleOrderCore in apps/pos/src/app/pos-actions.ts).
//
// Quantities are integers in the ingredient's base unit: a recipe of 200 g of
// rice is quantity 200 with the ingredient's unit 'g' (inventory quantities are
// whole base units by design, see inventoryStock).
export const posRecipeLines = pgTable("pos_recipe_lines", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  menuItemId: integer("menu_item_id").notNull().references(() => posMenuItems.id, { onDelete: "cascade" }),
  inventoryItemId: integer("inventory_item_id").notNull().references(() => inventoryItems.id, { onDelete: "restrict" }),
  quantity: integer("quantity").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_pos_recipe_lines_company").on(table.companyId),
  menuIdx: index("idx_pos_recipe_lines_menu").on(table.menuItemId),
  inventoryIdx: index("idx_pos_recipe_lines_inventory").on(table.inventoryItemId),
  oneLinePerIngredient: uniqueIndex("uq_pos_recipe_lines_menu_item").on(table.menuItemId, table.inventoryItemId),
  quantityCheck: check("pos_recipe_lines_quantity_check", sql`${table.quantity} > 0`),
}));

// ---------- POS stock receiving (Phase 32, HoReCa parity) ----------
// One receiving event (a market run / supplier delivery) with several lines.
// Posts Dr each ingredient's Inventory account / Cr the payment account, then
// applies one Receipt movement per line so the moving-average cost rolls once
// per line, in a single transaction.
export const posStockReceipts = pgTable("pos_stock_receipts", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "restrict" }),
  vendorId: integer("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  paymentAccountId: integer("payment_account_id").notNull().references(() => chartOfAccounts.id, { onDelete: "restrict" }),
  memo: text("memo"),
  totalCents: bigint("total_cents", { mode: "number" }).notNull().default(0),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_pos_stock_receipts_company").on(table.companyId),
  warehouseIdx: index("idx_pos_stock_receipts_warehouse").on(table.warehouseId),
  listIdx: index("idx_pos_stock_receipts_list").on(table.companyId, table.warehouseId, table.id),
}));

export const posStockReceiptLines = pgTable("pos_stock_receipt_lines", {
  id: serial("id").primaryKey(),
  receiptId: integer("receipt_id").notNull().references(() => posStockReceipts.id, { onDelete: "cascade" }),
  inventoryItemId: integer("inventory_item_id").notNull().references(() => inventoryItems.id, { onDelete: "restrict" }),
  quantity: integer("quantity").notNull(),
  unitCostCents: bigint("unit_cost_cents", { mode: "number" }).notNull(),
  totalCostCents: bigint("total_cost_cents", { mode: "number" }).notNull(),
}, (table) => ({
  receiptIdx: index("idx_pos_stock_receipt_lines_receipt").on(table.receiptId),
  quantityCheck: check("pos_stock_receipt_lines_quantity_check", sql`${table.quantity} > 0`),
}));

// ---------- POS stock take / count (Phase 32, HoReCa parity) ----------
// A physical count for one outlet. The app computes the variance against the
// system quantity, values it at moving-average cost, posts the net adjustment
// (loss: Dr COGS / Cr Inventory, gain: Dr Inventory / Cr COGS) and records one
// Adjustment movement per line so the ledger stays append-only.
export const posStockTakes = pgTable("pos_stock_takes", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "restrict" }),
  memo: text("memo"),
  netVarianceCents: bigint("net_variance_cents", { mode: "number" }).notNull().default(0),
  journalEntryId: integer("journal_entry_id").notNull().references(() => journalEntries.id, { onDelete: "restrict" }),
  createdByUserId: text("created_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_pos_stock_takes_company").on(table.companyId),
  warehouseIdx: index("idx_pos_stock_takes_warehouse").on(table.warehouseId),
  reportIdx: index("idx_pos_stock_takes_report").on(table.companyId, table.warehouseId, table.createdAt),
  listIdx: index("idx_pos_stock_takes_list").on(table.companyId, table.warehouseId, table.id),
}));

export const posStockTakeLines = pgTable("pos_stock_take_lines", {
  id: serial("id").primaryKey(),
  takeId: integer("take_id").notNull().references(() => posStockTakes.id, { onDelete: "cascade" }),
  inventoryItemId: integer("inventory_item_id").notNull().references(() => inventoryItems.id, { onDelete: "restrict" }),
  expectedQuantity: integer("expected_quantity").notNull(),
  countedQuantity: integer("counted_quantity").notNull(),
  // counted - expected: negative is shrinkage, positive is an overage.
  varianceQuantity: integer("variance_quantity").notNull(),
  unitCostCents: bigint("unit_cost_cents", { mode: "number" }).notNull(),
  varianceCents: bigint("variance_cents", { mode: "number" }).notNull(),
}, (table) => ({
  takeIdx: index("idx_pos_stock_take_lines_take").on(table.takeId),
}));

// ---------- POS day close (Phase 33, P2) ----------
// One row per outlet per business date: the shift's sales snapshot, the cash
// drawer reconciliation (opening float + cash sales vs the counted drawer) and
// the over/short journal entry. Snapshot columns are copies, not live joins, so
// a later correction elsewhere never rewrites a signed-off day.
export const posDayCloses = pgTable("pos_day_closes", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  warehouseId: integer("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "restrict" }),
  businessDate: date("business_date").notNull(),
  orderCount: integer("order_count").notNull().default(0),
  salesCents: bigint("sales_cents", { mode: "number" }).notNull().default(0),
  cashSalesCents: bigint("cash_sales_cents", { mode: "number" }).notNull().default(0),
  cardSalesCents: bigint("card_sales_cents", { mode: "number" }).notNull().default(0),
  qrisSalesCents: bigint("qris_sales_cents", { mode: "number" }).notNull().default(0),
  otherSalesCents: bigint("other_sales_cents", { mode: "number" }).notNull().default(0),
  discountCents: bigint("discount_cents", { mode: "number" }).notNull().default(0),
  ppnCents: bigint("ppn_cents", { mode: "number" }).notNull().default(0),
  cogsCents: bigint("cogs_cents", { mode: "number" }).notNull().default(0),
  stockVarianceCents: bigint("stock_variance_cents", { mode: "number" }).notNull().default(0),
  openingFloatCents: bigint("opening_float_cents", { mode: "number" }).notNull().default(0),
  expectedCashCents: bigint("expected_cash_cents", { mode: "number" }).notNull().default(0),
  countedCashCents: bigint("counted_cash_cents", { mode: "number" }).notNull().default(0),
  // counted - expected: negative is a short drawer, positive is an overage.
  varianceCents: bigint("variance_cents", { mode: "number" }).notNull().default(0),
  // Over/short entry (Dr/Cr 8102 Other Non-Operating Expense); null when the
  // drawer balanced exactly.
  journalEntryId: integer("journal_entry_id").references(() => journalEntries.id, { onDelete: "restrict" }),
  checkedBy: text("checked_by"),
  memo: text("memo"),
  closedByUserId: text("closed_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  closedAt: timestamp("closed_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_pos_day_closes_company").on(table.companyId),
  warehouseIdx: index("idx_pos_day_closes_warehouse").on(table.warehouseId),
  reportIdx: index("idx_pos_day_closes_report").on(table.companyId, table.warehouseId, table.businessDate),
  oneClosePerDay: uniqueIndex("uq_pos_day_closes_warehouse_date").on(table.warehouseId, table.businessDate),
}));

// ---------- Support tickets (FAQ-first help desk) ----------
// Customer-facing triage is deliberately deterministic: the structured
// "impact" answer maps to P1/P2/P3 and responseDueAt is computed from
// Jakarta business hours by apps/erp/src/lib/support/sla.ts. Tickets retain
// their company/user links for context, while requesterName/Email are copied
// so the support record survives a teammate or company removal.
export const supportTickets = pgTable("support_tickets", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id, { onDelete: "set null" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  requesterName: text("requester_name").notNull(),
  requesterEmail: text("requester_email").notNull(),
  subject: text("subject").notNull(),
  description: text("description").notNull(),
  impact: text("impact").notNull(),
  priority: text("priority").notNull(),
  status: text("status").notNull().default("open"),
  pageUrl: text("page_url"),
  responseDueAt: timestamp("response_due_at", { withTimezone: true }).notNull(),
  firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  companyIdx: index("idx_support_tickets_company").on(table.companyId),
  priorityIdx: index("idx_support_tickets_priority").on(table.priority),
  statusIdx: index("idx_support_tickets_status").on(table.status),
  createdIdx: index("idx_support_tickets_created").on(table.createdAt),
}));

export const supportTicketReplies = pgTable("support_ticket_replies", {
  id: serial("id").primaryKey(),
  ticketId: integer("ticket_id").notNull().references(() => supportTickets.id, { onDelete: "cascade" }),
  authorUserId: text("author_user_id").references(() => users.id, { onDelete: "set null" }),
  authorName: text("author_name").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  ticketIdx: index("idx_support_ticket_replies_ticket").on(table.ticketId, table.createdAt),
}));
