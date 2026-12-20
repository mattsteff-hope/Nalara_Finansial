import { randomUUID } from "node:crypto";
import { isPlanCode } from "../plans";

/**
 * Xendit Subscriptions reference IDs (Workstream B3).
 *
 * Xendit's recurring-plan and recurring-cycle webhook payloads carry the
 * merchant `reference_id` we set when creating the Payment Session. We encode
 * the company and the public plan into that reference so a verified webhook
 * can be attributed to the correct tenant without trusting caller-supplied
 * metadata. The random UUID keeps otherwise identical checkout references
 * unique. Callback authenticity is established separately with Xendit's
 * `x-callback-token` header.
 */

const REFERENCE_PREFIX = "nalara-sub";
const REFERENCE_PATTERN =
  /^nalara-sub-([1-9]\d*)-(starter|growth)-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export type XenditSubscriptionReference = {
  companyId: number;
  planCode: "starter" | "growth";
  nonce: string;
};

export function createXenditSubscriptionReference(companyId: number, planCode: string): string {
  if (!Number.isSafeInteger(companyId) || companyId <= 0) {
    throw new RangeError("companyId must be a positive safe integer.");
  }
  if (!isPlanCode(planCode) || planCode === "legacy") {
    throw new Error("Xendit checkout references require a public plan code (starter or growth).");
  }
  return `${REFERENCE_PREFIX}-${companyId}-${planCode}-${randomUUID()}`;
}

export function parseXenditSubscriptionReference(value: string): XenditSubscriptionReference | null {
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
