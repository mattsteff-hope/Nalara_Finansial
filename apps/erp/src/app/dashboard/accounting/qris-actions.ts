"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, invoicePayments, invoices, paymentProviderConfigs, paymentRequests } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { postJournalEntry } from "@nalara/accounting-core";
import { formatCents } from "@nalara/accounting-core";
import { getPaymentProvider, type PaymentProviderName } from "@nalara/payments";
import { invoicePaidCents } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";
import { salesAuthErrorKey } from "./auth-error-key";

/**
 * QRIS / provider-agnostic payments (Phase 20). Creating a payment
 * request calls out to whichever PaymentProvider the company has
 * configured (src/lib/payment-provider.ts) — only "mock" is wired up.
 * Marking one paid (via the mock provider's "Simulate payment received"
 * control, standing in for a real gateway's webhook) posts through
 * EXACTLY the same Dr deposit account / Cr Accounts Receivable path
 * recordInvoicePaymentAction uses, and inserts a normal invoicePayments
 * row — a paid QRIS request is indistinguishable from any other invoice
 * payment everywhere except the payment_requests table itself.
 */

export type QrisFormState = { error?: string; success?: string } | undefined;

const QRIS_STATUS_KEYS: Record<string, string> = {
  Pending: "acctSales.qris.status.Pending",
  Paid: "acctSales.qris.status.Paid",
  Expired: "acctSales.qris.status.Expired",
  Cancelled: "acctSales.qris.status.Cancelled",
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

export async function createQrisPaymentAction(_prevState: QrisFormState, formData: FormData): Promise<QrisFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const invoiceId = Number(formData.get("invoiceId"));
  if (!Number.isInteger(invoiceId)) return { error: t("acctSales.error.invalidRequest") };

  const [invoice] = await db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId))).limit(1);
  if (!invoice) return { error: t("acctSales.error.invoiceNotFound") };
  if (invoice.status === "Voided" || invoice.status === "Paid") {
    return { error: t("acctSales.qris.error.invoiceNotAwaiting") };
  }

  const paidSoFar = await invoicePaidCents(db, invoiceId);
  const remainingCents = invoice.totalCents - paidSoFar;
  if (remainingCents <= 0) return { error: t("acctSales.qris.error.nothingToPay") };

  const [config] = await db.select().from(paymentProviderConfigs).where(eq(paymentProviderConfigs.companyId, companyId)).limit(1);
  const providerName: PaymentProviderName = (config?.provider as PaymentProviderName) ?? "mock";
  if (!config?.isActive && config) return { error: t("acctSales.qris.error.providerDisabled") };

  let provider;
  try {
    provider = getPaymentProvider(providerName);
  } catch {
    return { error: t("acctSales.qris.error.providerUnavailable") };
  }

  const result = await provider
    .createPayment({
      amountCents: remainingCents,
      referenceId: `invoice-${invoice.id}`,
      description: `${invoice.invoiceNumber} — ${formatCents(remainingCents)}`,
    })
    .catch(() => null);
  if (!result) return { error: t("acctSales.qris.error.create") };

  try {
    await db.transaction(async (tx) => {
      await tx.insert(paymentRequests).values({
        companyId,
        invoiceId,
        provider: providerName,
        providerReferenceId: result.providerReferenceId,
        amountCents: remainingCents,
        status: "Pending",
        qrPayloadText: result.qrPayloadText,
        qrImageDataUrl: result.qrImageDataUrl,
        expiresAt: result.expiresAt,
        createdByUserId: session.user.id,
      });
      await logAudit(tx, { companyId, userName: actorName(session), action: "QRIS payment request created", detail: `${invoice.invoiceNumber}: ${formatCents(remainingCents)}` });
    });
  } catch {
    return { error: t("acctSales.qris.error.create") };
  }

  revalidateAccounting();
  return { success: t("acctSales.qris.success.created") };
}

export async function cancelQrisPaymentAction(_prevState: QrisFormState, formData: FormData): Promise<QrisFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const requestId = Number(formData.get("requestId"));
  if (!Number.isInteger(requestId)) return { error: t("acctSales.error.invalidRequest") };

  const [pr] = await db.select().from(paymentRequests).where(and(eq(paymentRequests.id, requestId), eq(paymentRequests.companyId, companyId))).limit(1);
  if (!pr) return { error: t("acctSales.qris.error.requestNotFound") };
  if (pr.status !== "Pending") {
    const statusKey = QRIS_STATUS_KEYS[pr.status];
    return {
      error: t("acctSales.qris.error.alreadyStatus", {
        status: statusKey ? t(statusKey) : pr.status,
      }),
    };
  }

  try {
    await db.transaction(async (tx) => {
      await tx.update(paymentRequests).set({ status: "Cancelled" }).where(eq(paymentRequests.id, requestId));
      await logAudit(tx, { companyId, userName: actorName(session), action: "QRIS payment request cancelled", detail: `#${requestId}` });
    });
  } catch {
    return { error: t("acctSales.qris.error.cancel") };
  }

  revalidateAccounting();
  return { success: t("acctSales.qris.success.cancelled") };
}

/**
 * Stands in for the real gateway's payment-confirmation webhook — the
 * mock provider has no independent backend to actually receive a
 * payment, so this button IS the simulated confirmation event. Posts the
 * invoice payment exactly like recordInvoicePaymentAction.
 */
export async function simulatePaymentReceivedAction(_prevState: QrisFormState, formData: FormData): Promise<QrisFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const requestId = Number(formData.get("requestId"));
  if (!Number.isInteger(requestId)) return { error: t("acctSales.error.invalidRequest") };

  const [pr] = await db.select().from(paymentRequests).where(and(eq(paymentRequests.id, requestId), eq(paymentRequests.companyId, companyId))).limit(1);
  if (!pr) return { error: t("acctSales.qris.error.requestNotFound") };
  if (pr.status !== "Pending") {
    const statusKey = QRIS_STATUS_KEYS[pr.status];
    return {
      error: t("acctSales.qris.error.alreadyStatus", {
        status: statusKey ? t(statusKey) : pr.status,
      }),
    };
  }
  if (pr.provider !== "mock") return { error: t("acctSales.qris.error.simulateOnlyMock") };
  if (new Date(pr.expiresAt) < new Date()) {
    await db.update(paymentRequests).set({ status: "Expired" }).where(eq(paymentRequests.id, requestId));
    revalidateAccounting();
    return { error: t("acctSales.qris.error.expired") };
  }

  const [invoice] = await db.select().from(invoices).where(eq(invoices.id, pr.invoiceId)).limit(1);
  if (!invoice) return { error: t("acctSales.error.invoiceNotFound") };
  if (invoice.status === "Voided" || invoice.status === "Paid") {
    return { error: t("acctSales.qris.error.invoiceNotAwaitingAnymore") };
  }

  const [config] = await db.select().from(paymentProviderConfigs).where(eq(paymentProviderConfigs.companyId, companyId)).limit(1);
  let depositAccountId = config?.depositAccountId ?? null;
  if (!depositAccountId) {
    const [bankAccount] = await db
      .select()
      .from(chartOfAccounts)
      .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, "1102")))
      .limit(1);
    if (!bankAccount) return { error: t("acctSales.qris.error.noDepositAccount") };
    depositAccountId = bankAccount.id;
  }

  const paidSoFar = await invoicePaidCents(db, pr.invoiceId);
  const remainingCents = invoice.totalCents - paidSoFar;
  const amountCents = Math.min(pr.amountCents, remainingCents);
  if (amountCents <= 0) return { error: t("acctSales.qris.error.nothingToPay") };

  const [arAccount] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, "1103")))
    .limit(1);
  if (!arAccount) return { error: t("acctSales.error.noArAccountShort") };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: new Date().toISOString().slice(0, 10),
        memo: `QRIS payment received — ${invoice.invoiceNumber}`,
        lines: [
          { coaAccountId: depositAccountId as number, direction: "debit", amountCents },
          { coaAccountId: arAccount.id, direction: "credit", amountCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      const [payment] = await tx
        .insert(invoicePayments)
        .values({
          invoiceId: pr.invoiceId,
          paymentDate: new Date().toISOString().slice(0, 10),
          amountCents,
          depositToAccountId: depositAccountId as number,
          journalEntryId: entryId,
          createdByUserId: session.user.id,
        })
        .returning({ id: invoicePayments.id });

      const newPaidTotal = paidSoFar + amountCents;
      const newStatus = newPaidTotal >= invoice.totalCents ? "Paid" : "PartiallyPaid";
      await tx.update(invoices).set({ status: newStatus }).where(eq(invoices.id, pr.invoiceId));

      await tx.update(paymentRequests).set({ status: "Paid", paidAt: new Date(), invoicePaymentId: payment.id }).where(eq(paymentRequests.id, requestId));

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "QRIS payment received (simulated)",
        detail: `${invoice.invoiceNumber}: ${formatCents(amountCents)}, now ${newStatus}.`,
      });
    });
  } catch {
    return { error: t("acctSales.qris.error.recordPayment") };
  }

  revalidateAccounting();
  return { success: t("acctSales.qris.success.simulated") };
}
