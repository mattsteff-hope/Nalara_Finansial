"use server";

import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { auditLog, companies, invites, users, warehouses } from "@nalara/db/schema";
import { INVITABLE_ROLES, requireClientAdmin, type Role } from "@nalara/auth";
import { inviteTeammateSchema } from "@nalara/auth";
import { sendInviteEmail } from "@/lib/email";
import { getServerI18n, getServerLang } from "@/lib/lang-server";

export type InviteTeammateState = { error?: string; success?: string } | undefined;

const INVITE_TTL_DAYS = 7;

function actorName(session: Awaited<ReturnType<typeof requireClientAdmin>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

/**
 * Client Admin invites a teammate by email, choosing which role (Phase
 * 19 — "role-based permissions") they'll have: Client Admin, Accountant,
 * Bookkeeper, or Viewer, see src/lib/auth-helpers.ts and
 * src/lib/permissions.ts for what each can do. Generates a one-time
 * token and emails an accept link via Resend (confirmed 2026-08-16),
 * the invited person only gets a `users` row once they accept, see
 * src/app/invite/[token]/actions.ts.
 */
export async function inviteTeammateAction(
  _prevState: InviteTeammateState,
  formData: FormData,
): Promise<InviteTeammateState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  const { t, roleLabel } = await getServerI18n();
  if (!companyId) {
    return { error: t("settingsAuth.error.notLinked") };
  }

  const parsed = inviteTeammateSchema.safeParse({ email: formData.get("email"), role: formData.get("role") });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "email") return { error: t("authFlow.error.emailInvalid") };
    if (field === "role") return { error: t("settingsAuth.error.chooseRole") };
    return { error: t("authFlow.error.invalidInput") };
  }
  if (!INVITABLE_ROLES.includes(parsed.data.role as Role)) {
    return { error: t("settingsAuth.error.chooseValidRole") };
  }

  const email = parsed.data.email.toLowerCase();

  const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existingUser) {
    return { error: t("settingsAuth.error.emailExists") };
  }

  const [company] = await db.select({ name: companies.name }).from(companies).where(eq(companies.id, companyId)).limit(1);
  if (!company) {
    return { error: t("settingsAuth.error.companyNotFound") };
  }

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

  await db.insert(invites).values({
    companyId,
    email,
    role: parsed.data.role,
    token,
    invitedByUserId: session.user.id,
    expiresAt,
  });

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  const inviteUrl = `${appUrl}/invite/${token}`;

  try {
    await sendInviteEmail({
      to: email,
      companyName: company.name,
      inviteUrl,
      invitedByName: session.user.name ?? null,
      lang: await getServerLang(),
    });
  } catch {
    return {
      error: t("settingsAuth.error.emailFailed", { url: inviteUrl }),
    };
  }

  revalidatePath("/dashboard");
  return { success: t("settingsAuth.invite.sent", { email, role: roleLabel(parsed.data.role) }) };
}

export type ChangeRoleState = { error?: string; success?: string } | undefined;

/**
 * Client Admin changes an existing teammate's role. Can't be used on
 * your own account — changing your own role away from Client Admin
 * could lock you out of Settings/team management with no one left to
 * undo it, so that has to happen from another Client Admin's account.
 */
export async function changeTeammateRoleAction(
  _prevState: ChangeRoleState,
  formData: FormData,
): Promise<ChangeRoleState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  const { t, roleLabel } = await getServerI18n();
  if (!companyId) return { error: t("settingsAuth.error.notLinked") };

  const userId = String(formData.get("userId") ?? "");
  const role = String(formData.get("role") ?? "");
  const rawWarehouseId = String(formData.get("warehouseId") ?? "").trim();
  if (!userId) return { error: t("settingsAuth.error.invalidRequest") };
  if (!INVITABLE_ROLES.includes(role as Role)) return { error: t("settingsAuth.error.chooseValidRole") };
  if (userId === session.user.id) return { error: t("settingsAuth.error.ownRole") };

  // Phase 26: Waiter and Kitchen are scoped to one outlet, so this
  // needs a warehouseId. Everyone else's is optional (a manager can
  // still be scoped to one outlet if useful, but doesn't have to be).
  let warehouseId: number | null = null;
  if (rawWarehouseId) {
    warehouseId = Number(rawWarehouseId);
    if (!Number.isInteger(warehouseId)) return { error: t("settingsAuth.error.invalidOutlet") };
    const [outlet] = await db.select({ id: warehouses.id }).from(warehouses).where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, companyId))).limit(1);
    if (!outlet) return { error: t("settingsAuth.error.outletNotFound") };
  }
  if ((role === "Waiter" || role === "Kitchen") && warehouseId === null) {
    return { error: t("settingsAuth.error.chooseOutletForRole", { role: roleLabel(role) }) };
  }

  const [teammate] = await db.select().from(users).where(and(eq(users.id, userId), eq(users.companyId, companyId))).limit(1);
  if (!teammate) return { error: t("settingsAuth.error.teammateNotFound") };
  if (teammate.role === role && teammate.warehouseId === warehouseId) {
    return { success: t("settingsAuth.success.alreadyRole", { role: roleLabel(role) }) };
  }

  await db.transaction(async (tx) => {
    await tx.update(users).set({ role, warehouseId }).where(eq(users.id, userId));
    await tx.insert(auditLog).values({
      companyId,
      userName: actorName(session),
      action: "Teammate role changed",
      detail: `${teammate.name ?? teammate.email}: ${teammate.role} -> ${role}.`,
    });
  });

  revalidatePath("/dashboard/settings");
  return { success: t("settingsAuth.success.roleUpdated", { role: roleLabel(role) }) };
}
