import { ROLES, type Role } from "./roles";

/**
 * Accounting capability matrix (Phase 19 — "role-based permissions").
 * Two tiers on top of the roles in roles.ts:
 *
 *   WRITE   — day-to-day data entry: create/issue invoices, bills,
 *             quotes, purchase orders, credit notes, expense claims,
 *             journal entries, recurring templates; record routine
 *             invoice/bill payments; adjust inventory. Client Admin,
 *             Accountant, and Bookkeeper can all do this.
 *
 *   APPROVE — anything that voids a posted entry, approves/rejects
 *             someone else's submission, reconciles a bank account,
 *             runs payroll, batch-pays bills, refunds a credit note, or
 *             converts a quote/PO into a real posted invoice/bill.
 *             Only Client Admin and Accountant can do this.
 *
 * These predicates are pure (no session lookup, no server-only
 * imports) so they're safe to call from Client Components for UI
 * gating — see accounting-workspace.tsx and role-context.tsx. The real
 * security boundary is src/lib/permissions.ts's requireAccountingWrite()
 * / requireAccountingApprove(), which every accounting Server Action
 * calls; this file only decides what a role sees, never what it's
 * allowed to do.
 */

const WRITE_ROLES: Role[] = [ROLES.CLIENT_ADMIN, ROLES.ACCOUNTANT, ROLES.BOOKKEEPER];
const APPROVE_ROLES: Role[] = [ROLES.CLIENT_ADMIN, ROLES.ACCOUNTANT];

export function canWriteAccounting(role: string | null | undefined): boolean {
  return WRITE_ROLES.includes(role as Role);
}

export function canApproveAccounting(role: string | null | undefined): boolean {
  return APPROVE_ROLES.includes(role as Role);
}
