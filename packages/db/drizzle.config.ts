import { config as loadEnv } from "dotenv";
import { defineConfig } from "drizzle-kit";

// drizzle-kit's own CLI only auto-loads a file literally named ".env" —
// never ".env.local" (confirmed by reading drizzle-kit's bundled dotenv
// path resolution, which hardcodes `path.resolve(process.cwd(), ".env")`).
// This project follows Next.js's .env.local convention everywhere else
// (see QUICKSTART.md), so `npm run db:push` / `drizzle-kit generate`
// previously failed with "DATABASE_URL is not set" even with a correctly
// filled-in .env.local — the comment this replaced was simply wrong,
// never actually verified against a real `npx drizzle-kit ...` run with
// no DATABASE_URL pre-exported in the shell. Load it explicitly instead.
loadEnv({ path: ".env.local" });

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local and fill in your Supabase connection string before running drizzle-kit.",
  );
}

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
  strict: true,
  verbose: true,
});
