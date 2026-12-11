"use server";

import { AuthError } from "next-auth";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { users } from "@nalara/db/schema";
import { signIn, requireSession, canManagePosSetup, hashPassword, verifyPassword, ROLES } from "@nalara/auth";

export type PinState = { error?: string; success?: string } | undefined;

/** Signs a staff member in with their 4-digit PIN on the shared POS device. */
export async function pinLoginAction(_prevState: PinState, formData: FormData): Promise<PinState> {
  const session = await requireSession();
  const companyId = session.user.companyId;
  const userId = String(formData.get("userId") ?? "");
  const pin = String(formData.get("pin") ?? "");
  if (!companyId || !userId) return { error: "Choose a staff member." };
  if (!/^\d{4}$/.test(pin)) return { error: "Enter your 4-digit PIN." };

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), eq(users.companyId, companyId)))
    .limit(1);
  if (!user?.posPinHash) return { error: "This staff member has no PIN yet." };
  if (!(await verifyPassword(pin, user.posPinHash))) return { error: "Wrong PIN." };

  try {
    await signIn("pin", { userId, pin, redirectTo: "/" });
  } catch (error) {
    if (error instanceof AuthError) return { error: "Could not sign in with that PIN." };
    throw error;
  }
  return undefined;
}

/** Owner/manager sets or resets a staff member's 4-digit PIN. */
export async function setUserPinAction(_prevState: PinState, formData: FormData): Promise<PinState> {
  const session = await requireSession();
  if (!canManagePosSetup(session.user.role)) return { error: "Only an owner or manager can set PINs." };
  const companyId = session.user.companyId;
  const userId = String(formData.get("userId") ?? "");
  const pin = String(formData.get("pin") ?? "").trim();
  if (!companyId || !userId) return { error: "Invalid staff member." };
  if (!/^\d{4}$/.test(pin) || /^(\d)\1{3}$/.test(pin)) return { error: "Use 4 digits (not all the same)." };

  try {
    await db
      .update(users)
      .set({ posPinHash: await hashPassword(pin) })
      .where(and(eq(users.id, userId), eq(users.companyId, companyId)));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save that PIN." };
  }
  revalidatePath("/");
  return { success: "PIN saved." };
}

/** Verifies that the supplied PIN belongs to an owner/manager of the company. */
export async function verifyManagerPin(companyId: number, pin: string): Promise<boolean> {
  if (!/^\d{4}$/.test(pin)) return false;
  const rows = await db
    .select({ posPinHash: users.posPinHash })
    .from(users)
    .where(and(eq(users.companyId, companyId), eq(users.role, ROLES.CLIENT_ADMIN)));
  for (const row of rows) {
    if (row.posPinHash && (await verifyPassword(pin, row.posPinHash))) return true;
  }
  return false;
}
