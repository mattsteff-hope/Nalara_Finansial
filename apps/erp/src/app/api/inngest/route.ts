import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { trialEndingReminderJob } from "@/inngest/billing-reminders";
import { monthlyBackupJob } from "@/inngest/functions";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [monthlyBackupJob, trialEndingReminderJob],
});
