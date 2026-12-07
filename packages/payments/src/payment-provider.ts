import QRCode from "qrcode";

/**
 * Provider-agnostic QRIS/payment-gateway layer (Phase 20). This
 * interface is the seam a real gateway (Xendit, Midtrans, a direct QRIS
 * acquirer, …) drops into later without touching any calling code —
 * per the Tier 1 scoping decision ("provider-agnostic layer, decide
 * later"). Only MockPaymentProvider is implemented: a working sandbox
 * that demos the full QR-generation → payment → ledger-posting flow
 * end-to-end without committing to a specific gateway's API today.
 */

export type PaymentProviderName = "mock" | "xendit" | "midtrans";

export type CreatePaymentParams = {
  amountCents: number;
  referenceId: string; // this app's own reference, e.g. `invoice-42`
  description: string;
};

export type CreatePaymentResult = {
  providerReferenceId: string;
  qrPayloadText: string;
  qrImageDataUrl: string;
  expiresAt: Date;
};

export type PaymentStatus = "Pending" | "Paid" | "Expired" | "Cancelled";

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult>;
  /** Real gateways would poll or receive a webhook; the mock provider has no independent state to check (see qris-actions.ts's "Simulate payment received" control instead), so this simply reports Pending until told otherwise. */
  checkStatus(providerReferenceId: string): Promise<PaymentStatus>;
}

/**
 * Sandbox implementation. The QR payload is a clearly-labeled mock
 * string (NOT a spec-compliant EMVCo QRIS payload — building and
 * cryptographically signing a real one requires a licensed
 * acquirer/PJSP relationship, out of scope here) but IS rendered as a
 * real, scannable QR image via the `qrcode` package, so the UI flow
 * looks and behaves like the real thing end-to-end.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name: PaymentProviderName = "mock";

  async createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult> {
    const providerReferenceId = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const qrPayloadText = [
      "00020101021226MOCKQRIS-NOT-FOR-REAL-PAYMENT",
      `REF:${params.referenceId}`,
      `AMT:${params.amountCents}`,
      `ID:${providerReferenceId}`,
      `DESC:${params.description}`,
    ].join("|");
    const qrImageDataUrl = await QRCode.toDataURL(qrPayloadText, { width: 320, margin: 1 });
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes, typical QRIS session length
    return { providerReferenceId, qrPayloadText, qrImageDataUrl, expiresAt };
  }

  async checkStatus(): Promise<PaymentStatus> {
    return "Pending";
  }
}

export function getPaymentProvider(name: PaymentProviderName): PaymentProvider {
  switch (name) {
    case "mock":
      return new MockPaymentProvider();
    case "xendit":
    case "midtrans":
      throw new Error(`${name} isn't wired up yet — only the "mock" sandbox provider is available in this build.`);
  }
}
