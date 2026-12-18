/**
 * Workstream A5 — operational guardrails.
 *
 * Structured failure reporting for server-side jobs (backup, sync) and future
 * Billing/AI endpoints. A failure is logged as redacted JSON and, when
 * OPS_ALERT_WEBHOOK_URL is configured, delivered to the operator webhook.
 *
 * Do not pass raw request bodies or credentials in metadata. Keys that look
 * like credentials and common "secret=..." / "Bearer ..." / database-URL forms
 * are redacted before anything reaches a log line or the webhook.
 */

export type OperationalArea = "backup" | "sync" | "billing" | "ai";

export type OperationalFailureInput = {
  area: OperationalArea;
  event: string;
  error: unknown;
  companyId?: number | null;
  metadata?: Record<string, unknown>;
};

export type OperationalFailurePayload = {
  type: "nalara.ops.failure";
  occurredAt: string;
  area: OperationalArea;
  event: string;
  companyId: number | null;
  error: { name: string; message: string; code?: string };
  metadata: unknown;
};

const SENSITIVE_KEY_PATTERN =
  /password|passwd|secret|token|authorization|cookie|credential|api[_-]?key|private[_-]?key|access[_-]?key|session|(^|[_-])pin([_-]|$)|(^|[_-])pinHash$/i;

const SECRET_ASSIGNMENT_PATTERN =
  /\b([A-Za-z0-9_-]*(?:password|passwd|secret|token|api[_-]?key|private[_-]?key|access[_-]?key|authorization|credential)[A-Za-z0-9_-]*)(\s*[=:]\s*)([^\s,;&]+)/gi;

const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const DATABASE_URL_PATTERN = /(postgres(?:ql)?:\/\/[^:\s/]+:)[^@\s/]+@/gi;

const MAX_DEPTH = 6;
const MAX_ARRAY_ITEMS = 50;

/** Redact credential-shaped substrings from free text before it is logged. */
export function sanitizeOperationalText(input: string): string {
  return input
    .replace(BEARER_PATTERN, "Bearer [REDACTED]")
    .replace(DATABASE_URL_PATTERN, "$1[REDACTED]@")
    .replace(SECRET_ASSIGNMENT_PATTERN, "$1$2[REDACTED]");
}

function serializeError(error: unknown): OperationalFailurePayload["error"] {
  if (error instanceof Error) {
    const code = (error as Error & { code?: unknown }).code;
    return {
      name: error.name,
      message: sanitizeOperationalText(error.message),
      ...(typeof code === "string" || typeof code === "number" ? { code: String(code) } : {}),
    };
  }
  return {
    name: "UnknownError",
    message: sanitizeOperationalText(typeof error === "string" ? error : "Non-error value thrown"),
  };
}

function redactValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null) return null;
  if (typeof value === "string") return sanitizeOperationalText(value);
  if (typeof value === "bigint") return value.toString();
  if (typeof value !== "object") return value;

  if (value instanceof Error) return serializeError(value);
  if (depth >= MAX_DEPTH) return "[Truncated]";
  if (seen.has(value)) return "[Circular]";

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.slice(0, MAX_ARRAY_ITEMS).map((item) => redactValue(item, depth + 1, seen));
    }

    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEY_PATTERN.test(key) ? "[REDACTED]" : redactValue(entry, depth + 1, seen);
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

/** Build the redacted payload used for both logs and the operator webhook. */
export function buildOperationalFailurePayload(input: OperationalFailureInput): OperationalFailurePayload {
  return {
    type: "nalara.ops.failure",
    occurredAt: new Date().toISOString(),
    area: input.area,
    event: input.event,
    companyId: input.companyId ?? null,
    error: serializeError(input.error),
    metadata: input.metadata ? redactValue(input.metadata, 0, new WeakSet()) : null,
  };
}

/**
 * Retry an idempotent operation (for example a read-only provider fetch).
 * Callers must only use this for operations that are safe to repeat.
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  options: { attempts?: number; baseDelayMs?: number } = {},
): Promise<T> {
  const attempts = Math.max(1, Math.floor(options.attempts ?? 3));
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 250);
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;
      if (baseDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** (attempt - 1)));
      }
    }
  }

  throw lastError;
}

async function deliverAlert(url: string, payload: OperationalFailurePayload): Promise<void> {
  await withRetry(
    async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2_000);
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`alert webhook returned ${response.status}`);
      } finally {
        clearTimeout(timeout);
      }
    },
    { attempts: 2, baseDelayMs: 250 },
  );
}

/**
 * Log a failure and alert the operator when a webhook is configured. This never
 * throws into the caller's failure path; alert-delivery failures are logged
 * without the webhook URL or raw error text.
 */
export async function reportOperationalFailure(input: OperationalFailureInput): Promise<void> {
  const payload = buildOperationalFailurePayload(input);
  console.error(`[ops] ${JSON.stringify(payload)}`);

  const webhookUrl = process.env.OPS_ALERT_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;

  try {
    await deliverAlert(webhookUrl, payload);
  } catch {
    console.error("[ops] alert webhook delivery failed");
  }
}
