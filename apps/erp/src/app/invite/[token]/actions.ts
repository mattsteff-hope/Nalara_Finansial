"use server";

import { eq } from "drizzle-orm";
import { AuthError } from "next-auth";
import { signIn } from "@nalara/auth";
import { db } from "@nalara/db";
import { invites, users } from "@nalara/db/schema";
import { hashPassword } from "@nalara/auth";
import { acceptInviteSchema } from "@nalara/auth";

export type AcceptInviteState = { error?: string } | undefined;

export async function acceptInviteAction(
  _prevState: AcceptInviteState,
  formData: FormData,
): Promise<AcceptInviteState> {
  const parsed = acceptInviteSchema.safeParse({
    token: formData.get("token"),
    name: formData.get("name"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { token, name, password } = parsed.data;

  const [invite] = await db.select().from(invites).where(eq(invites.token, token)).limit(1);
  if (!invite) return { error: "This invite is invalid." };
  if (invite.acceptedAt) return { error: "This invite has already been used." };
  if (invite.expiresAt < new Date()) return { error: "This invite has expired." };

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, invite.email))
    .limit(1);
  if (existingUser) {
    return { error: "An account with that email already exists, sign in instead." };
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
      return { error: "Account created, but automatic sign-in failed. Please sign in manually." };
    }
    throw error;
  }
}
