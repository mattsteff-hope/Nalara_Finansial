import { ROLES, type Role } from "./roles";

/**
 * POS capability matrix (Phase 26, Table/Floor Management, Kitchen
 * Display, Self-Order Kiosk, Multi-Outlet). Four tiers, deliberately
 * separate from accounting-access.ts's WRITE/APPROVE tiers since Waiter
 * and Kitchen have no accounting access at all:
 *
 *   OPERATE       - Terminal + Floor day-to-day: open a table, add/edit
 *                   lines while still unsent, send to kitchen, mark
 *                   served, settle the bill, move/split a table.
 *                   Client Admin, Accountant, Bookkeeper, and Waiter.
 *
 *   MANAGE SETUP  - menu items/categories, table/floor layout, and
 *                   outlet (warehouse) admin. Client Admin, Accountant,
 *                   and Bookkeeper only, a Waiter can serve a table but
 *                   not redesign the floor plan or the menu.
 *
 *   VIEW KITCHEN  - see the Kitchen Display board. Everyone who can
 *                   operate the floor, plus Kitchen itself.
 *
 *   ADVANCE TICKET - move a ticket from Sent to Preparing to Ready.
 *                   Client Admin, Accountant, Bookkeeper, and Kitchen,
 *                   deliberately not Waiter, once it's sent, cooking it
 *                   is the kitchen's call, not the floor's.
 *
 * These predicates are pure (no session lookup, no server-only
 * imports) so they're safe to call from Client Components for UI
 * gating, same treatment as accounting-access.ts. The real security
 * boundary is permissions.ts's requirePosOperate() / requirePosManage()
 * / requireKitchenView() / requireKitchenAdvance(), which every POS
 * Server Action calls; this file only decides what a role sees, never
 * what it's allowed to do.
 */

const OPERATE_ROLES: Role[] = [ROLES.CLIENT_ADMIN, ROLES.ACCOUNTANT, ROLES.BOOKKEEPER, ROLES.WAITER];
const MANAGE_SETUP_ROLES: Role[] = [ROLES.CLIENT_ADMIN, ROLES.ACCOUNTANT, ROLES.BOOKKEEPER];
const VIEW_KITCHEN_ROLES: Role[] = [ROLES.CLIENT_ADMIN, ROLES.ACCOUNTANT, ROLES.BOOKKEEPER, ROLES.WAITER, ROLES.KITCHEN];
const ADVANCE_TICKET_ROLES: Role[] = [ROLES.CLIENT_ADMIN, ROLES.ACCOUNTANT, ROLES.BOOKKEEPER, ROLES.KITCHEN];

export function canOperatePos(role: string | null | undefined): boolean {
  return OPERATE_ROLES.includes(role as Role);
}

export function canManagePosSetup(role: string | null | undefined): boolean {
  return MANAGE_SETUP_ROLES.includes(role as Role);
}

export function canViewKitchenDisplay(role: string | null | undefined): boolean {
  return VIEW_KITCHEN_ROLES.includes(role as Role);
}

export function canAdvanceKitchenTicket(role: string | null | undefined): boolean {
  return ADVANCE_TICKET_ROLES.includes(role as Role);
}

/**
 * Kitchen is a single-purpose role, the Terminal/Floor/Menu/History
 * tabs have nothing for it to do. pos-workspace.tsx uses this to skip
 * straight to the Kitchen Display instead of rendering tabs a Kitchen
 * account can't act on.
 */
export function isKitchenOnlyRole(role: string | null | undefined): boolean {
  return role === ROLES.KITCHEN;
}

/**
 * Whether this role's POS access is scoped to a single home outlet
 * (users.warehouseId) rather than free to pick any of the company's
 * outlets. Client Admin/Accountant/Bookkeeper manage the whole
 * company and can switch outlets; Waiter/Kitchen work one outlet's
 * floor and can't see or touch another one's tables or tickets.
 */
export function isOutletScopedRole(role: string | null | undefined): boolean {
  return role === ROLES.WAITER || role === ROLES.KITCHEN;
}
