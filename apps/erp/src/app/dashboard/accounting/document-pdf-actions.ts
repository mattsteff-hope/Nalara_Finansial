"use server";

import { db } from "@nalara/db";
import { auditLog } from "@nalara/db/schema";
import { sendDocumentPdfEmail } from "@/lib/email";
import { buildDocumentPdf } from "@/lib/document-pdf";
import { loadDocumentPdfData, type DocumentKind } from "@/lib/document-pdf-data";
import { requireAccountingWrite } from "@nalara/auth";
import { getServerI18n } from "@/lib/lang-server";
import { salesAuthErrorKey } from "./auth-error-key";

export type DocumentPdfEmailState = { error?: string; success?: string } | undefined;

const DOC_LABELS: Record<DocumentKind, string> = {
  invoice: "Invoice",
  bill: "Bill",
  "expense-claim": "Expense Claim",
};

const DOC_LABEL_KEYS: Record<DocumentKind, string> = {
  invoice: "acctSales.document.invoice",
  bill: "acctSales.document.bill",
  "expense-claim": "acctSales.document.expenseClaim",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Emails one invoice/bill/expense-claim as a PDF to its customer,
 * vendor, or employee (task #128). Gated the same tier as everyday
 * invoice/bill data entry (requireAccountingWrite: Client Admin,
 * Accountant, Bookkeeper) — sending a document out isn't a ledger
 * mutation like void/approve, but it isn't purely read-only either, so
 * it sits at the same level as issuing the document in the first place
 * rather than being open to Viewer.
 */
export async function emailDocumentPdfAction(_prevState: DocumentPdfEmailState, formData: FormData): Promise<DocumentPdfEmailState> {
  const { t, lang } = await getServerI18n();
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
  const idRaw = formData.get("id");
  const to = formData.get("to");
  const messageRaw = formData.get("message");

  if (typeof kind !== "string" || !(kind in DOC_LABELS)) {
    return { error: t("acctSales.error.unknownDocumentType") };
  }
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) {
    return { error: t("acctSales.error.unknownDocument") };
  }
  if (typeof to !== "string" || !EMAIL_RE.test(to.trim())) {
    return { error: t("acctSales.document.error.invalidRecipient") };
  }
  const message = typeof messageRaw === "string" && messageRaw.trim().length > 0 ? messageRaw.trim().slice(0, 2000) : null;

  const documentKind = kind as DocumentKind;
  const source = await loadDocumentPdfData(documentKind, id, companyId);
  if (!source) {
    return { error: t("acctSales.document.error.notFound") };
  }

  const label = DOC_LABELS[documentKind];
  const documentLabel = t(DOC_LABEL_KEYS[documentKind]);
  let pdfBytes: Uint8Array;
  try {
    pdfBytes = await buildDocumentPdf({ ...source.input, lang });
  } catch {
    return { error: t("acctSales.document.error.generatePdf") };
  }

  try {
    await sendDocumentPdfEmail({
      to: to.trim(),
      companyName: source.input.company.name,
      docLabel: label,
      docNumber: source.input.docNumber,
      message,
      pdfBytes,
      fileName: source.suggestedFileName,
      lang,
    });
  } catch {
    return { error: t("acctSales.document.error.send", { document: documentLabel }) };
  }

  await db.insert(auditLog).values({
    companyId,
    userName: session.user.name ?? session.user.email ?? "Unknown user",
    action: `${label} PDF Emailed`,
    detail: `${source.input.docNumber} sent to ${to.trim()}.`,
  });

  return { success: t("acctSales.document.success.sent", { email: to.trim() }) };
}
