"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { companies, companyTaxSettings, customers, efakturDocuments, invoiceLines, invoices } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { buildEfakturPayload, generateMockFakturNumber } from "@/lib/efaktur";
import { getServerI18n } from "@/lib/lang-server";
import { salesAuthErrorKey } from "./auth-error-key";

/**
 * Coretax e-Faktur (Phase 20) — "data model + filing UI only" per the
 * Tier 1 scoping decision: everything up to "ready to file" is real
 * (correct field mapping, invoice→JSON payload generation, status
 * tracking per invoice); "Filed" is a simulated status transition, never
 * a live DJP/ASP submission. See src/lib/efaktur.ts.
 */

export type EfakturFormState = { error?: string; success?: string } | undefined;

const EFAKTUR_STATUS_KEYS: Record<string, string> = {
  Draft: "acctSales.efaktur.status.Draft",
  ReadyToFile: "acctSales.efaktur.status.ReadyToFile",
  Filed: "acctSales.efaktur.status.Filed",
  Replaced: "acctSales.efaktur.status.Replaced",
  Cancelled: "acctSales.efaktur.status.Cancelled",
};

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
}

async function getCompanyName(companyId: number): Promise<string> {
  const [company] = await db.select({ name: companies.name }).from(companies).where(eq(companies.id, companyId)).limit(1);
  return company?.name ?? "Your company";
}

/** Creates a Draft e-Faktur for an invoice (or refreshes the existing Draft/ReadyToFile one), snapshotting buyer identity + DPP/PPN from the invoice as it stands right now. */
export async function generateEfakturAction(_prevState: EfakturFormState, formData: FormData): Promise<EfakturFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const invoiceId = Number(formData.get("invoiceId"));
  const transactionCode = String(formData.get("transactionCode") ?? "01");
  if (!Number.isInteger(invoiceId)) return { error: t("acctSales.error.invalidRequest") };

  const [invoice] = await db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId))).limit(1);
  if (!invoice) return { error: t("acctSales.error.invoiceNotFound") };
  if (invoice.status === "Voided") return { error: t("acctSales.efaktur.error.voidedInvoice") };

  const [customer] = await db.select().from(customers).where(eq(customers.id, invoice.customerId)).limit(1);
  if (!customer) return { error: t("acctSales.error.customerNotFound") };

  const lines = await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId)).orderBy(invoiceLines.sortOrder);
  const [taxSettings] = await db.select().from(companyTaxSettings).where(eq(companyTaxSettings.companyId, companyId)).limit(1);

  const [existing] = await db
    .select()
    .from(efakturDocuments)
    .where(and(eq(efakturDocuments.invoiceId, invoiceId), sql`${efakturDocuments.status} IN ('Draft','ReadyToFile')`))
    .limit(1);
  if (existing) {
    return { error: t("acctSales.efaktur.error.unfiledExists") };
  }
  const [filed] = await db.select().from(efakturDocuments).where(and(eq(efakturDocuments.invoiceId, invoiceId), eq(efakturDocuments.status, "Filed"))).limit(1);
  if (filed) {
    return { error: t("acctSales.efaktur.error.filedExists") };
  }

  const ppnRateBps = invoice.subtotalCents > 0 ? Math.round((invoice.ppnCents / invoice.subtotalCents) * 10000) : 1100;
  const payload = buildEfakturPayload({
    fakturNumber: null,
    transactionCode,
    invoiceNumber: invoice.invoiceNumber,
    issueDate: invoice.issueDate,
    sellerNpwp: taxSettings?.npwp ?? null,
    sellerName: await getCompanyName(companyId),
    buyerNpwp: customer.npwp,
    buyerNik: customer.nik,
    buyerName: customer.name,
    buyerAddress: null,
    dppCents: invoice.subtotalCents,
    ppnCents: invoice.ppnCents,
    ppnRateBps,
    lines: lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents })),
  });

  try {
    await db.transaction(async (tx) => {
      await tx.insert(efakturDocuments).values({
        companyId,
        invoiceId,
        transactionCode,
        buyerNpwp: customer.npwp,
        buyerNik: customer.nik,
        buyerName: customer.name,
        buyerAddress: null,
        dppCents: invoice.subtotalCents,
        ppnCents: invoice.ppnCents,
        ppnRateBps,
        status: "ReadyToFile",
        payloadJson: JSON.stringify(payload, null, 2),
        createdByUserId: session.user.id,
      });
      await logAudit(tx, { companyId, userName: actorName(session), action: "e-Faktur generated", detail: `${invoice.invoiceNumber} (${transactionCode})` });
    });
  } catch {
    return { error: t("acctSales.efaktur.error.generate") };
  }

  revalidateAccounting();
  return { success: t("acctSales.efaktur.success.generated") };
}

/** Simulated "file to Coretax" — assigns a mocked NSFP and marks the document Filed. Never a real network call, see src/lib/efaktur.ts. */
export async function fileEfakturAction(_prevState: EfakturFormState, formData: FormData): Promise<EfakturFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const efakturId = Number(formData.get("efakturId"));
  if (!Number.isInteger(efakturId)) return { error: t("acctSales.error.invalidRequest") };

  const [doc] = await db.select().from(efakturDocuments).where(and(eq(efakturDocuments.id, efakturId), eq(efakturDocuments.companyId, companyId))).limit(1);
  if (!doc) return { error: t("acctSales.efaktur.error.notFound") };
  if (doc.status !== "ReadyToFile" && doc.status !== "Draft") {
    const statusKey = EFAKTUR_STATUS_KEYS[doc.status];
    return {
      error: t("acctSales.efaktur.error.cannotFileStatus", {
        status: statusKey ? t(statusKey) : doc.status,
      }),
    };
  }
  if (!doc.buyerNpwp && !doc.buyerNik) {
    return { error: t("acctSales.efaktur.error.buyerNoTaxId") };
  }

  const [{ filedCount }] = await db
    .select({ filedCount: sql<string>`COUNT(*)` })
    .from(efakturDocuments)
    .where(and(eq(efakturDocuments.companyId, companyId), eq(efakturDocuments.status, "Filed")));
  const sequence = Number(filedCount) + 1;
  const year = new Date().getFullYear();
  const fakturNumber = generateMockFakturNumber(doc.transactionCode, sequence, year);

  const [invoice] = await db.select().from(invoices).where(eq(invoices.id, doc.invoiceId)).limit(1);
  const [taxSettings] = await db.select().from(companyTaxSettings).where(eq(companyTaxSettings.companyId, companyId)).limit(1);
  const lines = invoice ? await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, invoice.id)).orderBy(invoiceLines.sortOrder) : [];

  const payload = buildEfakturPayload({
    fakturNumber,
    transactionCode: doc.transactionCode,
    invoiceNumber: invoice?.invoiceNumber ?? "?",
    issueDate: invoice?.issueDate ?? "",
    sellerNpwp: taxSettings?.npwp ?? null,
    sellerName: await getCompanyName(companyId),
    buyerNpwp: doc.buyerNpwp,
    buyerNik: doc.buyerNik,
    buyerName: doc.buyerName,
    buyerAddress: doc.buyerAddress,
    dppCents: doc.dppCents,
    ppnCents: doc.ppnCents,
    ppnRateBps: doc.ppnRateBps,
    lines: lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents })),
  });

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(efakturDocuments)
        .set({ status: "Filed", fakturNumber, filedAt: new Date(), filedByUserId: session.user.id, payloadJson: JSON.stringify(payload, null, 2) })
        .where(eq(efakturDocuments.id, efakturId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "e-Faktur filed (simulated)", detail: fakturNumber });
    });
  } catch {
    return { error: t("acctSales.efaktur.error.file") };
  }

  revalidateAccounting();
  return { success: t("acctSales.efaktur.success.filed", { fakturNumber }) };
}

/** Discards an unfiled document, or cancels/withdraws a Filed one (Coretax terms this Pembatalan for a filed document). */
export async function cancelEfakturAction(_prevState: EfakturFormState, formData: FormData): Promise<EfakturFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const efakturId = Number(formData.get("efakturId"));
  if (!Number.isInteger(efakturId)) return { error: t("acctSales.error.invalidRequest") };

  const [doc] = await db.select().from(efakturDocuments).where(and(eq(efakturDocuments.id, efakturId), eq(efakturDocuments.companyId, companyId))).limit(1);
  if (!doc) return { error: t("acctSales.efaktur.error.notFound") };
  if (doc.status === "Cancelled" || doc.status === "Replaced") {
    const statusKey = EFAKTUR_STATUS_KEYS[doc.status];
    return {
      error: t("acctSales.efaktur.error.alreadyStatus", {
        status: statusKey ? t(statusKey) : doc.status,
      }),
    };
  }

  try {
    await db.transaction(async (tx) => {
      await tx.update(efakturDocuments).set({ status: "Cancelled" }).where(eq(efakturDocuments.id, efakturId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "e-Faktur cancelled", detail: doc.fakturNumber ?? `draft for invoice #${doc.invoiceId}` });
    });
  } catch {
    return { error: t("acctSales.efaktur.error.cancel") };
  }

  revalidateAccounting();
  return { success: t("acctSales.efaktur.success.cancelled") };
}

/** Faktur Pengganti — creates a new Draft document replacing a Filed one (e.g. after a price correction), re-snapshotting the invoice's current DPP/PPN. */
export async function createReplacementEfakturAction(_prevState: EfakturFormState, formData: FormData): Promise<EfakturFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const efakturId = Number(formData.get("efakturId"));
  if (!Number.isInteger(efakturId)) return { error: t("acctSales.error.invalidRequest") };

  const [oldDoc] = await db.select().from(efakturDocuments).where(and(eq(efakturDocuments.id, efakturId), eq(efakturDocuments.companyId, companyId))).limit(1);
  if (!oldDoc) return { error: t("acctSales.efaktur.error.notFound") };
  if (oldDoc.status !== "Filed") return { error: t("acctSales.efaktur.error.onlyFiledReplace") };

  const [invoice] = await db.select().from(invoices).where(eq(invoices.id, oldDoc.invoiceId)).limit(1);
  if (!invoice) return { error: t("acctSales.error.invoiceNotFound") };
  const lines = await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, invoice.id)).orderBy(invoiceLines.sortOrder);
  const [taxSettings] = await db.select().from(companyTaxSettings).where(eq(companyTaxSettings.companyId, companyId)).limit(1);

  const ppnRateBps = invoice.subtotalCents > 0 ? Math.round((invoice.ppnCents / invoice.subtotalCents) * 10000) : 1100;
  const payload = buildEfakturPayload({
    fakturNumber: null,
    transactionCode: oldDoc.transactionCode,
    invoiceNumber: invoice.invoiceNumber,
    issueDate: invoice.issueDate,
    sellerNpwp: taxSettings?.npwp ?? null,
    sellerName: await getCompanyName(companyId),
    buyerNpwp: oldDoc.buyerNpwp,
    buyerNik: oldDoc.buyerNik,
    buyerName: oldDoc.buyerName,
    buyerAddress: oldDoc.buyerAddress,
    dppCents: invoice.subtotalCents,
    ppnCents: invoice.ppnCents,
    ppnRateBps,
    lines: lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents })),
  });

  try {
    await db.transaction(async (tx) => {
      await tx.insert(efakturDocuments).values({
        companyId,
        invoiceId: oldDoc.invoiceId,
        transactionCode: oldDoc.transactionCode,
        buyerNpwp: oldDoc.buyerNpwp,
        buyerNik: oldDoc.buyerNik,
        buyerName: oldDoc.buyerName,
        buyerAddress: oldDoc.buyerAddress,
        dppCents: invoice.subtotalCents,
        ppnCents: invoice.ppnCents,
        ppnRateBps,
        status: "ReadyToFile",
        payloadJson: JSON.stringify(payload, null, 2),
        replacesEfakturId: oldDoc.id,
        createdByUserId: session.user.id,
      });
      await tx.update(efakturDocuments).set({ status: "Replaced" }).where(eq(efakturDocuments.id, oldDoc.id));
      await logAudit(tx, { companyId, userName: actorName(session), action: "e-Faktur replacement created (Faktur Pengganti)", detail: oldDoc.fakturNumber ?? "" });
    });
  } catch {
    return { error: t("acctSales.efaktur.error.replace") };
  }

  revalidateAccounting();
  return { success: t("acctSales.efaktur.success.replacement") };
}
