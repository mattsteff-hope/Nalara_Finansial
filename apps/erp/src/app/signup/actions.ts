"use server";

import { eq } from "drizzle-orm";
import { AuthError } from "next-auth";
import { signIn } from "@nalara/auth";
import { db } from "@nalara/db";
import { companies, users, warehouses } from "@nalara/db/schema";
import { hashPassword } from "@nalara/auth";
import { seedDefaultChartOfAccounts } from "@nalara/accounting-core";
import { COA_TEMPLATE_OPTIONS, type CoaTemplateKey } from "@nalara/accounting-core";
import { signupSchema } from "@nalara/auth";
import { getServerI18n } from "@/lib/lang-server";

export type SignupState = { error?: string } | undefined;

const FIELD_ERROR_KEYS: Record<string, string> = {
  companyName: "authFlow.error.companyNameTooShort",
  name: "authFlow.error.nameRequired",
  email: "authFlow.error.emailInvalid",
  password: "authFlow.error.passwordTooShort",
};

/**
 * Creates a new company plus its first user, the Client Admin, then
 * signs them in. Matches the spec's "each client company gets exactly
 * one Client Admin account" (Section 8.1's multi-tenant branding &
 * accounts model).
 *
 * Also seeds a default "Main Outlet" warehouse, matching
 * apps/pos/src/app/signup/actions.ts's posSignupAction — so a client
 * who starts here, on the standard/full-accounting signup, can open
 * the POS app the same day and start ringing up sales without a
 * separate "now go set up an outlet" step first. Blended starting
 * points: whichever app someone signs up from, both apps are usable
 * right away.
 */
export async function signupAction(_prevState: SignupState, formData: FormData): Promise<SignupState> {
  const { t } = await getServerI18n();
  const parsed = signupSchema.safeParse({
    companyName: formData.get("companyName"),
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    coaTemplate: formData.get("coaTemplate"),
  });

  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const key = typeof field === "string" ? FIELD_ERROR_KEYS[field] : undefined;
    return { error: t(key ?? "authFlow.error.invalidInput") };
  }

  const { companyName, name, email, password, coaTemplate } = parsed.data;
  const normalizedEmail = email.toLowerCase();
  const templateKey: CoaTemplateKey = COA_TEMPLATE_OPTIONS.some((opt) => opt.key === coaTemplate)
    ? (coaTemplate as CoaTemplateKey)
    : "umum";

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing) {
    return { error: t("authFlow.signup.emailExists") };
  }

  const passwordHash = await hashPassword(password);

  // Company + first Client Admin user created in one transaction, per
  // architecture rule #1 (ACID transactions for mutations, no
  // half-created company with no admin, or vice versa).
  await db.transaction(async (tx) => {
    const [company] = await tx
      .insert(companies)
      .values({ name: companyName })
      .returning({ id: companies.id });

    await tx.insert(users).values({
      companyId: company.id,
      name,
      email: normalizedEmail,
      passwordHash,
      role: "Client Admin",
    });

    // Every new company starts with an Indonesian PSAK/tax-based Chart of
    // Accounts, ready to use on the Annual Budget Detail page — the
    // industry template picked on the signup form (task #130), "umum"
    // (general) if none was picked.
    await seedDefaultChartOfAccounts(tx, company.id, templateKey);
    await tx.insert(warehouses).values({ companyId: company.id, name: "Main Outlet" });
  });

  try {
    await signIn("credentials", {
      email: normalizedEmail,
      password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: t("authFlow.error.autoSignInFailed") };
    }
    throw error;
  }
}
