"use client";

import { createContext, useContext } from "react";

/**
 * Carries the signed-in user's "approve" capability (Phase 19 —
 * "role-based permissions") down to whichever leaf table/card component
 * renders a void/approve/reject/refund/convert/reconcile/batch-pay/
 * payroll-run/depreciation/dispose/generate-recurring-due button, so it
 * can hide that one control for a Bookkeeper (who can write but not
 * approve) without the button's parent "View" component needing to know
 * or thread a prop through every intermediate layer. Provided once at
 * the top of AccountingSidebarNav; see accounting-workspace.tsx.
 *
 * This is a UX nicety, not the security boundary — every accounting
 * Server Action re-checks the role itself via requireAccountingApprove()
 * (src/lib/permissions.ts) regardless of what the client renders.
 */
const CanApproveContext = createContext(false);

export function CanApproveProvider({ canApprove, children }: { canApprove: boolean; children: React.ReactNode }) {
  return <CanApproveContext.Provider value={canApprove}>{children}</CanApproveContext.Provider>;
}

export function useCanApprove(): boolean {
  return useContext(CanApproveContext);
}
