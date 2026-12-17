"use server";

import { AuthError } from "next-auth";
import { signIn } from "@nalara/auth";
import { loginSchema } from "@nalara/auth";
import { getServerI18n } from "@/lib/lang-server";

export type LoginState = { error?: string } | undefined;

const FIELD_ERROR_KEYS: Record<string, string> = {
  email: "authFlow.error.emailInvalid",
  password: "authFlow.error.passwordRequired",
};

/**
 * Server Action backing the login form, bound via useActionState so
 * invalid-credentials errors surface in the UI instead of a blank
 * failure. See src/auth.ts for the real bcrypt-backed Credentials
 * provider.
 */
export async function loginAction(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  const { t } = await getServerI18n();
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const key = typeof field === "string" ? FIELD_ERROR_KEYS[field] : undefined;
    return { error: t(key ?? "authFlow.error.invalidInput") };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    // `signIn`'s redirect on success throws a Next.js control-flow
    // exception, not an AuthError, so it passes through untouched here.
    if (error instanceof AuthError) {
      return { error: t("authFlow.login.invalidCredentials") };
    }
    throw error;
  }
}
