import { cron } from "inngest";
import { inngest } from "./client";

/**
 * Placeholder scheduled function for the budgeting module spec's open
 * "monthly backup delivered to the Client Admin" item (Section 7.3). Wire
 * up the real export + delivery mechanism (email link vs. in-app download
 * center is still an open decision, see the budgeting_module memory) once
 * that's confirmed.
 */
export const monthlyBackupJob = inngest.createFunction(
  {
    id: "monthly-client-backup",
    triggers: [cron("0 0 1 * *")], // 00:00 UTC on the 1st of every month
  },
  async ({ step }) => {
    await step.run("placeholder", async () => {
      // TODO: generate a per-company export and deliver it to the Client
      // Admin. Not implemented yet, this Phase 1 scaffold just wires the
      // schedule so the job exists and is visible in the Inngest dashboard.
      return { status: "not-implemented" };
    });
  },
);
