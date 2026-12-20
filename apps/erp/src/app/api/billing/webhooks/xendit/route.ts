import { createHash } from "node:crypto";
import { BillingSubscriptionEventError } from "@/lib/billing/subscription-events";
import { ingestBillingSubscriptionEvent } from "@/lib/billing/webhook-events";
import {
  normalizeXenditSubscriptionWebhook,
  verifyXenditCallbackToken,
  XenditWebhookError,
} from "@/lib/billing/providers/xendit-webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Xendit Subscriptions webhook endpoint (Workstream B3).
 *
 * Security: the dashboard callback token is compared before the body is read
 * or parsed; a missing expected token disables the endpoint. Only canonical
 * fields are persisted by the ingestion service; raw bodies and callback
 * tokens are never logged. This route requires migration 0033 in the target
 * database and must not be deployed before that migration is applied.
 */
export async function POST(request: Request): Promise<Response> {
  const expectedToken = process.env.XENDIT_CALLBACK_TOKEN;
  if (!expectedToken) {
    console.error("Xendit billing webhook is not configured: XENDIT_CALLBACK_TOKEN is missing.");
    return Response.json({ error: "Billing webhook is not configured." }, { status: 503 });
  }

  const providedToken = request.headers.get("x-callback-token");
  if (!verifyXenditCallbackToken(providedToken, expectedToken)) {
    console.warn("Rejected Xendit billing webhook with an invalid callback token.");
    return Response.json({ error: "Invalid callback token." }, { status: 401 });
  }

  const rawBody = await request.text();
  if (rawBody.length > 256 * 1024) {
    return Response.json({ error: "Webhook body is too large." }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    console.warn("Rejected Xendit billing webhook with invalid JSON.");
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // The ledger stores only this digest of the raw provider body.
  const payloadHash = createHash("sha256").update(rawBody, "utf8").digest("hex");

  let normalized;
  try {
    normalized = normalizeXenditSubscriptionWebhook(payload, payloadHash);
  } catch (error) {
    if (error instanceof XenditWebhookError) {
      console.warn(`Rejected Xendit billing webhook: ${error.message}`);
      return Response.json({ error: "Invalid Xendit billing webhook." }, { status: 400 });
    }
    throw error;
  }

  if (normalized.kind === "ignored") {
    return Response.json({ received: true, ignored: true });
  }

  try {
    const result = await ingestBillingSubscriptionEvent(normalized.event);
    return Response.json({ received: true, status: result.status });
  } catch (error) {
    if (error instanceof BillingSubscriptionEventError) {
      console.warn(
        `Rejected Xendit billing event ${normalized.event.providerEventId}: ${error.message}`,
      );
      return Response.json({ error: "Billing event was rejected." }, { status: 400 });
    }
    // Unknown failures may be transient (for example a database problem), so
    // Xendit should retry. Do not log the raw payload or callback token.
    console.error(
      `Failed to process Xendit billing event ${normalized.event.providerEventId}:`,
      error instanceof Error ? error.message : "unknown error",
    );
    return Response.json({ error: "Billing webhook processing failed." }, { status: 500 });
  }
}
