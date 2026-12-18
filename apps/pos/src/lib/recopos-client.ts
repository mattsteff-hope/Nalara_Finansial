/**
 * Minimal Recopos admin API client used by the server-side sync.
 *
 * Recopos authenticates with the value of its `Admin-Token` cookie, sent here
 * as `Authorization: Bearer <token>`. The token is a session credential and
 * must never be returned to the browser or written to logs.
 */

export const RECOPOS_BASE = "https://s.recopos.com";
export const RECOPOS_SHOP_ID = process.env.RECOPOS_SHOP_ID ?? "100017448";
const TZ_OFFSET = "+07:00";

export type RecoposJson = Record<string, unknown>;
export type RecoposOrder = {
  orderUuid?: string;
  orderNumber?: string;
  actualSum?: number | string;
  settlementSum?: number | string;
  totalSum?: number | string;
  paymentName?: string;
  orderCreateTime?: string;
  orderType?: string;
  type?: string;
};
export type RecoposProduct = {
  count?: number | string;
  productName?: string;
  specsName?: string;
  finalPrice?: number | string;
  productPrice?: number | string;
  totalAmount?: number | string;
};
export type RecoposDetail = {
  tableNumberOfPeople?: number | string;
  orderTable?: string | number | null;
  howToEat?: number | string;
  cashRegisterList?: { payments?: { name?: string }[] }[];
  orderInfoList?: { isSplitSettlement?: boolean; products?: RecoposProduct[] }[];
};

type RecoposErrorCode = string | number | null;

export class RecoposError extends Error {
  readonly path: string;
  readonly httpStatus: number;
  readonly code: RecoposErrorCode;
  /** True when Recopos rejected the session (expired/invalid Admin-Token). */
  readonly sessionExpired: boolean;

  constructor(
    path: string,
    message: string,
    details: { httpStatus: number; code: RecoposErrorCode; sessionExpired: boolean },
  ) {
    super(`Recopos ${path.split("/").pop()} failed: ${message}`);
    this.name = "RecoposError";
    this.path = path;
    this.httpStatus = details.httpStatus;
    this.code = details.code;
    this.sessionExpired = details.sessionExpired;
  }
}

export function isRecoposSessionError(error: unknown): boolean {
  return error instanceof RecoposError && error.sessionExpired;
}

function looksLikeAuthFailure(httpStatus: number, code: RecoposErrorCode, message: string) {
  const codeNumber = code === null ? null : Number(code);
  if (httpStatus === 401 || httpStatus === 403) return true;
  if (codeNumber === 401 || codeNumber === 403) return true;
  return /unauthori[sz]ed|\b401\b|\b403\b|not logged in|login required|session|token|expired|kadaluarsa|认证|未登录|重新登录|登录超时/i.test(
    message,
  );
}

export async function recoposFetch(path: string, token: string, init?: RequestInit): Promise<RecoposJson> {
  const response = await fetch(RECOPOS_BASE + path, {
    ...init,
    headers: {
      Accept: "application/json, text/plain, */*",
      Authorization: `Bearer ${token}`,
      Referer: RECOPOS_BASE + "/",
      Origin: RECOPOS_BASE,
      ...(init?.method === "POST" ? { "content-type": "application/json;charset=utf-8" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const text = await response.text();
  let json: RecoposJson | null = null;
  try {
    json = JSON.parse(text) as RecoposJson;
  } catch {
    json = null;
  }
  const rawCode = json?.code;
  const code: RecoposErrorCode =
    rawCode === undefined || rawCode === null ? null : typeof rawCode === "number" ? rawCode : String(rawCode);
  const codeNumber = code === null ? null : Number(code);
  // Recopos signals errors both through the HTTP status and through `code`
  // inside a 200 response (e.g. an expired session returns `{code: 401}`).
  const failed = !json || !response.ok || (rawCode !== undefined && codeNumber !== 200);
  if (!failed) return json as RecoposJson;
  const message = typeof json?.msg === "string" && json.msg.trim() ? json.msg.trim() : `HTTP ${response.status}`;
  throw new RecoposError(path, message, {
    httpStatus: response.status,
    code,
    sessionExpired: looksLikeAuthFailure(response.status, code, message),
  });
}

/* ------------------------------------------------------------------ */
/* Token input helpers — the dashboard lets the owner paste the cookie */
/* value copied from their already-logged-in Recopos tab.               */
/* ------------------------------------------------------------------ */

export function normalizeRecoposToken(raw: string): string {
  let value = String(raw ?? "").trim();
  if (!value) return "";
  value = value.replace(/^cookie\s*:\s*/i, "");
  const cookieMatch = value.match(/(?:^|;\s*)Admin-Token=([^;]*)/i);
  if (cookieMatch) value = cookieMatch[1];
  value = value.trim().replace(/^authorization\s*:\s*/i, "").replace(/^bearer\s+/i, "").trim();
  value = value.replace(/^["']+|["']+$/g, "");
  // A header value cannot contain whitespace; stripped pasted line breaks too.
  value = value.replace(/\s+/g, "");
  return value;
}

/** Raw token first, then the URL-decoded form (Chrome shows encoded cookie values). */
export function recoposTokenCandidates(raw: string): string[] {
  const normalized = normalizeRecoposToken(raw);
  if (!normalized) return [];
  const candidates = [normalized];
  try {
    const decoded = decodeURIComponent(normalized);
    if (decoded && decoded !== normalized) candidates.push(decoded);
  } catch {
    // not URL-encoded — use the value as-is
  }
  return candidates;
}

export function dmy(day: string) {
  const [y, m, d] = day.split("-");
  return `${d}-${m}-${y}`;
}

export async function listOrders(
  day: string,
  token: string,
  options?: { pageSize?: number; maxPages?: number },
): Promise<RecoposOrder[]> {
  const pageSize = Math.max(1, Math.floor(options?.pageSize ?? 100));
  const maxPages = Math.max(1, Math.floor(options?.maxPages ?? 20));
  const rows: RecoposOrder[] = [];
  for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
    const json = await recoposFetch("/admin/baigong/order/list", token, {
      method: "POST",
      body: JSON.stringify({
        pageNum,
        pageSize,
        beginTime: `${dmy(day)} 00:00:00`,
        endTime: `${dmy(day)} 23:59:59`,
        shopId: RECOPOS_SHOP_ID,
        chainType: 1,
        shopIds: [],
        orderNumberOrId: [],
      }),
    });
    const data = (json.data && typeof json.data === "object" ? json.data : json) as {
      rows?: RecoposOrder[];
      total?: number;
    };
    const pageRows = data.rows ?? [];
    rows.push(...pageRows);
    const total = Number(data.total ?? rows.length);
    if (!pageRows.length || rows.length >= total || pageRows.length < pageSize) break;
  }
  return rows;
}

export async function orderDetail(orderUuid: string, token: string): Promise<RecoposDetail | null> {
  const json = await recoposFetch(`/admin/baigong/order/info/v2/${orderUuid}`, token);
  return (json.data as RecoposDetail | undefined) ?? null;
}

export function recoposDateToIso(value: unknown, day: string): string {
  const text = String(value ?? "").trim();
  const dmyMatch = text.match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (dmyMatch)
    return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}T${dmyMatch[4]}:${dmyMatch[5]}:${dmyMatch[6]}${TZ_OFFSET}`;
  const ymdMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (ymdMatch)
    return `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}T${ymdMatch[4]}:${ymdMatch[5]}:${ymdMatch[6]}${TZ_OFFSET}`;
  return `${day}T12:00:00${TZ_OFFSET}`;
}

export function mapPayment(raw: unknown): "Cash" | "Card" | "QRIS" | "Other" {
  const value = String(raw ?? "").toLowerCase();
  if (/qris|qr\b|qrcode/.test(value)) return "QRIS";
  if (/cash|tunai|kontan/.test(value)) return "Cash";
  if (/card|debit|credit|kredit|visa|master|edc/.test(value)) return "Card";
  return "Other";
}

export function cents(rupiah: number) {
  return Math.round(rupiah * 100);
}

export function businessToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
}
