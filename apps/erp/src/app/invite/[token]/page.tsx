import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { companies, invites } from "@nalara/db/schema";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { AcceptInviteForm } from "./accept-invite-form";

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;

  const [row] = await db
    .select({ invite: invites, companyName: companies.name })
    .from(invites)
    .innerJoin(companies, eq(invites.companyId, companies.id))
    .where(eq(invites.token, token))
    .limit(1);

  const invalidReason = !row
    ? "This invite link is invalid."
    : row.invite.acceptedAt
      ? "This invite has already been used."
      : row.invite.expiresAt < new Date()
        ? "This invite has expired, ask your Client Admin to send a new one."
        : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-primary px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Join {row?.companyName ?? "Nalara Finansial"}</CardTitle>
          <CardDescription>
            {invalidReason ??
              `You've been invited to join ${row!.companyName} as ${/^[aeiou]/i.test(row!.invite.role) ? "an" : "a"} ${row!.invite.role}.`}
          </CardDescription>
        </CardHeader>
        {!invalidReason && (
          <CardContent>
            <AcceptInviteForm token={token} />
          </CardContent>
        )}
      </Card>
    </main>
  );
}
