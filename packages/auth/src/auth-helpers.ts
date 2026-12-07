import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { auth } from "./auth";

/**
 * Role constants (ROLES, Role, INVITABLE_ROLES) now live in
 * src/lib/roles.ts, kept dependency-free so Client Components can
 * import them directly without pulling this server-only module (and
 * everything it imports, down to the Postgres driver via @/auth) into
 * the client bundle — see role-options.ts, which does exactly that for
 * the invite form and teammate role picker. Re-exported here so every
 * existing `import { ROLES } from "./auth-helpers"` (this file's
 * many server-only callers — Server Components, Server Actions) keeps
 * working unchanged.
 */
import { ROLES, INVITABLE_ROLES, type Role } from "./roles";
export { ROLES, INVITABLE_ROLES };
export type { Role };

const SALT_ROUNDS = 12;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Redirects to /login if there's no session. Use at the top of any protected Server Component. */
export async function requireSession() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  return session;
}

/**
 * Redirects to /login if there's no session, throws if the session isn't
 * a Client Admin. This is the app-level authorization check the Next.js
 * Server Actions security guidance calls for, framework-level CSRF/origin
 * checks are not a substitute for it.
 */
export async function requireClientAdmin() {
  const session = await requireSession();
  if (session.user.role !== ROLES.CLIENT_ADMIN) {
    throw new Error("Forbidden: this action requires the Client Admin role.");
  }
  return session;
}

/**
 * Redirects to /login if there's no session, throws if the session isn't
 * a Nalara Platform Admin. Every real call site using this should also
 * write an audit_log row for the access, per the spec's "scoped per
 * support case and logged, not a standing view" requirement, not yet
 * wired up to a concrete feature in Phase 2.
 */
export async function requirePlatformAdmin() {
  const session = await requireSession();
  if (session.user.role !== ROLES.NALARA_PLATFORM_ADMIN) {
    throw new Error("Forbidden: this action requires the Nalara Platform Admin role.");
  }
  return session;
}
