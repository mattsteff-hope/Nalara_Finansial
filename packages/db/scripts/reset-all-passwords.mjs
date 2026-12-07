// One-off maintenance script — NOT wired into any app or CI. Run manually
// from your own machine (this needs a live route to DATABASE_URL, which
// the cloud sandbox that built this monorepo can't reach).
//
// Usage (from the monorepo root):
//   node packages/db/scripts/reset-all-passwords.mjs "SomeNewPassword123"
//
// Sets EVERY user row's password to the given value (bcrypt-hashed, same
// 12 salt rounds as packages/auth/src/auth-helpers.ts, so the normal
// Credentials login flow accepts it unchanged). Prints every account's
// email afterward so you know which logins now use the new password.
// Intended as a stopgap while the forgot-password email isn't delivering
// (see EMAIL_FROM in .env.local — it's currently set to a Gmail address,
// which Resend will never accept as a sender; that's the real fix).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import postgres from "postgres";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  // Same value lives in all three .env.local files (apps/erp, apps/pos,
  // packages/db) — try packages/db's first since this script lives here.
  const candidates = [
    path.join(__dirname, "..", ".env.local"),
    path.join(__dirname, "..", "..", "..", "apps", "erp", ".env.local"),
  ];

  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const line = fs
      .readFileSync(file, "utf8")
      .split("\n")
      .find((l) => l.startsWith("DATABASE_URL="));
    if (line) {
      return line.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
    }
  }

  throw new Error("Couldn't find DATABASE_URL in packages/db/.env.local or apps/erp/.env.local.");
}

const newPassword = process.argv[2];
if (!newPassword || newPassword.length < 8) {
  console.error("Usage: node packages/db/scripts/reset-all-passwords.mjs <newPassword>");
  console.error("<newPassword> must be at least 8 characters (same rule the app enforces).");
  process.exit(1);
}

const sql = postgres(loadDatabaseUrl(), { max: 1 });

try {
  const passwordHash = await bcrypt.hash(newPassword, 12);

  const updated = await sql`
    UPDATE users
    SET password_hash = ${passwordHash}
    RETURNING id, email, role, company_id
  `;

  if (updated.length === 0) {
    console.log("No user rows found — nothing to reset.");
  } else {
    console.log(`Reset ${updated.length} account(s) to the new password:\n`);
    for (const u of updated) {
      console.log(`  ${u.email}  (role: ${u.role}, company_id: ${u.company_id ?? "none"})`);
    }
    console.log(`\nAll of the above can now sign in at /login with password: ${newPassword}`);
    console.log("There's no in-app \"change password\" screen yet (only forgot-password), so change it again via /forgot-password once Resend is delivering, or re-run this script.");
  }
} finally {
  await sql.end({ timeout: 5 });
}
