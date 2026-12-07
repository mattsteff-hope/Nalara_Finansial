import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// DATABASE_URL points at the Supabase-hosted Postgres instance (Supabase
// used here purely as the Postgres host, see the project's tech-stack
// guide - auth goes through NextAuth.js, not Supabase Auth).
//
// Required at build time too (not just runtime): NextAuth's DrizzleAdapter
// inspects `db`'s type when `src/auth.ts` is evaluated, and Next.js
// imports route modules during `next build` to determine static/dynamic
// output even for routes that are never rendered at build time. The
// `postgres()` client below does not open a real network connection until
// a query actually runs, so a syntactically-valid placeholder URL is
// enough to get through `next build` in an environment that doesn't have
// the real Supabase credentials yet, see .env.example.
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local and fill in your Supabase connection string.",
  );
}

// A single shared connection in dev; in serverless/edge deployments this
// client is created per-invocation, `max: 1` keeps connection usage sane
// against Supabase's pooler. Swap to a `pgbouncer`-aware pooled URL
// (Supabase's "Transaction" pooling mode) in production.
const client = postgres(connectionString, { max: 1 });

export const db = drizzle(client, { schema });
