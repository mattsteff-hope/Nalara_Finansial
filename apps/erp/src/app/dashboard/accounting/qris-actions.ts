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
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const invoiceId = Number(formData.get("invoiceId"));
  if (!Number.isInteger(invoiceId)) return { error: "Invalid request." };

  const [invoice] = await db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, companyId))).limit(1);
  if (!invoice) return { error: "Invoice not found." };
  if (invoice.status === "Voided" || invoice.status === "Paid") return { error: "This invoice isn't awaiting payment." };

  const paidSoFar = await invoicePaidCents(db, invoiceId);
  const remainingCents = invoice.totalCents - paidSoFar;
  if (remainingCents <= 0) return { error: "Nothing left to pay on this invoice." };

  const [config] = await db.select().from(paymentProviderConfigs).where(eq(paymentProviderConfigs.companyId, companyId)).limit(1);
  const providerName: PaymentProviderName = (config?.provider as PaymentProviderName) ?? "mock";
  if (!config?.isActive && config) return { error: "Payment provider is turned off in Settings." };

  let provider;
  try {
    provider = getPaymentProvider(providerName);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Payment provider not available." };
  }

  const result = await provider.createPayment({
    amountCents: remainingCents,
    referenceId: `invoice-${invoice.id}`,
    description: `${invoice.invoiceNumber} — ${formatCents(remainingCents)}`,
  });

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
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create the payment request." };
  }

  revalidateAccounting();
  return { success: "QR code generated." };
}

export async function cancelQrisPaymentAction(_prevState: QrisFormState, formData: FormData): Promise<QrisFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const requestId = Number(formData.get("requestId"));
  if (!Number.isInteger(requestId)) return { error: "Invalid request." };

  const [pr] = await db.select().from(paymentRequests).where(and(eq(paymentRequests.id, requestId), eq(paymentRequests.companyId, companyId))).limit(1);
  if (!pr) return { error: "Payment request not found." };
  if (pr.status !== "Pending") return { error: `Already ${pr.status}.` };

  await db.transaction(async (tx) => {
    await tx.update(paymentRequests).set({ status: "Cancelled" }).where(eq(paymentRequests.id, requestId));
    await logAudit(tx, { companyId, userName: actorName(session), action: "QRIS payment request cancelled", detail: `#${requestId}` });
  });

  revalidateAccounting();
  return { success: "Cancelled." };
}

/**
 * Stands in for the real gateway's payment-confirmation webhook — the
 * mock provider has no independent backend to actually receive a
 * payment, so this button IS the simulated confirmation event. Posts the
 * invoice payment exactly like recordInvoicePaymentAction.
 */
export async function simulatePaymentReceivedAction(_prevState: QrisFormState, formData: FormData): Promise<QrisFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const requestId = Number(formData.get("requestId"));
  if (!Number.isInteger(requestId)) return { error: "Invalid request." };

  const [pr] = await db.select().from(paymentRequests).where(and(eq(paymentRequests.id, requestId), eq(paymentRequests.companyId, companyId))).limit(1);
  if (!pr) return { error: "Payment request not found." };
  if (pr.status !== "Pending") return { error: `Already ${pr.status}.` };
  if (pr.provider !== "mock") return { error: "Simulated confirmation is only available for the mock provider." };
  if (new Date(pr.expiresAt) < new Date()) {
    await db.update(paymentRequests).set({ status: "Expired" }).where(eq(paymentRequests.id, requestId));
    revalidateAccounting();
    return { error: "This QR code has expired — generate a new one." };
  }

  const [invoice] = await db.select().from(invoices).where(eq(invoices.id, pr.invoiceId)).limit(1);
  if (!invoice) return { error: "Invoice not found." };
  if (invoice.status === "Voided" || invoice.status === "Paid") return { error: "This invoice isn't awaiting payment anymore." };

  const [config] = await db.select().from(paymentProviderConfigs).where(eq(paymentProviderConfigs.companyId, companyId)).limit(1);
  let depositAccountId = config?.depositAccountId ?? null;
  if (!depositAccountId) {
    const [bankAccount] = await db
      .select()
      .from(chartOfAccounts)
      .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, "1102")))
      .limit(1);
    if (!bankAccount) return { error: "No deposit account configured — set one in Tax & Payments Settings, or add a Bank Accounts account (code 1102)." };
    depositAccountId = bankAccount.id;
  }

  const paidSoFar = await invoicePaidCents(db, pr.invoiceId);
  const remainingCents = invoice.totalCents - paidSoFar;
  const amountCents = Math.min(pr.amountCents, remainingCents);
  if (amountCents <= 0) return { error: "Nothing left to pay on this invoice." };

  const [arAccount] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, "1103")))
    .limit(1);
  if (!arAccount) return { error: 'No "Accounts Receivable" account found (code 1103).' };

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
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not record this payment." };
  }

  revalidateAccounting();
  return { success: "Payment received (simulated) — invoice updated." };
}
