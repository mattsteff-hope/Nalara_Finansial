import { z } from "zod";

/**
 * Shared zod schemas for the auth/multi-tenancy flows (Phase 2). Server
 * Actions parse FormData against these before touching the database, per
 * the data-security guidance to treat all FormData as untrusted.
 */

export const signupSchema = z.object({
  companyName: z.string().trim().min(2, "Company name must be at least 2 characters."),
  name: z.string().trim().min(1, "Your name is required."),
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  // Task #130 — which Chart of Accounts template to seed. Validated
  // against COA_TEMPLATES' actual keys at the call site (signup/actions.ts),
  // not re-listed here, so the two never drift; falls back to "umum" for
  // an empty/unknown value rather than failing signup over it.
  coaTemplate: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const inviteTeammateSchema = z.object({
  email: z.email("Enter a valid email address."),
  // Validated against INVITABLE_ROLES (auth-helpers.ts) at the call
  // site, not re-listed here, so the two never drift.
  role: z.string().min(1, "Choose a role."),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(1),
  name: z.string().trim().min(1, "Your name is required."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export const requestPasswordResetSchema = z.object({
  email: z.email("Enter a valid email address."),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

// Phase 24/25 — the simplified POS-only signup (apps/pos). Deliberately
// fewer fields than signupSchema: no coaTemplate question, since a POS
// signup always seeds the default "umum" template (see posSignupAction) —
// a shop owner ringing up sales doesn't need to be asked about chart-of-
// accounts templates on their way in the door.
export const posSignupSchema = z.object({
  storeName: z.string().trim().min(2, "Store name must be at least 2 characters."),
  name: z.string().trim().min(1, "Your name is required."),
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});
