"use server";

import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { users, verificationTokens } from "@nalara/db/schema";
import { requestPasswordResetSchema } from "@nalara/auth";
import { sendPasswordResetEmail } from "@/lib/email";
import { getServerLang } from "@/lib/lang-server";

export type RequestPasswordResetState = { error?: string; success?: string } | undefined;

const RESET_TTL_MINUTES = 60;

// Always returned on a well-formed submission, regardless of whether the
// email actually has an account — deliberately doesn't confirm or deny
// account existence to an anonymous requester (the same reasoning as any
// login-adjacent "forgot password" flow).
const GENERIC_SUCCESS = "If an account exists for that email, we've sent a link to reset the password.";

/**
 * Requests a password-reset email. Reuses the `verification_tokens`
 * table Auth.js's Drizzle adapter already gives us (identifier + token +
 * expires, see packages/db/src/schema.ts) rather than adding a new
 * dedicated table — the shape is exactly what a one-time reset link
 * needs, and it's already wired into @nalara/db/schema. See
 * src/app/reset-password/[token]/actions.ts for the other half.
 */
export async function requestPasswordResetAction(
  _prevState: RequestPasswordResetState,
  formData: FormData,
): Promise<RequestPasswordResetState> {
  const parsed = requestPasswordResetSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const email = parsed.data.email.toLowerCase();

  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (!user) {
    // No account for this email — say nothing different, just report
    // the same generic success as the real case above.
    return { success: GENERIC_SUCCESS };
  }

  // Clear out any earlier unused reset links for this email so a user
  // who requests a few resets in a row only ever has the newest one
  // valid, rather than a pile of live tokens.
  await db.delete(verificationTokens).where(eq(verificationTokens.identifier, email));

  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);

  await db.insert(verificationTokens).values({ identifier: email, token, expires });

  // The Worker runtime must always produce an absolute production URL; fall back
  // through the auth URLs before ever defaulting to localhost.
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  const resetUrl = `${appUrl}/reset-password/${token}`;

  try {
    await sendPasswordResetEmail({ to: email, resetUrl, lang: await getServerLang() });
  } catch {
    // Swallow the delivery failure rather than surfacing it — an error
    // message that differs from the "email not found" case would leak
    // account existence just as much as a success/failure split would.
  }

  return { success: GENERIC_SUCCESS };
}
