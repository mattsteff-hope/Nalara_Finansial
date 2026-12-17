// Imported from a Client Component (teammate-role-form.tsx) via this file,
// so this deliberately points at the dependency-free "./roles" subpath
// export rather than the "@nalara/auth" barrel — the barrel's index.ts
// re-exports ./auth.ts too, which pulls in next-auth/@nalara/db (Node-only,
// e.g. `postgres`'s use of `tls`/`perf_hooks`) and breaks the client bundle.
import { ROLES } from "@nalara/auth/roles";

/**
 * Shared role list + dictionary key for the plain-language description
 * shown in the invite form and the teammate role-change control (Phase
 * 19 — "role-based permissions"). One place so the two pickers never
 * drift, and so the capability summary shown to a Client Admin matches
 * what src/lib/permissions.ts actually enforces. The description keys are
 * resolved with the active language in the client components.
 */
export const ROLE_OPTIONS: { value: string; descriptionKey: string }[] = [
  { value: ROLES.CLIENT_ADMIN, descriptionKey: "settingsAuth.roleDescription.clientAdmin" },
  { value: ROLES.ACCOUNTANT, descriptionKey: "settingsAuth.roleDescription.accountant" },
  { value: ROLES.BOOKKEEPER, descriptionKey: "settingsAuth.roleDescription.bookkeeper" },
  { value: ROLES.VIEWER, descriptionKey: "settingsAuth.roleDescription.viewer" },
  { value: ROLES.WAITER, descriptionKey: "settingsAuth.roleDescription.waiter" },
  { value: ROLES.KITCHEN, descriptionKey: "settingsAuth.roleDescription.kitchen" },
];

/** Waiter/Kitchen are scoped to one outlet (users.warehouseId), see teammate-role-form.tsx. */
export const OUTLET_SCOPED_ROLES: string[] = [ROLES.WAITER, ROLES.KITCHEN];
