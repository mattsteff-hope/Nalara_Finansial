"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { companies } from "@nalara/db/schema";
import { requirePlatformAdmin } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";

/**
 * Multi-company practice view (Tier 3) — the Nalara Platform Admin
 * landing page (src/app/dashboard/platform-admin/page.tsx) shows every
 * client's health at a glance, but per the role's own spec ("scoped per
 * support case and logged, not a standing view" — see
 * requirePlatformAdmin() in src/lib/auth-helpers.ts), opening any one
 * client's line-item detail requires a short reason and is logged to
 * THAT CLIENT'S OWN audit trail before the detail page ever renders.
 *
 * Logging happens here, in the form submission, rather than in the
 * detail page's Server Component render — Next.js can prefetch a
 * plain <Link> to that route just because it's in the viewport, which
 * would otherwise write a false "accessed" entry nobody actually
 * requested. A form submission is never prefetched, so this is the
 * right place. The trade-off: a Platform Admin who navigates straight
 * to a company's URL by hand (bypassing this form) still passes the
 * role check but won't have logged a reason first — closing that
 * fully is a broader session/authorization hardening question outside
 * this feature's scope.
 */

export type CompanyAccessFormState = { error?: string } | undefined;

export async function requestCompanyAccessAction(_prevState: CompanyAccessFormState, formData: FormData): Promise<CompanyAccessFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session;
  try {
    session = await requirePlatformAdmin();
  } catch {
    return { error: t("projectAdmin.common.notAuthorized") };
  }

  const companyId = Number(formData.get("companyId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!Number.isInteger(companyId)) return { error: t("projectAdmin.access.error.invalidCompany") };
  if (reason.length < 5) return { error: t("projectAdmin.access.error.reason") };

  const [company] = await db.select({ id: companies.id }).from(companies).where(eq(companies.id, companyId)).limit(1);
  if (!company) return { error: t("projectAdmin.access.error.companyNotFound") };

  await db.transaction(async (tx) => {
    await logAudit(tx, {
      companyId,
      userName: `${session.user.name ?? session.user.email ?? t("projectAdmin.common.unknown")} (${roleLabel("Nalara Platform Admin")})`,
      action: t("projectAdmin.audit.platformAccess"),
      detail: reason,
    });
  });

  redirect(`/dashboard/platform-admin/${companyId}`);
}
