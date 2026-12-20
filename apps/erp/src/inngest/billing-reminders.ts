import { cron } from "inngest";
import { sendDueTrialReminders } from "@/lib/billing/trial-reminders";
import { inngest } from "./client";

/**
 * B3 provider-neutral trial reminder schedule. Daily at 08:00 WIB
 * (01:00 UTC). Requires Inngest in production plus RESEND_API_KEY/EMAIL_FROM;
 * the runner is a no-op without RESEND_API_KEY.
 */
export const trialEndingReminderJob = inngest.createFunction(
  {
    id: "billing-trial-ending-reminder",
    triggers: [cron("0 1 * * *")],
  },
  async ({ step }) => {
    return step.run("send-due-trial-reminders", () => sendDueTrialReminders());
  },
);
