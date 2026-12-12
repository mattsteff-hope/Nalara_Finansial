import { requireSession } from "./auth-helpers";
import { canWriteAccounting, canApproveAccounting } from "./accounting-access";
import { canOperatePos, canManagePosSetup, canViewKitchenDisplay, canAdvanceKitchenTicket, isOutletScopedRole } from "./pos-access";

/**
 * Every accounting Server Action should call requireAccountingWrite()
 * or requireAccountingApprove() as its very first line (in place of the
 * bare requireSession()/requireCompanyId() call it used before), per
 * this project's standing rule that the Next.js Server Actions
 * boundary is the real security boundary — hiding a button in the UI
 * is never sufficient on its own.
 *
 * The write/approve capability matrix itself (canWriteAccounting /
 * canApproveAccounting) lives in accounting-access.ts, kept
 * dependency-free so it can also be called from Client Components for
 * UI gating (accounting-workspace.tsx) without pulling this
 * server-only module — and everything it transitively imports, down to
 * the Postgres driver — into the client bundle. Re-exported here so
 * every existing `import { canApproveAccounting, requireAccountingWrite }
 * from "@/lib/permissions"` in the accounting Server Actions keeps
 * working unchanged.
 */
export { canWriteAccounting, canApproveAccounting } from "./accounting-access";

/** Redirects to /login if there's no session, throws if the role can't do routine accounting data entry (Viewer, or a Platform Admin with no company role). */
export async function requireAccountingWrite() {
  const session = await requireSession();
  if (!canWriteAccounting(session.user.role)) {
    throw new Error(
      `Forbidden: your role (${session.user.role}) is read-only in Accounting — ask a Client Admin, Accountant, or Bookkeeper to make this change.`,
    );
  }
  return session;
}

/** Redirects to /login if there's no session, throws unless the role is Client Admin or Accountant. Use for void/approve/reject/reconcile/payroll-run/batch-payment/refund/convert actions. */
export async function requireAccountingApprove() {
  const session = await requireSession();
  if (!canApproveAccounting(session.user.role)) {
    throw new Error(
      `Forbidden: this action requires the Accountant or Client Admin role (your role is ${session.user.role}).`,
    );
  }
  return session;
}

/**
 * The Phase 26 POS equivalents of requireAccountingWrite/Approve above,
 * wrapping the pure predicates in pos-access.ts. See that file's header
 * comment for the four tiers.
 */
export { canOperatePos, canManagePosSetup, canViewKitchenDisplay, canAdvanceKitchenTicket, isKitchenOnlyRole, isOutletScopedRole, canViewOwnerDashboard, canManageInventory, canManageStaffPins, isManagerRole } from "./pos-access";

/** Redirects to /login if there's no session, throws if the role can't operate the Terminal/Floor (open a table, add/send lines, settle a bill). */
export async function requirePosOperate() {
  const session = await requireSession();
  if (!canOperatePos(session.user.role)) {
    throw new Error(`Forbidden: your role (${session.user.role}) can't operate the POS terminal or floor.`);
  }
  return session;
}

/** Redirects to /login if there's no session, throws unless the role can manage menu items, table/floor layout, or outlet setup. */
export async function requirePosManage() {
  const session = await requireSession();
  if (!canManagePosSetup(session.user.role)) {
    throw new Error(`Forbidden: your role (${session.user.role}) can't manage POS setup, ask a Client Admin, Accountant, or Bookkeeper.`);
  }
  return session;
}

/** Redirects to /login if there's no session, throws unless the role can see the Kitchen Display. */
export async function requireKitchenView() {
  const session = await requireSession();
  if (!canViewKitchenDisplay(session.user.role)) {
    throw new Error(`Forbidden: your role (${session.user.role}) can't view the Kitchen Display.`);
  }
  return session;
}

/** Redirects to /login if there's no session, throws unless the role can advance a kitchen ticket (Sent to Preparing to Ready). */
export async function requireKitchenAdvance() {
  const session = await requireSession();
  if (!canAdvanceKitchenTicket(session.user.role)) {
    throw new Error(`Forbidden: your role (${session.user.role}) can't update kitchen ticket status.`);
  }
  return session;
}

/**
 * Per-request outlet scoping on top of the role gates above: a Waiter
 * or Kitchen account only ever acts on its own home outlet
 * (users.warehouseId), a Client Admin/Accountant/Bookkeeper can act on
 * any of the company's outlets. Call this after resolving which
 * warehouseId a given action actually targets (a table's outlet, an
 * order's outlet), it throws a friendly, specific error rather than
 * letting a cross-outlet write or a null-warehouse Waiter/Kitchen
 * silently fall through to a foreign-key error deeper in the query.
 */
export function assertOutletAccess(session: { user: { role: string; warehouseId: number | null } }, targetWarehouseId: number): void {
  if (!isOutletScopedRole(session.user.role)) return;
  if (session.user.warehouseId === null) {
    throw new Error("Your account isn't assigned to an outlet yet, ask your Client Admin to assign you to one in Settings.");
  }
  if (session.user.warehouseId !== targetWarehouseId) {
    throw new Error("You can only work with your own outlet's tables and tickets.");
  }
}
