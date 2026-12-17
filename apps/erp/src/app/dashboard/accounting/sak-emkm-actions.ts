"use server";

import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { auditLog, financialStatementNotes } from "@nalara/db/schema";
import { requireAccountingWrite } from "@nalara/auth";
import { getServerI18n } from "@/lib/lang-server";

export type SakEmkmNotesActionState = { error?: string; success?: string } | undefined;

const MAX_NOTES_LENGTH = 8000;
const FISCAL_YEAR_RE = /^\d{4}$/;

/**
 * Saves the "Catatan atas Laporan Keuangan" free-text detail for one
 * fiscal year (task #131) — the SAK EMKM Notes' company/period-specific
 * third of three required minimum disclosures (see sak-emkm-pdf.ts's
 * header comment for the other two, which are fixed boilerplate).
 * Gated the same tier as everyday accounting data entry
 * (requireAccountingWrite), same reasoning as document-pdf-actions.ts's
 * email action — composing a disclosure isn't a ledger mutation, but
 * it isn't read-only either.
 */
export async function saveSakEmkmNotesAction(_prevState: SakEmkmNotesActionState, formData: FormData): Promise<SakEmkmNotesActionState> {
  const { lang, t } = await getServerI18n();
  let session;
  try {
    session = await requireAccountingWrite();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Forbidden:")) {
      return { error: t("acctCore.actions.readOnly") };
    }
    throw error;
  }
  const companyId = session.user.companyId;
  if (!companyId) {
    return { error: t("pos.notLinked") };
  }

  const fiscalYear = String(formData.get("fiscalYear") ?? "").trim();
  if (!FISCAL_YEAR_RE.test(fiscalYear)) {
    return { error: t("acctCore.sakEmkm.invalidFiscalYear") };
  }

  const notesTextRaw = formData.get("notesText");
  const notesText = (typeof notesTextRaw === "string" ? notesTextRaw : "").trim();
  if (notesText.length > MAX_NOTES_LENGTH) {
    return {
      error: t("acctCore.sakEmkm.notesTooLong", {
        max: MAX_NOTES_LENGTH.toLocaleString(lang === "id" ? "id-ID" : "en-US"),
      }),
    };
  }

  await db
    .insert(financialStatementNotes)
    .values({ companyId, fiscalYear, notesText, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [financialStatementNotes.companyId, financialStatementNotes.fiscalYear],
      set: { notesText, updatedAt: new Date() },
    });

  await db.insert(auditLog).values({
    companyId,
    userName: session.user.name ?? session.user.email ?? "Unknown user",
    action: "SAK EMKM Notes Updated",
    detail: `Updated the Catatan atas Laporan Keuangan for FY${fiscalYear}.`,
  });

  revalidatePath("/dashboard/accounting");

  return { success: t("acctCore.sakEmkm.saved") };
}
