"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { auditLog, bills, invoices } from "@nalara/db/schema";
import { requireAccountingWrite } from "@nalara/auth";
import { isBeaMeteraiRequired, BEA_METERAI_DUTY_CENTS } from "@/lib/bea-meterai";
import { getServerI18n } from "@/lib/lang-server";
import { salesAuthErrorKey } from "./auth-error-key";

export type StampDutyActionState = { error?: string; success?: string } | undefined;

type StampDutyDocKind = "invoice" | "bill";

/**
 * Records that a Client Admin/Accountant/Bookkeeper has physically (or
 * via e-meterai/Peruri) affixed and paid the Bea Meterai stamp duty on
 * one invoice or bill (task #132) — a manual acknowledgement, since
 * this app has no way to observe that real-world action on its own.
 * Gated the same tier as everyday accounting data entry
 * (requireAccountingWrite), same reasoning as document-pdf-actions.ts's
 * email action: this isn't a ledger mutation (it never touches
 * totalCents or the journal entry), so it doesn't need void/approve's
 * higher bar, but it's also not purely read-only.
 */
export async function markStampDutyStampedAction(_prevState: StampDutyActionState, formData: FormData): Promise<StampDutyActionState> {
  const { t } = await getServerI18n();
  let session;
  try {
    session = await requireAccountingWrite();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Forbidden:")) {
      return { error: t(salesAuthErrorKey(error)) };
    }
    throw error;
  }
  const companyId = session.user.companyId;
  if (!companyId) {
    return { error: t("acctSales.error.companyNotLinked") };
  }

  const kind = formData.get("kind");
  if (kind !== "invoice" && kind !== "bill") {
    return { error: t("acctSales.error.unknownDocumentType") };
  }
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return { error: t("acctSales.error.unknownDocument") };
  }
  const documentKind = kind as StampDutyDocKind;

  const table = documentKind === "invoice" ? invoices : bills;
  const numberColumn = documentKind === "invoice" ? invoices.invoiceNumber : bills.billNumber;
  const [doc] = await db
    .select({ id: table.id, totalCents: table.totalCents, stampDutyStamped: table.stampDutyStamped, docNumber: numberColumn })
    .from(table)
    .where(and(eq(table.id, id), eq(table.companyId, companyId)))
    .limit(1);
  if (!doc) {
    return { error: t("acctSales.error.documentNotFound") };
  }
  if (!isBeaMeteraiRequired(doc.totalCents)) {
    return { error: t("acctSales.stampDuty.error.belowThreshold") };
  }
  if (doc.stampDutyStamped) {
    return { success: t("acctSales.stampDuty.success.already") };
  }

  const stampedAt = new Date();
  if (documentKind === "invoice") {
    await db.update(invoices).set({ stampDutyStamped: true, stampDutyStampedAt: stampedAt }).where(eq(invoices.id, id));
  } else {
    await db.update(bills).set({ stampDutyStamped: true, stampDutyStampedAt: stampedAt }).where(eq(bills.id, id));
  }

  await db.insert(auditLog).values({
    companyId,
    userName: session.user.name ?? session.user.email ?? "Unknown user",
    action: "Bea Meterai Marked Stamped",
    detail: `${documentKind === "invoice" ? "Invoice" : "Bill"} ${doc.docNumber} (Rp ${(BEA_METERAI_DUTY_CENTS / 100).toLocaleString("id-ID")} stamp duty).`,
  });

  revalidatePath("/dashboard/accounting");

  return { success: t("acctSales.stampDuty.success.marked") };
}
