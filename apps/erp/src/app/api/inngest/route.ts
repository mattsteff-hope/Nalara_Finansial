import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { monthlyBackupJob } from "@/inngest/functions";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [monthlyBackupJob],
});
