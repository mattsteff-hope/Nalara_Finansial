import { and, count, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { companies, users, warehouses } from "@nalara/db/schema";
import { requireSession, ROLES } from "@nalara/auth";
import { AppShell } from "@/components/app-shell";
import { signOutAction } from "./sign-out-action";

/**
 * Shared shell for every /dashboard/* page: Fern Mist canvas, persistent
 * left workspace navigation, compact top bar, and one Pure Ledger White
 * workspace sheet (Brand Book Vol. 02 §10 "Desktop UI"). The palette is
 * fixed to Option 24 — a company keeps its name and logo, but never
 * changes the chrome accent colour.
 */
export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const session = await requireSession();
  const { companyId, role } = session.user;

  const company = companyId
    ? (await db.select().from(companies).where(eq(companies.id, companyId)).limit(1))[0]
    : null;

  const isClientAdmin = role === ROLES.CLIENT_ADMIN;
  const isPlatformAdmin = role === ROLES.NALARA_PLATFORM_ADMIN;

  const [userCount] = companyId
    ? await db.select({ value: count() }).from(users).where(eq(users.companyId, companyId))
    : [{ value: 0 }];
  const activeUserCount = Number(userCount?.value ?? 0);

  const warehouse = companyId
    ? (
        await db
          .select({ name: warehouses.name })
          .from(warehouses)
          .where(and(eq(warehouses.companyId, companyId), eq(warehouses.isActive, true)))
          .limit(1)
      )[0]
    : null;

  return (
    <AppShell
      companyName={company?.name ?? null}
      logoDataUrl={company?.logoDataUrl ?? null}
      warehouseName={warehouse?.name ?? null}
      activeUserCount={activeUserCount}
      userName={session.user.name ?? ""}
      userEmail={session.user.email ?? ""}
      role={role}
      isClientAdmin={isClientAdmin}
      isPlatformAdmin={isPlatformAdmin}
      signOutAction={signOutAction}
    >
      {children}
    </AppShell>
  );
}
