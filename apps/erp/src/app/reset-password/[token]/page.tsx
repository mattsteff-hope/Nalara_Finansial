import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { verificationTokens } from "@nalara/db/schema";
import { ResetPasswordView } from "./reset-password-view";

export default async function ResetPasswordPage({ params }: PageProps<"/reset-password/[token]">) {
  const { token } = await params;

  const [row] = await db.select().from(verificationTokens).where(eq(verificationTokens.token, token)).limit(1);

  const invalidReason = !row ? "invalid" : row.expires < new Date() ? "expired" : null;

  return (
    <ResetPasswordView
      token={token}
      invalidReason={invalidReason as "invalid" | "expired" | null}
    />
  );
}
