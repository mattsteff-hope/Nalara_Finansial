"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { requireSession } from "@nalara/auth";
import { db } from "@nalara/db";
import { companies, supportTickets } from "@nalara/db/schema";
import { getServerI18n } from "@/lib/lang-server";
import { sendSupportTeamNewTicketEmail, sendSupportTicketReceiptEmail } from "@/lib/email";
import {
  priorityForImpact,
  supportImpactFromValue,
  supportResponseDueAt,
  type SupportPriority,
} from "@/lib/support/sla";

export type SupportTicketFormState =
  | {
      error?: string;
      success?: {
        id: number;
        priority: SupportPriority;
        responseDueAt: string;
      };
    }
  | undefined;

const SUPPORT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function createSupportTicketAction(
  _previous: SupportTicketFormState,
  formData: FormData,
): Promise<SupportTicketFormState> {
  const { t, lang } = await getServerI18n();
  let session;
  try {
    session = await requireSession();
  } catch {
    return { error: t("support.ticket.error.auth") };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("support.ticket.error.company") };

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const subject = String(formData.get("subject") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const impactValue = String(formData.get("impact") ?? "").trim();

  if (name.length < 2 || name.length > 120) return { error: t("support.ticket.error.name") };
  if (email.length > 254 || !SUPPORT_EMAIL_RE.test(email)) {
    return { error: t("support.ticket.error.email") };
  }
  if (subject.length < 3 || subject.length > 140) return { error: t("support.ticket.error.subject") };
  if (description.length < 10 || description.length > 4000) {
    return { error: t("support.ticket.error.description") };
  }
  const impact = supportImpactFromValue(impactValue);
  const priority = priorityForImpact(impactValue);
  if (!impact || !priority) return { error: t("support.ticket.error.impact") };

  const rawPageUrl = String(formData.get("pageUrl") ?? "").trim();
  const pageUrl = rawPageUrl.startsWith("/") && !rawPageUrl.startsWith("//") ? rawPageUrl.slice(0, 300) : null;
  const createdAt = new Date();
  const responseDueAt = supportResponseDueAt(createdAt, priority);

  let ticketId: number;
  try {
    const [inserted] = await db
      .insert(supportTickets)
      .values({
        companyId,
        userId: session.user.id,
        requesterName: name,
        requesterEmail: email,
        subject,
        description,
        impact,
        priority,
        status: "open",
        pageUrl,
        responseDueAt,
        createdAt,
        updatedAt: createdAt,
      })
      .returning({ id: supportTickets.id });
    ticketId = inserted!.id;
  } catch (error) {
    console.error("Failed to create support ticket", error);
    return { error: t("support.ticket.error.generic") };
  }

  revalidatePath("/dashboard/support");
  revalidatePath("/dashboard/platform-admin/support");

  // The ticket is already durable. Receipt and internal alerts are best-effort
  // and must never make the customer think submission failed.
  const company = (
    await db.select({ name: companies.name }).from(companies).where(eq(companies.id, companyId)).limit(1)
  )[0];
  const tasks: Promise<unknown>[] = [
    sendSupportTicketReceiptEmail({
      to: email,
      requesterName: name,
      ticketId,
      subject,
      priority,
      dueAt: responseDueAt,
      lang,
    }),
  ];
  const notificationEmail = process.env.SUPPORT_NOTIFICATION_EMAIL?.trim();
  if (notificationEmail) {
    tasks.push(
      sendSupportTeamNewTicketEmail({
        to: notificationEmail,
        ticketId,
        priority,
        subject,
        companyName: company?.name ?? null,
        requesterName: name,
        requesterEmail: email,
        dueAt: responseDueAt,
        lang,
      }),
    );
  }
  const results = await Promise.allSettled(tasks);
  for (const result of results) {
    if (result.status === "rejected") console.error("Support notification email failed", result.reason);
  }

  return {
    success: {
      id: ticketId,
      priority,
      responseDueAt: responseDueAt.toISOString(),
    },
  };
}
