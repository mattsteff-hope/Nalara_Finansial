/**
 * Roles from the budgeting module spec (Section 8.1 / Multi-tenant
 * branding & accounts), extended in Phase 19 ("role-based permissions")
 * from the original flat Client Admin/Team Member split into a small
 * segregation-of-duties ladder for accounting:
 *   - Client Admin: everything, plus Settings, branding, and inviting/
 *     managing teammates (unchanged from before Phase 19).
 *   - Accountant: full accounting access — can create records AND
 *     void/approve/reconcile/run payroll/batch-pay — but no Settings or
 *     team management.
 *   - Bookkeeper: day-to-day data entry (create invoices, bills,
 *     quotes, journal entries, record routine payments) but cannot
 *     void, approve, reconcile, run payroll, or batch-pay — those need
 *     an Accountant or Client Admin. This is what "Team Member" used to
 *     mean; existing Team Member rows were migrated to this role.
 *   - Viewer: read-only everywhere.
 *   - Nalara Platform Admin: the cross-client, scoped-per-support-case
 *     role, distinct from any per-company role.
 *
 * Phase 26 (Table/Floor Management, Kitchen Display, Self-Order Kiosk,
 * Multi-Outlet) added two more, deliberately outside the accounting
 * ladder above since neither role should ever touch Accounting:
 *   - Waiter: can open a table, take/edit an order while it's still
 *     unsent, send it to the kitchen, mark it served, settle the bill,
 *     and move/split a table. No accounting access, no menu/table
 *     setup, no Settings.
 *   - Kitchen: can only see the Kitchen Display and advance a ticket
 *     from Sent to Preparing to Ready. Nothing else in the app.
 * Both are scoped to a single outlet (users.warehouseId, see the
 * schema) rather than the whole company, see pos-access.ts for the
 * capability predicates and why that column matters for these two.
 *
 * This file is deliberately dependency-free (no `next/navigation`, no
 * `@/auth`, no `@/db`) so it's safe to import from Client Components,
 * see src/lib/auth-helpers.ts (server-only helpers, re-exports these),
 * src/lib/accounting-access.ts (the accounting write/approve matrix),
 * and pos-access.ts (the POS capability matrix) for why that
 * separation matters.
 */
export const ROLES = {
  CLIENT_ADMIN: "Client Admin",
  ACCOUNTANT: "Accountant",
  BOOKKEEPER: "Bookkeeper",
  VIEWER: "Viewer",
  WAITER: "Waiter",
  KITCHEN: "Kitchen",
  MANAGER: "Manager",
  NALARA_PLATFORM_ADMIN: "Nalara Platform Admin",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

/** Roles a Client Admin can grant via invite or the teammate role picker, every per-company role except the cross-client Platform Admin. */
export const INVITABLE_ROLES: Role[] = [
  ROLES.CLIENT_ADMIN,
  ROLES.ACCOUNTANT,
  ROLES.BOOKKEEPER,
  ROLES.VIEWER,
  ROLES.WAITER,
  ROLES.KITCHEN,
  ROLES.MANAGER,
];
