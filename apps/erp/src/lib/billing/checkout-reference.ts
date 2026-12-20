import { randomUUID } from "node:crypto";
import { isPlanCode } from "./plans";

/**
 * Provider-neutral checkout reference IDs (Workstream B3).
 *
 * A hosted-checkout adapter passes this server-issued reference to the
 * provider. Verified callbacks can then map back to the Nalara company and
 * public plan without trusting caller-supplied metadata. The random UUID keeps
 * otherwise identical checkout attempts unique.
 *
 * The `nalara-sub-` prefix is kept for compatibility with the already-shipped
 * Xendit subscription webhook parser.
 */

const REFERENCE_PREFIX = "nalara-sub";
const REFERENCE_PATTERN =
  /^nalara-sub-([1-9]\d*)-(starter|growth)-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export type BillingCheckoutReference = {
  companyId: number;
  planCode: "starter" | "growth";
  nonce: string;
};

export function createBillingCheckoutReference(companyId: number, planCode: string): string {
  if (!Number.isSafeInteger(companyId) || companyId <= 0) {
    throw new RangeError("companyId must be a positive safe integer.");
  }
  if (!isPlanCode(planCode) || planCode === "legacy") {
    throw new Error("Billing checkout references require a public plan code (starter or growth).");
  }
  return `${REFERENCE_PREFIX}-${companyId}-${planCode}-${randomUUID()}`;
}

export function parseBillingCheckoutReference(value: string): BillingCheckoutReference | null {
  const match = REFERENCE_PATTERN.exec(value);
  if (!match) return null;

  const companyId = Number(match[1]);
  if (!Number.isSafeInteger(companyId) || companyId <= 0) return null;
  if (match[2] !== "starter" && match[2] !== "growth") return null;

  return {
    companyId,
    planCode: match[2],
    nonce: match[3].toLowerCase(),
  };
}
