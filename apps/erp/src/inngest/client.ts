import { Inngest } from "inngest";

// Background jobs (e.g. the spec's open "monthly backup delivered to the
// Client Admin" requirement) run through Inngest functions registered
// below and served from src/app/api/inngest/route.ts.
export const inngest = new Inngest({ id: "nalara-finansial" });
