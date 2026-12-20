import type { BillingCheckoutProvider } from "./checkout-provider";
import { MockBillingCheckoutProvider } from "./providers/mock-checkout-provider";

/**
 * Resolve the host-checkout adapter for this environment. Only the local mock
 * adapter exists today and it is explicitly disabled in production, even if
 * BILLING_PROVIDER is misconfigured. A real Xendit adapter can be added here
 * once credentials and sandbox verification are available.
 */
export function getConfiguredBillingCheckoutProvider(): BillingCheckoutProvider | null {
  if (process.env.NODE_ENV === "production") return null;
  if (process.env.BILLING_PROVIDER !== "mock") return null;
  return new MockBillingCheckoutProvider();
}
