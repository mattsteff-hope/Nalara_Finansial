import { and, eq, isNull } from "drizzle-orm";
import { db } from "@nalara/db";
import { companies, companySubscriptions, users } from "@nalara/db/schema";
import { sendTrialEndingSoonEmail } from "../email";
import { reportOperationalFailure } from "../operational-guardrails";
import { isTrialReminderDue } from "./trial-reminder-schedule";

/**
 * Provider-neutral B3 trial reminder runner.
 *
 * Sends one reminder to each Client Admin for a Growth trial in its final
 * three days. The subscription's trialReminderSentAt marker is claimed before
 * sending so a concurrent/repeated Inngest run cannot double-send. If every
 * recipient fails, the claim is released so the next daily run can retry.
 *
 * The email is informational and points to Billing & plan. It does not claim
 * that paid self-serve activation is live.
 */

export type TrialReminderRunResult = {
  due: number;
  remindersClaimed: number;
  emailsSent: number;
  emailsFailed: number;
  skippedNoAdmin: number;
};

function appBaseUrl(): string {
  const base =
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.AUTH_URL ??
    process.env.NEXTAUTH_URL ??
    "http://localhost:3000";
  return base.replace(/\/$/, "");
}

export async function sendDueTrialReminders(now: Date = new Date()): Promise<TrialReminderRunResult> {
  const result: TrialReminderRunResult = {
    due: 0,
    remindersClaimed: 0,
    emailsSent: 0,
    emailsFailed: 0,
    skippedNoAdmin: 0,
  };

  // The scheduled job must be a no-op when email delivery is not configured.
  // In that case no subscription is claimed, so reminders can go out after
  // Resend is configured.
  if (!process.env.RESEND_API_KEY) return result;

  const candidates = await db
    .select({
      companyId: companySubscriptions.companyId,
      planCode: companySubscriptions.planCode,
      status: companySubscriptions.status,
      trialEndsAt: companySubscriptions.trialEndsAt,
      trialReminderSentAt: companySubscriptions.trialReminderSentAt,
      companyName: companies.name,
    })
    .from(companySubscriptions)
    .innerJoin(companies, eq(companySubscriptions.companyId, companies.id))
    .where(
      and(
        eq(companySubscriptions.planCode, "growth"),
        eq(companySubscriptions.status, "trialing"),
        isNull(companySubscriptions.trialReminderSentAt),
      ),
    );

  const due = candidates.filter((candidate) => isTrialReminderDue(candidate, now));
  result.due = due.length;
  const billingUrl = `${appBaseUrl()}/dashboard/billing`;

  for (const candidate of due) {
    if (candidate.trialEndsAt === null) continue;

    const admins = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(and(eq(users.companyId, candidate.companyId), eq(users.role, "Client Admin")))
      .orderBy(users.createdAt, users.id);

    if (admins.length === 0) {
      result.skippedNoAdmin += 1;
      continue;
    }

    const [claimed] = await db
      .update(companySubscriptions)
      .set({ trialReminderSentAt: now, updatedAt: now })
      .where(
        and(
          eq(companySubscriptions.companyId, candidate.companyId),
          eq(companySubscriptions.planCode, "growth"),
          eq(companySubscriptions.status, "trialing"),
          isNull(companySubscriptions.trialReminderSentAt),
        ),
      )
      .returning({ companyId: companySubscriptions.companyId });
    if (!claimed) continue; // another job already claimed this company

    result.remindersClaimed += 1;
    let sentForCompany = 0;

    for (const admin of admins) {
      try {
        await sendTrialEndingSoonEmail({
          to: admin.email,
          companyName: candidate.companyName,
          trialEndsAt: candidate.trialEndsAt,
          billingUrl,
        });
        sentForCompany += 1;
        result.emailsSent += 1;
      } catch (error) {
        result.emailsFailed += 1;
        await reportOperationalFailure({
          area: "billing",
          event: "trial_ending_reminder_email_failed",
          companyId: candidate.companyId,
          error,
        });
      }
    }

    if (sentForCompany === 0) {
      // No recipient received anything. Release only our claim so the next
      // daily run can retry after fixing the email problem.
      await db
        .update(companySubscriptions)
        .set({ trialReminderSentAt: null })
        .where(
          and(
            eq(companySubscriptions.companyId, candidate.companyId),
            eq(companySubscriptions.trialReminderSentAt, now),
          ),
        );
      result.remindersClaimed -= 1;
    }
  }

  return result;
}
