"use server";

import { eq } from "drizzle-orm";
import { AuthError } from "next-auth";
import { signIn } from "@nalara/auth";
import { hashPassword, resetPasswordSchema } from "@nalara/auth";
import { db } from "@nalara/db";
import { users, verificationTokens } from "@nalara/db/schema";

export type ResetPasswordState = { error?: string } | undefined;

export async function resetPasswordAction(_prevState: ResetPasswordState, formData: FormData): Promise<ResetPasswordState> {
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { token, password } = parsed.data;

  const [row] = await db.select().from(verificationTokens).where(eq(verificationTokens.token, token)).limit(1);
  if (!row) return { error: "This reset link is invalid. Request a new one." };
  if (row.expires < new Date()) return { error: "This reset link has expired. Request a new one." };

  const [user] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.email, row.identifier)).limit(1);
  if (!user) return { error: "We couldn't find an account for this reset link." };

  const passwordHash = await hashPassword(password);

  // Update the password and consume the token atomically — a reset
  // link is single-use, same discipline as the invite token in
  // src/app/invite/[token]/actions.ts.
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
    await tx.delete(verificationTokens).where(eq(verificationTokens.token, token));
  });

  try {
    await signIn("credentials", {
      email: user.email,
      password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Password updated, but automatic sign-in failed. Please sign in manually." };
    }
    throw error;
  }
}
