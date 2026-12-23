"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { requirePlatformAdmin } from "@nalara/auth";
import { db } from "@nalara/db";
import { supportTicketReplies, supportTickets } from "@nalara/db/schema";
import { sendSupportTicketReplyEmail } from "@/lib/email";
import { getServerI18n } from "@/lib/lang-server";
import { isSupportStatus } from "@/lib/support/sla";

export type SupportReplyState = { error?: string; success?: string; emailFailed?: string } | undefined;

export async function replySupportTicketAction(
  _previous: SupportReplyState,
  formData: FormData,
): Promise<SupportReplyState> {
  const { t, lang } = await getServerI18n();
  let session;
  try {
    session = await requirePlatformAdmin();
  } catch {
    return { error: t("projectAdmin.common.notAuthorized") };
  }

  const ticketId = Number(formData.get("ticketId"));
  const body = String(formData.get("body") ?? "").trim();
  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return { error: t("support.admin.detail.replyError") };
  }
  if (!body) return { error: t("support.admin.detail.replyEmpty") };
  if (body.length > 6000) return { error: t("support.admin.detail.replyTooLong") };

  const [ticket] = await db
    .select({
      id: supportTickets.id,
      subject: supportTickets.subject,
      requesterName: supportTickets.requesterName,
      requesterEmail: supportTickets.requesterEmail,
      status: supportTickets.status,
      firstResponseAt: supportTickets.firstResponseAt,
    })
    .from(supportTickets)
    .where(eq(supportTickets.id, ticketId))
    .limit(1);
  if (!ticket) return { error: t("support.admin.detail.replyError") };

  const now = new Date();
  const authorName = session.user.name ?? session.user.email ?? "Nalara onboarding";
  try {
    await db.transaction(async (tx) => {
      await tx.insert(supportTicketReplies).values({
        ticketId,
        authorUserId: session.user.id,
        authorName,
        body,
        createdAt: now,
      });
      await tx
        .update(supportTickets)
        .set({
          firstResponseAt: ticket.firstResponseAt ?? now,
          status: ticket.status === "open" || ticket.status === "resolved" ? "in_progress" : ticket.status,
          resolvedAt: ticket.status === "resolved" ? null : undefined,
          updatedAt: now,
        })
        .where(eq(supportTickets.id, ticketId));
    });
  } catch (error) {
    console.error("Failed to save support reply", error);
    return { error: t("support.admin.detail.replyError") };
  }

  revalidatePath("/dashboard/platform-admin/support");
  revalidatePath(`/dashboard/platform-admin/support/${ticketId}`);
  revalidatePath("/dashboard/support");
  revalidatePath(`/dashboard/support/${ticketId}`);

  let emailFailed: string | undefined;
  try {
    await sendSupportTicketReplyEmail({
      to: ticket.requesterEmail,
      requesterName: ticket.requesterName,
      ticketId,
      subject: ticket.subject,
      body,
      lang,
    });
  } catch (error) {
    console.error("Failed to email support reply", error);
    emailFailed = t("support.admin.detail.replyEmailFailed");
  }

  return { success: t("support.admin.detail.replySuccess"), emailFailed };
}

export type SupportStatusState = { error?: string; success?: string } | undefined;

export async function updateSupportTicketStatusAction(
  _previous: SupportStatusState,
  formData: FormData,
): Promise<SupportStatusState> {
  const { t } = await getServerI18n();
  try {
    await requirePlatformAdmin();
  } catch {
    return { error: t("projectAdmin.common.notAuthorized") };
  }

  const ticketId = Number(formData.get("ticketId"));
  const status = String(formData.get("status") ?? "");
  if (!Number.isInteger(ticketId) || ticketId <= 0 || !isSupportStatus(status)) {
    return { error: t("support.admin.detail.statusInvalid") };
  }
  const [ticket] = await db
    .select({ id: supportTickets.id, resolvedAt: supportTickets.resolvedAt })
    .from(supportTickets)
    .where(eq(supportTickets.id, ticketId))
    .limit(1);
  if (!ticket) return { error: t("support.admin.detail.statusError") };

  const now = new Date();
  try {
    await db
      .update(supportTickets)
      .set({
        status,
        resolvedAt: status === "resolved" ? (ticket.resolvedAt ?? now) : null,
        updatedAt: now,
      })
      .where(eq(supportTickets.id, ticketId));
  } catch (error) {
    console.error("Failed to update support ticket status", error);
    return { error: t("support.admin.detail.statusError") };
  }

  revalidatePath("/dashboard/platform-admin/support");
  revalidatePath(`/dashboard/platform-admin/support/${ticketId}`);
  revalidatePath("/dashboard/support");
  revalidatePath(`/dashboard/support/${ticketId}`);
  return { success: t("support.admin.detail.statusSaved") };
}
