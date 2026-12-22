"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { companyTaxSettings } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";

/**
 * Company-level tax settings (Phase 20) — company NPWP, PKP status, and
 * whether the company elects the PP 23/2018 0.5% Final UMKM tax. One row
 * per company, upserted from a single settings form (see tax-view.tsx).
 */

export type TaxSettingsFormState = { error?: string; success?: string } | undefined;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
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
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: changing tax settings requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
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
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not update tax settings." };
  }

  revalidateAccounting();
  return { success: "Tax settings saved." };
}
