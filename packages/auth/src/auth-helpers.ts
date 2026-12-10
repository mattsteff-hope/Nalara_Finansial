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

/**
 * Password hashing.
 *
 * Historically bcryptjs (cost 12). That is far too much CPU for Cloudflare Workers on the
 * Free plan (10 ms CPU per request), so signup/login returned 503 "Worker exceeded CPU time
 * limit". New hashes use native WebCrypto PBKDF2-SHA256 (BoringSSL inside workerd), which is
 * well under the budget, and bcrypt verification is kept as a fallback so any existing
 * `$2…` hash still works (the user is re-hashed on their next password change).
 *
 * Format: pbkdf2-sha256$<iterations>$<salt base64>$<derived key base64>
 * Raise PBKDF2_ITERATIONS when the account moves to Workers Paid (30 s CPU budget).
 */
const PBKDF2_PREFIX = "pbkdf2-sha256";
const PBKDF2_ITERATIONS = 60_000;
const PBKDF2_KEY_BYTES = 32;
const PBKDF2_SALT_BYTES = 16;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password) as BufferSource,
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    PBKDF2_KEY_BYTES * 8,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(PBKDF2_SALT_BYTES));
  const derived = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  return `${PBKDF2_PREFIX}$${PBKDF2_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(derived)}`;
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  // Legacy bcrypt hashes (cost 12, bcryptjs) still verify; new hashes are PBKDF2.
  if (hash.startsWith("$2")) {
    return bcrypt.compare(password, hash);
  }

  const [scheme, iterationsRaw, saltBase64, expectedBase64] = hash.split("$");
  if (scheme !== PBKDF2_PREFIX) return false;

  const iterations = Number(iterationsRaw);
  if (!Number.isInteger(iterations) || iterations < 1) return false;

  const derived = await deriveKey(password, base64ToBytes(saltBase64), iterations);
  const expected = base64ToBytes(expectedBase64);
  if (derived.length !== expected.length) return false;

  // Constant-time comparison.
  let difference = 0;
  for (let index = 0; index < derived.length; index += 1) {
    difference |= derived[index] ^ expected[index];
  }
  return difference === 0;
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
