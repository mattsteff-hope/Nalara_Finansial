import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { companies } from "@nalara/db/schema";
import { requireSession, ROLES } from "@nalara/auth";
import { brandTokensFor } from "@/lib/color-utils";
import { Topbar } from "./topbar";
import { signOutAction } from "./sign-out-action";

/**
 * Shared chrome for every /dashboard/* page (Phase 6, "maintain the
 * UI/UX like the prototype"). Fetches the signed-in user's company once,
 * derives the brand accent's CSS custom properties (see
 * src/lib/color-utils.ts), and injects them as a `:root` override — a
 * real <style> tag rather than an inline style on a wrapper div, so
 * chrome that lives OUTSIDE this layout's subtree (the floating
 * language toggle, rendered by the root layout as a sibling of
 * {children}) still picks up the company's brand color, in both light
 * and dark mode — same as the reference prototype's brand color staying
 * put when dark mode is toggled. Then renders the persistent topbar
 * (logo, section label, dark-mode toggle, settings, sign out) above the
 * page content, mirroring the prototype's #topBar + .container.
 */
export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const session = await requireSession();
  const { companyId, role } = session.user;

  const company = companyId
    ? (await db.select().from(companies).where(eq(companies.id, companyId)).limit(1))[0]
    : null;

  const brandTokens = brandTokensFor(company?.accentColor);
  const isClientAdmin = role === ROLES.CLIENT_ADMIN;

  const brandStyleTag = `:root{--brand:${brandTokens["--brand"]};--brand-hover:${brandTokens["--brand-hover"]};--brand-light:${brandTokens["--brand-light"]};--brand-foreground:${brandTokens["--brand-foreground"]};}`;

  return (
    <div className="min-h-screen bg-background">
      {/* Static, server-computed hex values only, never user-controlled markup. */}
      <style dangerouslySetInnerHTML={{ __html: brandStyleTag }} />
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 p-3 sm:p-5">
        <Topbar
          companyName={company?.name ?? "Nalara Finansial"}
          logoDataUrl={company?.logoDataUrl ?? null}
          accentColor={brandTokens["--brand"]}
          isClientAdmin={isClientAdmin}
          signOutAction={signOutAction}
        />
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">{children}</div>
      </div>
    </div>
  );
}
