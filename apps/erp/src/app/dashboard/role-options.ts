// Imported from a Client Component (teammate-role-form.tsx) via this file,
// so this deliberately points at the dependency-free "./roles" subpath
// export rather than the "@nalara/auth" barrel — the barrel's index.ts
// re-exports ./auth.ts too, which pulls in next-auth/@nalara/db (Node-only,
// e.g. `postgres`'s use of `tls`/`perf_hooks`) and breaks the client bundle.
import { ROLES } from "@nalara/auth/roles";

/**
 * Shared role list + plain-language description for the invite form and
 * the teammate role-change control (Phase 19 — "role-based
 * permissions"). One place so the two pickers never drift, and so the
 * capability summary shown to a Client Admin matches what
 * src/lib/permissions.ts actually enforces.
 */
export const ROLE_OPTIONS: { value: string; description: string }[] = [
  { value: ROLES.CLIENT_ADMIN, description: "Everything, plus Settings, branding, and inviting/managing teammates." },
  { value: ROLES.ACCOUNTANT, description: "Full accounting access. Can also void, approve, reconcile, run payroll, and batch-pay." },
  { value: ROLES.BOOKKEEPER, description: "Day-to-day data entry: invoices, bills, quotes, journal entries. Can't void, approve, or reconcile." },
  { value: ROLES.VIEWER, description: "Read-only everywhere in Accounting." },
  { value: ROLES.WAITER, description: "POS only, one outlet: open a table, take an order, send it to the kitchen, settle the bill." },
  { value: ROLES.KITCHEN, description: "POS only, one outlet: the Kitchen Display only, nothing else in the app." },
];

/** Waiter/Kitchen are scoped to one outlet (users.warehouseId), see teammate-role-form.tsx. */
export const OUTLET_SCOPED_ROLES: string[] = [ROLES.WAITER, ROLES.KITCHEN];
