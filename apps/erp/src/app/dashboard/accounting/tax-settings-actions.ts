"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { companyTaxSettings } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";

/**
 * Company-level tax settings (Phase 20) — company NPWP, PKP status, and
 * whether the company elects the PP 23/2018 0.5% Final UMKM tax. One row
 * per company, upserted from a single settings form (see tax-view.tsx).
 */

export type TaxSettingsFormState = { error?: string; success?: string } | undefined;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

function authErrorMessage(error: unknown, t: (key: string) => string): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("read-only in Accounting")) return t("acctOps.error.readOnly");
  if (message.includes("linked to a company")) return t("settingsAuth.error.notLinked");
  return t("acctOps.error.notAuthorized");
}

async function requireCompanyId() {
  const session = await requireAccountingWrite();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Your account isn't linked to a company.");
  return { session, companyId };
}

function revalidateAccounting() {
  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard");
}

export async function updateTaxSettingsAction(_prevState: TaxSettingsFormState, formData: FormData): Promise<TaxSettingsFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctOps.tax.error.forbidden", { role: roleLabel(session.user.role) }) };
  }

  const npwp = String(formData.get("npwp") ?? "").trim();
  const isPkp = formData.get("isPkp") === "on";
  const pphFinalUmkmEnabled = formData.get("pphFinalUmkmEnabled") === "on";

  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(companyTaxSettings).where(eq(companyTaxSettings.companyId, companyId)).limit(1);
      if (existing) {
        await tx
          .update(companyTaxSettings)
          .set({ npwp: npwp || null, isPkp, pphFinalUmkmEnabled, updatedAt: new Date() })
          .where(eq(companyTaxSettings.id, existing.id));
      } else {
        await tx.insert(companyTaxSettings).values({ companyId, npwp: npwp || null, isPkp, pphFinalUmkmEnabled });
      }
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Tax settings updated",
        detail: `NPWP ${npwp || "(none)"}, PKP ${isPkp ? "yes" : "no"}, Final UMKM ${pphFinalUmkmEnabled ? "enabled" : "disabled"}.`,
      });
    });
  } catch {
    return { error: t("acctOps.tax.error.save") };
  }

  revalidateAccounting();
  return { success: t("acctOps.tax.success.saved") };
}
