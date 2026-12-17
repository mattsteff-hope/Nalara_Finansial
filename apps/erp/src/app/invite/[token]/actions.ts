"use server";

import { eq } from "drizzle-orm";
import { AuthError } from "next-auth";
import { signIn } from "@nalara/auth";
import { db } from "@nalara/db";
import { invites, users } from "@nalara/db/schema";
import { hashPassword } from "@nalara/auth";
import { acceptInviteSchema } from "@nalara/auth";
import { getServerI18n } from "@/lib/lang-server";

export type AcceptInviteState = { error?: string } | undefined;

const FIELD_ERROR_KEYS: Record<string, string> = {
  token: "invite.invalid",
  name: "authFlow.error.nameRequired",
  password: "authFlow.error.passwordTooShort",
};

export async function acceptInviteAction(
  _prevState: AcceptInviteState,
  formData: FormData,
): Promise<AcceptInviteState> {
  const { t } = await getServerI18n();
  const parsed = acceptInviteSchema.safeParse({
    token: formData.get("token"),
    name: formData.get("name"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const key = typeof field === "string" ? FIELD_ERROR_KEYS[field] : undefined;
    return { error: t(key ?? "authFlow.error.invalidInput") };
  }

  const { token, name, password } = parsed.data;

  const [invite] = await db.select().from(invites).where(eq(invites.token, token)).limit(1);
  if (!invite) return { error: t("invite.invalid") };
  if (invite.acceptedAt) return { error: t("invite.used") };
  if (invite.expiresAt < new Date()) return { error: t("invite.expired") };

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, invite.email))
    .limit(1);
  if (existingUser) {
    return { error: t("authFlow.invite.emailExists") };
  }

  const passwordHash = await hashPassword(password);

  // New user + marking the invite accepted happen atomically, per
  // architecture rule #1, an invite must never be usable twice.
  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      companyId: invite.companyId,
      name,
      email: invite.email,
      passwordHash,
      role: invite.role,
    });
    await tx.update(invites).set({ acceptedAt: new Date() }).where(eq(invites.id, invite.id));
  });

  try {
    await signIn("credentials", {
      email: invite.email,
      password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: t("authFlow.error.autoSignInFailed") };
    }
    throw error;
  }
}
