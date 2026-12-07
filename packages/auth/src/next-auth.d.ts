import type { DefaultSession } from "next-auth";

/**
 * Extends NextAuth's Session/User/JWT shapes with Nalara's app-level
 * fields, so `session.user.companyId` / `session.user.role` are typed
 * everywhere instead of needing casts. This is what "session-based
 * company_id resolution" (replacing the reference backend's hardcoded
 * demo tenant) is built on.
 */
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      companyId: number | null;
      role: string;
      // Phase 26 (Table/Floor + Kitchen Display + Kiosk): a Waiter or
      // Kitchen account's home outlet, see users.warehouseId in the
      // schema and isOutletScopedRole()/assertOutletAccess() in
      // pos-access.ts/permissions.ts. Null for a role that isn't
      // outlet-scoped, or for one that hasn't been assigned one yet.
      warehouseId: number | null;
    } & DefaultSession["user"];
  }

  interface User {
    companyId?: number | null;
    role?: string;
    warehouseId?: number | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    companyId: number | null;
    role: string;
    warehouseId: number | null;
  }
}
