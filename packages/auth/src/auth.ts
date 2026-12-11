import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { accounts, sessions, users, verificationTokens } from "@nalara/db/schema";
import { verifyPassword } from "./auth-helpers";
import type { JWT } from "next-auth/jwt";

/**
 * NextAuth.js (Auth.js) wired directly to the Supabase-hosted Postgres
 * database via the Drizzle adapter. This intentionally does NOT use the
 * separate Supabase Auth product, per the confirmed tech-stack decision.
 *
 * Sign-in method confirmed 2026-08-16: email + password (bcrypt), not
 * passwordless magic links. The Credentials provider below does a real
 * lookup + bcrypt compare against `users.passwordHash`.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      id: "pin",
      name: "PIN",
      credentials: {
        userId: { label: "User", type: "text" },
        pin: { label: "PIN", type: "password" },
      },
      async authorize(credentials) {
        const userId = credentials?.userId;
        const pin = credentials?.pin;
        if (typeof userId !== "string" || typeof pin !== "string" || !/^\d{4}$/.test(pin)) return null;
        const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
        if (!user || !user.posPinHash) return null;
        const valid = await verifyPassword(pin, user.posPinHash);
        if (!valid) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          companyId: user.companyId,
          role: user.role,
          warehouseId: user.warehouseId,
        };
      },
    }),
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email;
        const password = credentials?.password;
        if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
          return null;
        }

        const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
        if (!user || !user.passwordHash) return null;

        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          companyId: user.companyId,
          role: user.role,
          warehouseId: user.warehouseId,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // `user` is only present right after a successful authorize() call
      // (sign-in). Company/role are stamped onto the token then and
      // persist for the life of the JWT, changing a user's role requires
      // a fresh sign-in for now, acceptable for Phase 2.
      if (user) {
        token.id = user.id ?? token.id;
        token.companyId = user.companyId ?? null;
        token.role = user.role ?? "Client Admin";
        // Phase 26: same "stamped at sign-in, needs a fresh sign-in to
        // pick up a change" limitation role already has above, a
        // Client Admin reassigning someone's outlet takes effect next
        // time that person logs in, acceptable for this pass.
        token.warehouseId = user.warehouseId ?? null;
      }
      return token;
    },
    // Explicit param type below works around a TypeScript inference gap:
    // the "next-auth" package's inline `AuthConfig["callbacks"]["session"]`
    // type is an intersection of the jwt- and database-session-strategy
    // shapes, which loses the module-augmented JWT fields (see
    // src/types/next-auth.d.ts) when destructured without annotation,
    // they'd otherwise type as `unknown`.
    async session({ session, token }: { session: import("next-auth").Session; token: JWT }) {
      session.user.id = token.id;
      session.user.companyId = token.companyId;
      session.user.role = token.role;
      session.user.warehouseId = token.warehouseId;
      return session;
    },
  },
});
