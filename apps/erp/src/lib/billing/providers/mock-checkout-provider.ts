import type {
  BillingCheckoutProvider,
  BillingCheckoutRequest,
  BillingCheckoutResult,
} from "../checkout-provider";

/**
 * Dev-only hosted-checkout fake used to exercise the B4 plan-selection and
 * activation flow without Xendit credentials. It never charges money and must
 * never be returned in production (see checkout-provider-config.ts).
 */
export class MockBillingCheckoutProvider implements BillingCheckoutProvider {
  readonly name = "mock";

  async createHostedCheckout(request: BillingCheckoutRequest): Promise<BillingCheckoutResult> {
    const origin = new URL(request.successUrl).origin;
    return {
      providerSessionId: `mock-session-${request.checkoutSessionId}`,
      checkoutUrl: `${origin}/dashboard/billing?mockCheckout=${request.checkoutSessionId}`,
      expiresAt: new Date(request.now.getTime() + 30 * 60 * 1000),
    };
  }
}
