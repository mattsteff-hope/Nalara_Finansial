"use server";

import { AuthError } from "next-auth";
import { signIn } from "@nalara/auth";
import { loginSchema } from "@nalara/auth";

export type LoginState = { error?: string } | undefined;

/**
 * Server Action backing the login form, bound via useActionState so
 * invalid-credentials errors surface in the UI instead of a blank
 * failure. See src/auth.ts for the real bcrypt-backed Credentials
 * provider.
 */
export async function loginAction(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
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
      return { error: "Invalid email or password." };
    }
    throw error;
  }
}
