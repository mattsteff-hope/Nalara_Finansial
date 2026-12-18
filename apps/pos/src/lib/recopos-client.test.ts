import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isRecoposSessionError,
  listOrders,
  mapPayment,
  normalizeRecoposToken,
  RecoposError,
  recoposFetch,
  recoposTokenCandidates,
} from "./recopos-client";

function mockFetchJson(body: unknown, status: number) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("normalizeRecoposToken", () => {
  it("keeps a plain token untouched", () => {
    expect(normalizeRecoposToken("plain.token-value")).toBe("plain.token-value");
  });

  it("extracts Admin-Token from a DevTools cookie row or Cookie header", () => {
    expect(normalizeRecoposToken("Admin-Token=abc123; Path=/; HttpOnly")).toBe("abc123");
    expect(normalizeRecoposToken("Cookie: foo=bar; Admin-Token=abc123; baz=qux")).toBe("abc123");
  });

  it("strips a Bearer prefix, quotes, and pasted whitespace", () => {
    expect(normalizeRecoposToken('Bearer "abc123"')).toBe("abc123");
    expect(normalizeRecoposToken("abc\n123\tabc")).toBe("abc123abc");
  });

  it("returns candidates including the URL-decoded cookie value", () => {
    expect(recoposTokenCandidates("abc%2Fdef")).toEqual(["abc%2Fdef", "abc/def"]);
    expect(recoposTokenCandidates("abc123")).toEqual(["abc123"]);
    expect(recoposTokenCandidates("   ")).toEqual([]);
  });
});

describe("recoposFetch error classification", () => {
  it("returns the JSON body when Recopos responds 200/code 200", async () => {
    mockFetchJson({ code: 200, data: { rows: [] } }, 200);
    await expect(recoposFetch("/admin/baigong/order/list", "token")).resolves.toEqual({
      code: 200,
      data: { rows: [] },
    });
  });

  it("marks an HTTP 401 as a session error", async () => {
    mockFetchJson({ code: 401, msg: "Unauthorized" }, 401);
    const error = await recoposFetch("/admin/baigong/order/list", "token").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RecoposError);
    expect(isRecoposSessionError(error)).toBe(true);
    expect((error as RecoposError).httpStatus).toBe(401);
  });

  it("marks a code 401 inside a 200 response as a session error", async () => {
    mockFetchJson({ code: 401, msg: "未登录" }, 200);
    const error = await recoposFetch("/admin/baigong/order/list", "token").catch((e: unknown) => e);
    expect(isRecoposSessionError(error)).toBe(true);
    expect((error as RecoposError).code).toBe(401);
  });

  it("does not classify unrelated upstream errors as session errors", async () => {
    mockFetchJson({ code: 500, msg: "database timeout" }, 500);
    const error = await recoposFetch("/admin/baigong/order/list", "token").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RecoposError);
    expect(isRecoposSessionError(error)).toBe(false);
  });
});

describe("listOrders", () => {
  it("can do a single tiny request to verify a pasted token", async () => {
    const fetchMock = mockFetchJson({ code: 200, data: { rows: [{ orderNumber: "1" }], total: 50 } }, 200);
    const rows = await listOrders("2026-12-18", "token", { pageSize: 1, maxPages: 1 });
    expect(rows).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.pageSize).toBe(1);
    expect(body.beginTime).toBe("18-12-2026 00:00:00");
  });
});

describe("mapPayment", () => {
  it("maps Recopos payment names to Nalara methods", () => {
    expect(mapPayment("QRIS")).toBe("QRIS");
    expect(mapPayment("Tunai")).toBe("Cash");
    expect(mapPayment("Debit Card")).toBe("Card");
    expect(mapPayment("Transfer")).toBe("Other");
  });
});
