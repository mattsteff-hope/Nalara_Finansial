import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { verificationTokens } from "@nalara/db/schema";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { ResetPasswordForm } from "./reset-password-form";

export default async function ResetPasswordPage({ params }: PageProps<"/reset-password/[token]">) {
  const { token } = await params;

  const [row] = await db.select().from(verificationTokens).where(eq(verificationTokens.token, token)).limit(1);

  const invalidReason = !row
    ? "This reset link is invalid."
    : row.expires < new Date()
      ? "This reset link has expired, request a new one from the login page."
      : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-primary px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Choose a new password</CardTitle>
          <CardDescription>{invalidReason ?? "Pick something you haven&apos;t used before on this account."}</CardDescription>
        </CardHeader>
        {!invalidReason && (
          <CardContent>
            <ResetPasswordForm token={token} />
          </CardContent>
        )}
      </Card>
    </main>
  );
}
