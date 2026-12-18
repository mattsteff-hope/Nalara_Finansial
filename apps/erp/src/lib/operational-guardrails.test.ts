import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import { once } from "node:events";
import {
  buildOperationalFailurePayload,
  reportOperationalFailure,
  sanitizeOperationalText,
  withRetry,
} from "./operational-guardrails";

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.OPS_ALERT_WEBHOOK_URL;
});

describe("operational guardrails", () => {
  it("redacts credential-shaped keys and values", () => {
    const payload = buildOperationalFailurePayload({
      area: "sync",
      event: "pull_failed",
      companyId: 7,
      error: new Error(
        "Bearer live-token failed at postgresql://postgres:db-password@example.test/db?token=query-secret",
      ),
      metadata: {
        provider: "shopee",
        accessToken: "metadata-token",
        nested: { authorization: "Bearer nested-token", marketplace: "tokopedia" },
        requestBody: "Authorization: Bearer body-token",
      },
    });

    const text = JSON.stringify(payload);
    expect(text).not.toContain("live-token");
    expect(text).not.toContain("db-password");
    expect(text).not.toContain("query-secret");
    expect(text).not.toContain("metadata-token");
    expect(text).not.toContain("nested-token");
    expect(text).not.toContain("body-token");
    expect(text).toContain("shopee");
    expect(text).toContain("[REDACTED]");
  });

  it("redacts generic secret assignments from free text", () => {
    expect(sanitizeOperationalText("token=abc123 apiKey: key456 password=pw789")).toBe(
      "token=[REDACTED] apiKey: [REDACTED] password=[REDACTED]",
    );
  });

  it("retries an operation until it succeeds", async () => {
    let calls = 0;
    const result = await withRetry(
      async () => {
        calls += 1;
        if (calls < 3) throw new Error("transient");
        return "ok";
      },
      { attempts: 3, baseDelayMs: 0 },
    );
    expect(result).toBe("ok");
    expect(calls).toBe(3);
  });

  it("surfaces the final operation error after retries", async () => {
    let calls = 0;
    await expect(
      withRetry(
        async () => {
          calls += 1;
          throw new Error("still down");
        },
        { attempts: 2, baseDelayMs: 0 },
      ),
    ).rejects.toThrow("still down");
    expect(calls).toBe(2);
  });

  it("delivers an alert webhook end to end without secret values", async () => {
    const received: string[] = [];
    const server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        received.push(Buffer.concat(chunks).toString("utf8"));
        response.writeHead(204);
        response.end();
      });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server has no TCP address");
    process.env.OPS_ALERT_WEBHOOK_URL = `http://127.0.0.1:${address.port}/alerts`;
    vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      await reportOperationalFailure({
        area: "backup",
        event: "company_backup_failed",
        companyId: 12,
        error: new Error("db connection failed: postgresql://postgres:alert-db-secret@example.test/db"),
        metadata: { accessToken: "alert-token", requestBody: "Bearer alert-body-token" },
      });

      expect(received).toHaveLength(1);
      const payload = JSON.parse(received[0]) as {
        type: string;
        area: string;
        event: string;
        companyId: number;
        error: { message: string };
      };
      expect(payload.type).toBe("nalara.ops.failure");
      expect(payload.area).toBe("backup");
      expect(payload.event).toBe("company_backup_failed");
      expect(payload.companyId).toBe(12);
      expect(payload.error.message).toContain("[REDACTED]");
      const body = received[0];
      expect(body).not.toContain("alert-db-secret");
      expect(body).not.toContain("alert-token");
      expect(body).not.toContain("alert-body-token");
    } finally {
      delete process.env.OPS_ALERT_WEBHOOK_URL;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("does not throw when alert delivery fails", async () => {
    process.env.OPS_ALERT_WEBHOOK_URL = "http://127.0.0.1:1/unreachable";
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      reportOperationalFailure({
        area: "sync",
        event: "test_alert_delivery_failure",
        error: new Error("boom"),
      }),
    ).resolves.toBeUndefined();
  });
});
