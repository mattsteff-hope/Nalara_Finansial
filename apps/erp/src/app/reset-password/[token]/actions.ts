"use server";

import { eq } from "drizzle-orm";
import { AuthError } from "next-auth";
import { signIn } from "@nalara/auth";
import { hashPassword, resetPasswordSchema } from "@nalara/auth";
import { db } from "@nalara/db";
import { users, verificationTokens } from "@nalara/db/schema";
import { getServerI18n } from "@/lib/lang-server";

export type ResetPasswordState = { error?: string } | undefined;

const FIELD_ERROR_KEYS: Record<string, string> = {
  token: "reset.invalid",
  password: "authFlow.error.passwordTooShort",
};

export async function resetPasswordAction(_prevState: ResetPasswordState, formData: FormData): Promise<ResetPasswordState> {
  const { t } = await getServerI18n();
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const key = typeof field === "string" ? FIELD_ERROR_KEYS[field] : undefined;
    return { error: t(key ?? "authFlow.error.invalidInput") };
  }

  const { token, password } = parsed.data;

  const [row] = await db.select().from(verificationTokens).where(eq(verificationTokens.token, token)).limit(1);
  if (!row) return { error: t("reset.invalid") };
  if (row.expires < new Date()) return { error: t("reset.expired") };

  const [user] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.email, row.identifier)).limit(1);
  if (!user) return { error: t("authFlow.reset.accountNotFound") };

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
      return { error: t("authFlow.error.autoSignInAfterResetFailed") };
    }
    throw error;
  }
}
