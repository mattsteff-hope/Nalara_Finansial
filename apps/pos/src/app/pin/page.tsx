import Link from "next/link";
import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "@nalara/db";
import { users } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { PinLogin } from "./pin-login";

export const dynamic = "force-dynamic";

/** Staff PIN quick login on a shared POS device (session must already exist). */
export default async function PinPage() {
  const session = await requireSession();
  const companyId = session.user.companyId;
  const staff = companyId
    ? await db
        .select({ id: users.id, name: users.name, role: users.role })
        .from(users)
        .where(and(eq(users.companyId, companyId), isNotNull(users.posPinHash)))
        .orderBy(users.name)
    : [];

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <Link href="/" className="text-sm text-brand underline-offset-4 hover:underline">← Back to POS</Link>
        <span className="text-xs text-muted-foreground">{session.user.name ?? session.user.email}</span>
      </div>
      <h1 className="font-heading text-xl font-bold">Staff PIN</h1>
      <PinLogin users={staff.map((user) => ({ id: user.id, name: user.name ?? user.id, role: user.role }))} />
    </main>
  );
}
