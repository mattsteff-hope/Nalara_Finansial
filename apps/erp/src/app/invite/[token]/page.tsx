import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { companies, invites } from "@nalara/db/schema";
import { InviteView } from "./invite-view";

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;

  const [row] = await db
    .select({ invite: invites, companyName: companies.name })
    .from(invites)
    .innerJoin(companies, eq(invites.companyId, companies.id))
    .where(eq(invites.token, token))
    .limit(1);

  const invalidReason = !row
    ? "invalid"
    : row.invite.acceptedAt
      ? "used"
      : row.invite.expiresAt < new Date()
        ? "expired"
        : null;

  return (
    <InviteView
      token={token}
      companyName={row?.companyName ?? "Nalara Finansial"}
      role={row?.invite.role ?? ""}
      invalidReason={(invalidReason as "invalid" | "used" | "expired" | null) ?? null}
    />
  );
}
