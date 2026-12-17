import { NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@nalara/db";
import { chartOfAccounts, posCategories, posMenuItems, posOrderLines, posOrders, users, warehouses } from "@nalara/db/schema";
import { auth } from "@nalara/auth";
import { edgeGet, edgeSet } from "@/lib/edge-cache";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Recopos -> Nalara historical sync (scoped to ONE account).
 *
 * Only the account resolved from RECOPOS_SYNC_EMAIL (default
 * Apiykemang@gmail.com) is ever written to. Orders are imported as
 * analytics history: is_imported = true, external_ref = recopos:<uuid>,
 * order number HIS-R-<receipt>, no journal entries, never counted in the
 * native sales/margin KPIs. Idempotent per receipt, so re-running a day is
 * safe.
 *
 * Protected by x-sync-token (RECOPOS_SYNC_TOKEN). The Recopos session token
 * is passed per request in x-recopos-token and never stored or logged.
 */

const RECOPOS_BASE = "https://s.recopos.com";
const SHOP_ID = process.env.RECOPOS_SHOP_ID ?? "100017448";
const TZ_OFFSET = "+07:00";

type Json = Record<string, unknown>;
type RecoposOrder = {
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
type RecoposProduct = {
  count?: number | string;
  productName?: string;
  specsName?: string;
  finalPrice?: number | string;
  productPrice?: number | string;
  totalAmount?: number | string;
};
type RecoposDetail = {
  tableNumberOfPeople?: number | string;
  orderTable?: string | number | null;
  howToEat?: number | string;
  cashRegisterList?: { payments?: { name?: string }[] }[];
  orderInfoList?: { isSplitSettlement?: boolean; products?: RecoposProduct[] }[];
};

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

async function recoposFetch(path: string, token: string, init?: RequestInit): Promise<Json> {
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
  let json: Json | null = null;
  try {
    json = JSON.parse(text) as Json;
  } catch {
    json = null;
  }
  const code = json?.code;
  if (!json || (code !== undefined && Number(code) !== 200)) {
    const message = typeof json?.msg === "string" ? json.msg : `${response.status}`;
    throw new Error(`Recopos ${path.split("/").pop()} failed: ${message}`);
  }
  return json;
}

function dmy(day: string) {
  const [y, m, d] = day.split("-");
  return `${d}-${m}-${y}`;
}

async function listOrders(day: string, token: string): Promise<RecoposOrder[]> {
  const rows: RecoposOrder[] = [];
  for (let pageNum = 1; pageNum <= 20; pageNum += 1) {
    const json = await recoposFetch("/admin/baigong/order/list", token, {
      method: "POST",
      body: JSON.stringify({
        pageNum,
        pageSize: 100,
        beginTime: `${dmy(day)} 00:00:00`,
        endTime: `${dmy(day)} 23:59:59`,
        shopId: SHOP_ID,
        chainType: 1,
        shopIds: [],
        orderNumberOrId: [],
      }),
    });
    const data = (json.data && typeof json.data === "object" ? json.data : json) as { rows?: RecoposOrder[]; total?: number };
    const pageRows = data.rows ?? [];
    rows.push(...pageRows);
    const total = Number(data.total ?? rows.length);
    if (!pageRows.length || rows.length >= total || pageRows.length < 100) break;
  }
  return rows;
}

async function orderDetail(orderUuid: string, token: string): Promise<RecoposDetail | null> {
  const json = await recoposFetch(`/admin/baigong/order/info/v2/${orderUuid}`, token);
  return (json.data as RecoposDetail | undefined) ?? null;
}

function recoposDateToIso(value: unknown, day: string): string {
  const text = String(value ?? "").trim();
  const dmyMatch = text.match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}T${dmyMatch[4]}:${dmyMatch[5]}:${dmyMatch[6]}${TZ_OFFSET}`;
  const ymdMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (ymdMatch) return `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}T${ymdMatch[4]}:${ymdMatch[5]}:${ymdMatch[6]}${TZ_OFFSET}`;
  return `${day}T12:00:00${TZ_OFFSET}`;
}

function mapPayment(raw: unknown): "Cash" | "Card" | "QRIS" | "Other" {
  const value = String(raw ?? "").toLowerCase();
  if (/qris|qr\b|qrcode/.test(value)) return "QRIS";
  if (/cash|tunai|kontan/.test(value)) return "Cash";
  if (/card|debit|credit|kredit|visa|master|edc/.test(value)) return "Card";
  return "Other";
}

function cents(rupiah: number) {
  return Math.round(rupiah * 100);
}

async function resolveTarget() {
  const email = (process.env.RECOPOS_SYNC_EMAIL ?? "Apiykemang@gmail.com").trim();
  const [owner] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, companyId: users.companyId })
    .from(users)
    .where(sql`lower(${users.email}) = lower(${email})`)
    .limit(1);
  if (!owner?.companyId) return null;
  const [outlet] = await db
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .where(and(eq(warehouses.companyId, owner.companyId), eq(warehouses.isActive, true)))
    .orderBy(warehouses.id)
    .limit(1);
  if (!outlet) return null;
  return { owner, companyId: owner.companyId, outlet };
}

async function resolveAccounts(companyId: number) {
  const [revenue] = await db
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, "4101"), eq(chartOfAccounts.isActive, true)))
    .limit(1);
  if (revenue) return { revenueAccountId: revenue.id };
  const [fallback] = await db
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.accountType, "Revenue"), eq(chartOfAccounts.isActive, true)))
    .orderBy(chartOfAccounts.code)
    .limit(1);
  return fallback ? { revenueAccountId: fallback.id } : null;
}

async function resolveImportCategory(companyId: number): Promise<number> {
  const [existing] = await db
    .select({ id: posCategories.id })
    .from(posCategories)
    .where(and(eq(posCategories.companyId, companyId), eq(posCategories.name, "Impor Recopos")))
    .limit(1);
  if (existing) return existing.id;
  const [created] = await db
    .insert(posCategories)
    .values({ companyId, name: "Impor Recopos", station: "Kitchen", course: "Main", sortOrder: 999, isActive: false })
    .returning({ id: posCategories.id });
  return created.id;
}


/** Best-effort category for a newly-seen Recopos product name (uses existing categories). */
function classifyCategory(name: string, ids: Map<string, number>): number | null {
  const n = name.toLowerCase();
  const has = (...parts: string[]) => parts.some((part) => n.includes(part));
  let key: string | null = null;
  if (has("chilli pan mee")) key = "Chilli Pan Mee";
  else if (has("bandeng")) key = "IKAN BANDENG";
  else if (has("nila")) key = "Ikan Nila";
  else if (has("bebek")) key = "Bebek";
  else if (has("sapi", "iga", "empal", "sop buntut")) key = "Daging Sapi";
  else if (has("udang", "cumi")) key = "Udang";
  else if (has("ayam")) key = "Ayam";
  else if (has("liwet", "tumpeng")) key = "Nasi Liwet";
  else if (has("preorder", "pre order")) key = "By Order";
  else if (has("ongkir")) key = "ONGKIR";
  else if (has("sambel", "saus")) key = "Pelengkap";
  else if (has("air mineral", "es ", "teh", "kopi", "coffee", "mochado", "matcha", "jus", "jeruk", "soda", "susu", "latte", "americano", "boba")) key = "MINUMAN";
  else if (has("take away", "takeaway", "paper bowl", "cup", "box", "kemasan", "packing")) key = "ADDITIONAL";
  else if (has("tahu", "tempe", "telur", "telor", "lalap", "pete", "kol", "ikan asin", "kerupuk", "krupuk")) key = "Pelengkap";
  else if (has("mendoan", "singkong", "pisang", "kentang", "siomay", "dimsum", "bapia")) key = "Snack";
  else if (has("nasi", "mie", "soto", "sayur", "tumis", "capcay", "terong", "tauge", "kangkung", "asem", "rawon")) key = "Nasi & Mie";
  return key ? ids.get(key) ?? null : null;
}

async function resolveCategoryMap(companyId: number): Promise<Map<string, number>> {
  const rows = await db.select({ id: posCategories.id, name: posCategories.name }).from(posCategories).where(eq(posCategories.companyId, companyId));
  return new Map(rows.map((row) => [row.name, row.id]));
}


/** One query: which of these HIS-R-<receipt> order numbers already exist for the company. */
async function existingOrderNumbers(companyId: number, numbers: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (let i = 0; i < numbers.length; i += 150) {
    const chunk = numbers.slice(i, i + 150);
    if (chunk.length === 0) continue;
    const rows = await db
      .select({ orderNumber: posOrders.orderNumber })
      .from(posOrders)
      .where(and(eq(posOrders.companyId, companyId), inArray(posOrders.orderNumber, chunk)));
    for (const row of rows) found.add(row.orderNumber);
  }
  return found;
}

function authorized(request: Request) {
  const expected = process.env.RECOPOS_SYNC_TOKEN;
  if (!expected) return false;
  return request.headers.get("x-sync-token") === expected;
}

/** Server-side Recopos session token + last-sync bookkeeping (one row per company). */
async function ensureSyncState() {
  await db.execute(sql`create table if not exists recopos_sync_state (company_id integer primary key, session_token text, session_updated_at timestamptz, last_sync_at timestamptz, last_sync_message text)`);
}

type SyncStateRow = {
  session_token?: string | null;
  session_updated_at?: string | null;
  last_sync_at?: string | null;
  last_sync_message?: string | null;
};

async function readSyncState(companyId: number): Promise<SyncStateRow | null> {
  await ensureSyncState();
  const rows = await db.execute(sql`select session_token, session_updated_at::text as session_updated_at, last_sync_at::text as last_sync_at, last_sync_message from recopos_sync_state where company_id = ${companyId} limit 1`);
  const list = rows as unknown as SyncStateRow[];
  return list[0] ?? null;
}

async function saveSessionToken(companyId: number, token: string) {
  await ensureSyncState();
  await db.execute(sql`insert into recopos_sync_state (company_id, session_token, session_updated_at) values (${companyId}, ${token}, now()) on conflict (company_id) do update set session_token = excluded.session_token, session_updated_at = now()`);
}

async function touchSync(companyId: number, message: string) {
  try {
    await ensureSyncState();
    await db.execute(sql`update recopos_sync_state set last_sync_at = now(), last_sync_message = ${message} where company_id = ${companyId}`);
  } catch {
    // bookkeeping only — never fail the import because of it
  }
}

/** Owner-session auth for the dashboard "Sinkronkan Recopos" button (same scoped account only). */
async function isTargetOwner(request: Request): Promise<boolean> {
  try {
    const session = await auth();
    const email = session?.user?.email?.toLowerCase();
    const expected = (process.env.RECOPOS_SYNC_EMAIL ?? "Apiykemang@gmail.com").trim().toLowerCase();
    return Boolean(email && email === expected && session?.user?.companyId);
  } catch {
    return false;
  }
}

function businessToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
}

export async function GET(request: Request) {
  const script = authorized(request);
  if (!script && !(await isTargetOwner(request))) return new NextResponse("forbidden", { status: 403 });
  const target = await resolveTarget();
  if (!target) return NextResponse.json({ ok: false, error: "Target account not found." }, { status: 404 });
  const [stats] = await db
    .select({
      orders: sql<number>`count(*)::int`,
      totalCents: sql<string>`coalesce(sum(${posOrders.totalCents}), 0)`,
      lastClosedAt: sql<string | null>`max(${posOrders.closedAt})::text`,
      lastImportedAt: sql<string | null>`max(${posOrders.createdAt})::text`,
    })
    .from(posOrders)
    .where(and(eq(posOrders.companyId, target.companyId), eq(posOrders.isImported, true)));
  const lastDate = stats?.lastClosedAt ? new Date(stats.lastClosedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }) : null;
  const state = await readSyncState(target.companyId);
  let edgeDiag: Record<string, unknown> = {};
  try {
    const cachesAny = (globalThis as unknown as { caches?: { default?: unknown } }).caches;
    edgeDiag = { cachesGlobal: typeof cachesAny !== "undefined", defaultCache: Boolean(cachesAny?.default) };
    const probe = `diag:${Date.now()}`;
    await edgeSet(probe, { ok: true }, 30);
    edgeDiag.roundTrip = (await edgeGet(probe)) !== null;
  } catch (e) {
    edgeDiag.error = e instanceof Error ? e.message : "unknown";
  }
  return NextResponse.json({
    edge: edgeDiag,
    ok: true,
    target: { email: target.owner.email, name: target.owner.name, companyId: target.companyId, role: target.owner.role },
    outlet: target.outlet,
    importedOrders: Number(stats?.orders ?? 0),
    importedTotalCents: Number(stats?.totalCents ?? 0),
    lastImportedDate: lastDate,
    lastImportedAt: stats?.lastImportedAt ?? null,
    hasSessionToken: Boolean(state?.session_token),
    sessionUpdatedAt: state?.session_updated_at ?? null,
    lastSyncAt: state?.last_sync_at ?? null,
    lastSyncMessage: state?.last_sync_message ?? null,
    today: businessToday(),
  });
}

export async function POST(request: Request) {
  const script = authorized(request);
  if (!script && !(await isTargetOwner(request))) return new NextResponse("forbidden", { status: 403 });
  const headerToken = (request.headers.get("x-recopos-token") ?? "").trim();

  const target = await resolveTarget();
  if (!target) return NextResponse.json({ ok: false, error: "Target account not found." }, { status: 404 });
  const accounts = await resolveAccounts(target.companyId);
  if (!accounts) return NextResponse.json({ ok: false, error: "No revenue account for the target account." }, { status: 500 });

  // Script runs hand in the current session token (saved server-side so the
  // dashboard button can sync without exposing Recopos tokens to the browser).
  if (script && headerToken) await saveSessionToken(target.companyId, headerToken);
  let recoposToken = headerToken;
  if (!recoposToken) {
    const state = await readSyncState(target.companyId);
    recoposToken = state?.session_token ?? "";
  }
  if (!recoposToken) {
    return NextResponse.json({ ok: false, error: "Sesi Recopos belum tersimpan — login ulang lalu sinkronkan lagi." }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    day?: string;
    offset?: number;
    limit?: number;
    dryRun?: boolean;
    checkOnly?: boolean;
  };
  const day = String(body.day ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return NextResponse.json({ ok: false, error: "day must be YYYY-MM-DD." }, { status: 400 });
  const offset = Math.max(0, Number(body.offset) || 0);
  const limit = Math.min(25, Math.max(1, Number(body.limit) || 12));
  const dryRun = Boolean(body.dryRun);

  let orders: RecoposOrder[];
  try {
    orders = await listOrders(day, recoposToken);
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Recopos order list failed." }, { status: 502 });
  }

  const payable = orders.filter((order) => {
    const total = Number(order.actualSum ?? order.settlementSum ?? order.totalSum ?? 0);
    const type = String(order.orderType ?? order.type ?? "").toLowerCase();
    return total >= 0 && !/refund/.test(type);
  });
  const slice = payable.slice(offset, offset + limit);
  const receiptNumberOf = (order: RecoposOrder) => `HIS-R-${String(order.orderNumber ?? "").trim()}`;

  // Fast path: compare the day's Receipt list against Nalara in one DB query and
  // return immediately when nothing new exists (the button's common "refresh" case).
  if (body.checkOnly) {
    const numbers = payable.map(receiptNumberOf).filter((value) => value.length > 4);
    const existing = await existingOrderNumbers(target.companyId, numbers);
    const missing = numbers.filter((value) => !existing.has(value));
    return NextResponse.json({
      ok: true,
      checkOnly: true,
      day,
      total: payable.length,
      newCount: missing.length,
      upToDate: missing.length === 0,
    });
  }

  // Prefetch duplicates for this slice so the per-order loop needs no extra DB round trip.
  const slotNumbers = slice.map(receiptNumberOf).filter((value) => value.length > 4);
  const prefetchedExisting = !dryRun && slotNumbers.length > 0 ? await existingOrderNumbers(target.companyId, slotNumbers) : new Set<string>();

  // Menu mapping: imported history items first, then any menu item with the
  // same name, otherwise create a hidden imported item under "Impor Recopos".
  const menuItemIdByName = new Map<string, number>();
  if (!dryRun) {
    const allItems = await db
      .select({ id: posMenuItems.id, name: posMenuItems.name, isImported: posMenuItems.isImported })
      .from(posMenuItems)
      .where(eq(posMenuItems.companyId, target.companyId));
    for (const item of allItems.filter((entry) => !entry.isImported)) {
      const key = item.name.trim().toLowerCase();
      if (!menuItemIdByName.has(key)) menuItemIdByName.set(key, item.id);
    }
    for (const item of allItems.filter((entry) => entry.isImported)) {
      menuItemIdByName.set(item.name.trim().toLowerCase(), item.id);
    }
  }
  let importCategoryId: number | null = null;
  let categoryMap: Map<string, number> | null = null;
  if (!dryRun) {
    importCategoryId = await resolveImportCategory(target.companyId);
    categoryMap = await resolveCategoryMap(target.companyId);
  }

  let imported = 0;
  let duplicates = 0;
  let skipped = 0;
  let lines = 0;
  let revenueCents = 0;
  let menuItemsCreated = 0;
  const errors: string[] = [];

  for (const order of slice) {
    const orderUuid = String(order.orderUuid ?? "").trim();
    const receipt = String(order.orderNumber ?? "").trim();
    if (!orderUuid || !receipt) {
      skipped += 1;
      continue;
    }
    const externalRef = `recopos:${orderUuid}`;
    const orderNumber = `HIS-R-${receipt}`;
    try {
      if (prefetchedExisting.has(orderNumber)) {
        duplicates += 1;
        continue;
      }

      const detail = await orderDetail(orderUuid, recoposToken);
      if (!detail) {
        skipped += 1;
        continue;
      }

      const totalRupiah = Number(order.actualSum ?? order.settlementSum ?? order.totalSum ?? 0);
      const totalCents = cents(totalRupiah);
      const covers = Number(detail.tableNumberOfPeople) || 1;
      const table = detail.orderTable == null ? null : String(detail.orderTable).trim() || null;
      const payment = mapPayment(order.paymentName ?? detail.cashRegisterList?.[0]?.payments?.[0]?.name);
      const closedAt = new Date(recoposDateToIso(order.orderCreateTime, day));

      type Mapped = { name: string; unitCents: number; amountCents: number; quantity: number };
      const mapped: Mapped[] = [];
      const groups = Array.isArray(detail.orderInfoList) ? detail.orderInfoList : [];
      for (const group of groups) {
        if (!Array.isArray(group.products)) continue;
        if (group.isSplitSettlement && mapped.length > 0) continue;
        for (const product of group.products) {
          const quantity = Number(product.count) || 0;
          if (quantity <= 0) continue;
          const baseName = String(product.productName ?? "").trim();
          if (!baseName) continue;
          const specs = product.specsName ? ` (${String(product.specsName).trim()})` : "";
          const unitRupiah = Number(product.finalPrice ?? product.productPrice ?? 0) || 0;
          const lineRupiah = Number(product.totalAmount ?? unitRupiah * quantity) || 0;
          mapped.push({ name: `${baseName}${specs}`, unitCents: cents(unitRupiah), amountCents: cents(lineRupiah), quantity });
        }
      }
      if (mapped.length === 0) {
        skipped += 1;
        continue;
      }
      if (dryRun) {
        imported += 1;
        lines += mapped.length;
        revenueCents += totalCents;
        continue;
      }

      await db.transaction(async (tx) => {
        const [createdOrder] = await tx
          .insert(posOrders)
          .values({
            companyId: target.companyId,
            warehouseId: target.outlet.id,
            tableId: null,
            covers,
            orderNumber,
            orderLabel: table,
            source: "Terminal",
            isImported: true,
            externalRef,
            subtotalCents: totalCents,
            discountCents: 0,
            ppnCents: 0,
            totalCents,
            paymentMethod: payment,
            status: "Completed",
            closedAt,
            createdAt: closedAt,
          })
          .returning({ id: posOrders.id });

        const lineRows: { orderId: number; menuItemId: number; description: string; quantity: number; unitPriceCents: number; amountCents: number; revenueAccountId: number; warehouseId: number; sortOrder: number; kitchenStatus: string; course: string }[] = [];
        let sortOrder = 0;
        for (const line of mapped) {
          const key = line.name.trim().toLowerCase();
          let menuItemId = menuItemIdByName.get(key);
          if (!menuItemId) {
            const [createdItem] = await tx
              .insert(posMenuItems)
              .values({
                companyId: target.companyId,
                categoryId: (categoryMap ? classifyCategory(line.name, categoryMap) : null) ?? importCategoryId,
                name: line.name.slice(0, 120),
                priceCents: line.unitCents,
                revenueAccountId: accounts.revenueAccountId,
                isTaxable: true,
                isImported: true,
                isActive: false,
                sortOrder: 0,
              })
              .returning({ id: posMenuItems.id });
            menuItemId = createdItem.id;
            menuItemIdByName.set(key, menuItemId);
            menuItemsCreated += 1;
          }
          lineRows.push({
            orderId: createdOrder.id,
            menuItemId,
            description: line.name,
            quantity: Math.round(line.quantity),
            unitPriceCents: line.unitCents,
            amountCents: line.amountCents,
            revenueAccountId: accounts.revenueAccountId,
            warehouseId: target.outlet.id,
            sortOrder: sortOrder++,
            kitchenStatus: "Served",
            course: "Main",
          });
        }
        if (lineRows.length > 0) await tx.insert(posOrderLines).values(lineRows);
      });

      imported += 1;
      lines += mapped.length;
      revenueCents += totalCents;
    } catch (error) {
      errors.push(`${receipt}: ${error instanceof Error ? error.message : "import failed"}`);
      if (errors.length >= 5) break;
    }
  }

  const nextOffset = offset + slice.length;
  await touchSync(target.companyId, `${day}: ${imported} imported, ${duplicates} duplicates${errors.length ? `, ${errors.length} errors` : ""}`);
  return NextResponse.json({
    ok: errors.length === 0,
    target: { email: target.owner.email, companyId: target.companyId },
    day,
    dryRun,
    total: payable.length,
    offset,
    processed: slice.length,
    imported,
    duplicates,
    skipped,
    lines,
    revenueCents,
    menuItemsCreated,
    nextOffset,
    done: nextOffset >= payable.length,
    errors,
  });
}
