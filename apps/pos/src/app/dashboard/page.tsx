import { and, eq, gte, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@nalara/db";
import { inventoryItems, inventoryStock, posCategories, posMenuItems, posOrderLines, posOrders, posShifts, warehouses } from "@nalara/db/schema";
import { requireSession, canOperatePos, canManagePosSetup, canViewKitchenDisplay, canViewOwnerDashboard } from "@nalara/auth";
import { formatCents } from "@nalara/accounting-core";
import { getManagerOverview, getDayClose, todayInBusinessTimeZone, rangeStart } from "@/lib/pos-reports";
import { PosChrome } from "../pos-chrome";

export const dynamic = "force-dynamic";

const BUSINESS_TIME_ZONE = "Asia/Jakarta";

function pct(part: number, total: number) {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "brand" | "ok" | "warn" | "muted" }) {
  const toneClass =
    tone === "brand"
      ? "text-brand"
      : tone === "ok"
        ? "text-emerald-600 dark:text-emerald-300"
        : tone === "warn"
          ? "text-amber-600 dark:text-amber-300"
          : "text-foreground";
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-card p-3.5">
      <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className={`font-heading text-[20px] font-extrabold leading-tight tabular-nums ${toneClass}`}>{value}</p>
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Owner dashboard — the single "how is the restaurant doing" screen. */
export default async function OwnerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) redirect("/");
  if (!canViewOwnerDashboard(session.user.role)) redirect("/?tab=floor");

  const params = await searchParams;
  const outlets = await db
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .where(and(eq(warehouses.companyId, companyId), eq(warehouses.isActive, true)))
    .orderBy(warehouses.name);
  if (outlets.length === 0) redirect("/");
  const requestedOutletId = Number(params.outlet);
  const outlet = outlets.find((row) => row.id === requestedOutletId) ?? outlets[0];
  const requestedDays = Number(params.days);
  const days = requestedDays === 1 || requestedDays === 7 || requestedDays === 30 ? requestedDays : 7;
  const start = rangeStart(days);

  const nativeInRange = and(
    eq(posOrders.companyId, companyId),
    eq(posOrders.warehouseId, outlet.id),
    eq(posOrders.status, "Completed"),
    eq(posOrders.isImported, false),
    gte(posOrders.closedAt, start),
  );
  const hourExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'HH24')`;

  // Everything on the dashboard is independent — one parallel batch instead of
  // 9 sequential Supabase round trips (the old page took ~5s to open).
  const [overview, todayClose, coversRows, hourlyRows, categoryRows, shiftRows, shiftCountRows, importedRows, stockRows] = await Promise.all([
    getManagerOverview(companyId, outlet.id, days),
    getDayClose(companyId, outlet.id, todayInBusinessTimeZone()),
    db
      .select({ covers: sql<number>`coalesce(sum(${posOrders.covers}), 0)`, withCovers: sql<number>`count(${posOrders.covers})` })
      .from(posOrders)
      .where(nativeInRange),
    db
      .select({ hour: hourExpr, totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`, orderCount: sql<number>`count(*)` })
      .from(posOrders)
      .where(nativeInRange)
      .groupBy(hourExpr)
      .orderBy(hourExpr),
    db
      .select({
        name: sql<string>`coalesce(${posCategories.name}, 'Tanpa kategori')`,
        totalCents: sql<number>`coalesce(sum(${posOrderLines.amountCents}), 0)`,
        quantity: sql<number>`coalesce(sum(${posOrderLines.quantity}), 0)`,
      })
      .from(posOrderLines)
      .innerJoin(posOrders, eq(posOrders.id, posOrderLines.orderId))
      .leftJoin(posMenuItems, eq(posMenuItems.id, posOrderLines.menuItemId))
      .leftJoin(posCategories, eq(posCategories.id, posMenuItems.categoryId))
      .where(nativeInRange)
      .groupBy(sql`coalesce(${posCategories.name}, 'Tanpa kategori')`)
      .orderBy(sql`coalesce(sum(${posOrderLines.amountCents}), 0) desc`)
      .limit(7),
    db
      .select()
      .from(posShifts)
      .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, outlet.id), eq(posShifts.status, "Open")))
      .limit(1),
    db
      .select({ n: sql<number>`count(*)` })
      .from(posShifts)
      .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, outlet.id))),
    db
      .select({
        count: sql<number>`count(*)`,
        totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
        lastDate: sql<string>`max(${posOrders.closedAt})`,
      })
      .from(posOrders)
      .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outlet.id), eq(posOrders.isImported, true))),
    db
      .select({ items: sql<number>`count(*)`, qty: sql<number>`coalesce(sum(${inventoryStock.quantityOnHand}), 0)` })
      .from(inventoryItems)
      .leftJoin(inventoryStock, and(eq(inventoryStock.itemId, inventoryItems.id), eq(inventoryStock.warehouseId, outlet.id)))
      .where(and(eq(inventoryItems.companyId, companyId), eq(inventoryItems.isActive, true))),
  ]);

  const coversRow = coversRows[0];
  const shift = shiftRows[0];
  const shiftCount = shiftCountRows[0];
  const importedRow = importedRows[0];
  const stockRow = stockRows[0];
  const totalCovers = Number(coversRow?.covers ?? 0);
  const avgPerCoverCents = totalCovers > 0 ? Math.round(overview.revenueCents / totalCovers) : 0;

  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const key = String(hour).padStart(2, "0");
    const row = hourlyRows.find((item) => item.hour === key);
    return { hour, totalCents: Number(row?.totalCents ?? 0), orderCount: Number(row?.orderCount ?? 0) };
  });
  const peakHour = hourly.reduce((best, current) => (current.totalCents > best.totalCents ? current : best), hourly[0]);

  const lowStockCount = overview.lowStock.length;
  const marginPct = overview.revenueCents > 0 ? Math.round((overview.grossProfitCents / overview.revenueCents) * 100) : 0;
  const maxDaily = Math.max(1, ...overview.daily.map((row) => row.salesCents));
  const maxHour = Math.max(1, ...hourly.map((row) => row.totalCents));
  const maxCategory = Math.max(1, ...categoryRows.map((row) => Number(row.totalCents)));

  // ---------- historical (imported) performance, shown separately ----------
  const importedMonthExpr = sql<string>`to_char(${posOrders.closedAt} AT TIME ZONE '${sql.raw(BUSINESS_TIME_ZONE)}', 'YYYY-MM')`;
  const importedMonthlyRows = await db
    .select({
      month: importedMonthExpr,
      totalCents: sql<number>`coalesce(sum(${posOrders.totalCents}), 0)`,
      orderCount: sql<number>`count(*)`,
    })
    .from(posOrders)
    .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outlet.id), eq(posOrders.isImported, true)))
    .groupBy(importedMonthExpr)
    .orderBy(sql`${importedMonthExpr} desc`)
    .limit(6);
  const importedMonthly = importedMonthlyRows.reverse().map((row) => ({ month: row.month, totalCents: Number(row.totalCents), orderCount: Number(row.orderCount) }));
  const maxImportedMonth = Math.max(1, ...importedMonthly.map((row) => row.totalCents));

  const importedTopRows = await db
    .select({
      name: posOrderLines.description,
      quantity: sql<number>`coalesce(sum(${posOrderLines.quantity}), 0)`,
      revenueCents: sql<number>`coalesce(sum(${posOrderLines.amountCents}), 0)`,
    })
    .from(posOrderLines)
    .innerJoin(posOrders, eq(posOrders.id, posOrderLines.orderId))
    .where(and(eq(posOrders.companyId, companyId), eq(posOrders.warehouseId, outlet.id), eq(posOrders.isImported, true)))
    .groupBy(posOrderLines.description)
    .orderBy(sql`coalesce(sum(${posOrderLines.quantity}), 0) desc`)
    .limit(5);

  // today vs the same weekday last week (native only)
  const weekdayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const [todayY, todayM, todayD] = todayInBusinessTimeZone().split("-").map(Number);
  const todayDate = new Date(Date.UTC(todayY, todayM - 1, todayD));
  const lastWeekDate = new Date(todayDate.getTime() - 7 * 24 * 60 * 60 * 1000);
  const lastWeekKey = lastWeekDate.toISOString().slice(0, 10);
  const lastWeekRevenue = overview.daily.find((row) => row.day === lastWeekKey)?.salesCents ?? 0;
  const todayRevenue = overview.daily.find((row) => row.day === todayInBusinessTimeZone())?.salesCents ?? 0;
  const wowDelta = lastWeekRevenue > 0 ? Math.round(((todayRevenue - lastWeekRevenue) / lastWeekRevenue) * 100) : null;

  const rangeLabel = days === 1 ? "Hari ini" : days === 7 ? "7 hari terakhir" : "30 hari terakhir";
  const todayStr = todayInBusinessTimeZone();
  const todaySalesCents = overview.daily.find((row) => row.day === todayStr)?.salesCents ?? 0;

  return (
    <PosChrome
      todaysSalesFormatted={formatCents(todaySalesCents)}
      outlets={outlets}
      currentOutletId={outlet.id}
      showSwitcher={outlets.length > 1}
      canViewKitchen={canViewKitchenDisplay(session.user.role)}
      canOperate={canOperatePos(session.user.role)}
      canInventory={canManagePosSetup(session.user.role)}
      canReports={canManagePosSetup(session.user.role)}
      userName={session.user.name ?? session.user.email ?? null}
      userRole={session.user.role}
      pageTitle="Dasbor pemilik"
      pageSubtitle={`${outlet.name} · ${rangeLabel}`}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            {[1, 7, 30].map((value) => (
              <Link
                key={value}
                href={`/dashboard?outlet=${outlet.id}&days=${value}`}
                className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${
                  days === value ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card text-muted-foreground hover:bg-accent"
                }`}
              >
                {value === 1 ? "Hari ini" : `${value} hari`}
              </Link>
            ))}
          </div>
          <div className="flex gap-2 text-[11px]">
            <Link href={`/?tab=terminal&outlet=${outlet.id}`} className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold text-brand hover:bg-accent">Buka kasir</Link>
            <Link href={`/manager?outlet=${outlet.id}`} className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold hover:bg-accent">Manajer</Link>
            <Link href={`/reports?outlet=${outlet.id}`} className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold hover:bg-accent">Laporan</Link>
            <a href={`/dashboard/export?outlet=${outlet.id}&days=${days}`} className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold text-brand hover:bg-accent">Unduh CSV</a>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          <Kpi label="Omzet" value={formatCents(overview.revenueCents)} hint={`${overview.orderCount} transaksi${wowDelta !== null ? ` · ${wowDelta >= 0 ? "+" : ""}${wowDelta}% vs ${weekdayNames[todayDate.getDay()]} lalu` : ""}`} tone="brand" />
          <Kpi label="Rata-rata / transaksi" value={formatCents(overview.avgTicketCents)} hint={rangeLabel} />
          <Kpi label="Tamu (pax)" value={String(totalCovers)} hint={`Rp ${Math.round(avgPerCoverCents / 100).toLocaleString("id-ID")} / tamu`} />
          <Kpi label="HPP" value={formatCents(overview.cogsCents)} hint={`${overview.revenueCents > 0 ? 100 - marginPct : 0}% dari omzet`} tone="warn" />
          <Kpi label="Laba kotor" value={formatCents(overview.grossProfitCents)} hint={`Margin ${marginPct}%`} tone="ok" />
          <Kpi label="Pajak & diskon" value={formatCents(overview.ppnCents + overview.discountCents)} hint={`PB1 ${formatCents(overview.ppnCents)} · diskon ${formatCents(overview.discountCents)}`} tone="muted" />
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.4fr_1fr]">
          <section className="rounded-xl border border-border bg-card p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-extrabold">Tren omzet</p>
              <p className="text-[10px] text-muted-foreground">{rangeLabel}</p>
            </div>
            <div className="mt-3 flex h-36 items-end gap-1">
              {overview.daily.length === 0 && <p className="text-[11px] text-muted-foreground">Belum ada penjualan native pada rentang ini — data Recopos ada di kartu Riwayat impor.</p>}
              {overview.daily.map((row) => (
                <div key={row.day} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${row.day}: ${formatCents(row.salesCents)}`}>
                  <div className="w-full rounded-t bg-brand/80" style={{ height: `${Math.max(3, (row.salesCents / maxDaily) * 100)}%` }} />
                  <span className="truncate text-[8.5px] text-muted-foreground">{row.day.slice(5)}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-[11px] font-extrabold">Jam sibuk</p>
            <p className="text-[10px] text-muted-foreground">Puncak: {peakHour.totalCents > 0 ? `${String(peakHour.hour).padStart(2, "0")}:00` : "—"}</p>
            <div className="mt-3 flex h-36 items-end gap-[2px]">
              {hourly.map((row) => (
                <div key={row.hour} className="flex min-w-0 flex-1 flex-col items-center" title={`${String(row.hour).padStart(2, "0")}:00 · ${formatCents(row.totalCents)}`}>
                  <div className={`w-full rounded-t ${row.totalCents === maxHour && maxHour > 0 ? "bg-brand" : "bg-brand/40"}`} style={{ height: `${Math.max(2, (row.totalCents / maxHour) * 100)}%` }} />
                  {row.hour % 3 === 0 && <span className="text-[8px] text-muted-foreground">{String(row.hour).padStart(2, "0")}</span>}
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <section className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-[11px] font-extrabold">Metode pembayaran</p>
            <div className="mt-2 flex flex-col gap-2">
              {overview.paymentMix.length === 0 && <p className="text-[10.5px] text-muted-foreground">Belum ada transaksi native pada rentang ini.</p>}
              {overview.paymentMix.map((row) => (
                <div key={row.method} className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="font-semibold">{row.method}</span>
                    <span className="tabular-nums text-muted-foreground">{formatCents(row.totalCents)} · {pct(row.totalCents, overview.revenueCents)}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted">
                    <div className="h-1.5 rounded-full bg-brand" style={{ width: `${pct(row.totalCents, overview.revenueCents)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-[11px] font-extrabold">Top menu</p>
            <div className="mt-2 flex flex-col gap-1.5">
              {overview.topItems.length === 0 && <p className="text-[10.5px] text-muted-foreground">Belum ada penjualan.</p>}
              {overview.topItems.map((row, index) => (
                <div key={row.name} className="flex items-center gap-2 text-[10.5px]">
                  <span className="w-4 text-right font-bold text-brand">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{row.quantity}× · {formatCents(row.revenueCents)}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-[11px] font-extrabold">Kategori</p>
            <div className="mt-2 flex flex-col gap-2">
              {categoryRows.length === 0 && <p className="text-[10.5px] text-muted-foreground">Belum ada penjualan.</p>}
              {categoryRows.map((row) => (
                <div key={row.name} className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="min-w-0 truncate font-semibold">{row.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{formatCents(Number(row.totalCents))}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted">
                    <div className="h-1.5 rounded-full bg-foreground/60" style={{ width: `${Math.max(2, pct(Number(row.totalCents), maxCategory))}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.4fr_1fr]">
          <section className="rounded-xl border border-border bg-card p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-extrabold">Performa historis (Recopos)</p>
              <p className="text-[10px] text-muted-foreground">Data impor, bukan penjualan native</p>
            </div>
            <div className="mt-3 flex h-28 items-end gap-2">
              {importedMonthly.length === 0 && <p className="text-[10.5px] text-muted-foreground">Belum ada data impor.</p>}
              {importedMonthly.map((row) => (
                <div key={row.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${row.month}: ${formatCents(row.totalCents)} (${row.orderCount} transaksi)`}>
                  <div className="w-full rounded-t bg-brand/50" style={{ height: `${Math.max(4, (row.totalCents / maxImportedMonth) * 100)}%` }} />
                  <span className="truncate text-[8.5px] text-muted-foreground">{row.month.slice(2)}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-muted-foreground">
              Total {Number(importedRow?.count ?? 0).toLocaleString("id-ID")} transaksi · {formatCents(Number(importedRow?.totalCents ?? 0))}
              {importedRow?.lastDate ? ` · terakhir ${new Date(importedRow.lastDate).toLocaleDateString("id-ID")}` : ""}
            </p>
          </section>
          <section className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-[11px] font-extrabold">Menu terlaris historis</p>
            <div className="mt-2 flex flex-col gap-1.5">
              {importedTopRows.length === 0 && <p className="text-[10.5px] text-muted-foreground">Belum ada data impor.</p>}
              {importedTopRows.map((row, index) => (
                <div key={row.name} className="flex items-center gap-2 text-[10.5px]">
                  <span className="w-4 text-right font-bold text-brand">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{Number(row.quantity).toLocaleString("id-ID")}× · {formatCents(Number(row.revenueCents))}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <section className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-[11px] font-extrabold">Operasional</p>
            <div className="mt-2 flex flex-col gap-1.5 text-[10.5px] text-muted-foreground">
              <div className="flex justify-between"><span>Shift kasir</span><span className="font-semibold text-foreground">{shift ? `Terbuka · ${shift.openedByName}` : "Belum dibuka"}</span></div>
              <div className="flex justify-between"><span>Meja terbuka</span><span className="font-semibold text-foreground">{overview.openTabs.count} · {formatCents(overview.openTabs.totalCents)}</span></div>
              <div className="flex justify-between"><span>Tutup hari {todayStr}</span><span className="font-semibold text-foreground">{todayClose ? "Sudah ditutup" : "Belum"}</span></div>
              <div className="flex justify-between"><span>Total shift tercatat</span><span className="font-semibold text-foreground">{Number(shiftCount?.n ?? 0)}</span></div>
              <Link href={`/closing?outlet=${outlet.id}`} className="mt-1 font-semibold text-brand underline-offset-4 hover:underline">Buka tutup hari →</Link>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-[11px] font-extrabold">Stok</p>
            <div className="mt-2 flex flex-col gap-1.5 text-[10.5px] text-muted-foreground">
              <div className="flex justify-between"><span>Item aktif</span><span className="font-semibold text-foreground">{Number(stockRow?.items ?? 0)}</span></div>
              <div className="flex justify-between"><span>Total qty di outlet</span><span className="font-semibold text-foreground">{Number(stockRow?.qty ?? 0).toLocaleString("id-ID")}</span></div>
              <div className="flex justify-between"><span>Di bawah par level</span><span className={`font-semibold ${lowStockCount > 0 ? "text-amber-600 dark:text-amber-300" : "text-foreground"}`}>{lowStockCount} item</span></div>
              {overview.lowStock.slice(0, 4).map((item) => (
                <div key={item.id} className="flex justify-between"><span className="min-w-0 truncate">{item.name}</span><span className="shrink-0 tabular-nums text-amber-600 dark:text-amber-300">{item.quantityOnHand} / {item.parLevel}</span></div>
              ))}
              <Link href={`/inventory?outlet=${outlet.id}`} className="mt-1 font-semibold text-brand underline-offset-4 hover:underline">Buka stok →</Link>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-[11px] font-extrabold">Riwayat impor (Recopos)</p>
            <div className="mt-2 flex flex-col gap-1.5 text-[10.5px] text-muted-foreground">
              <div className="flex justify-between"><span>Transaksi historis</span><span className="font-semibold text-foreground">{Number(importedRow?.count ?? 0).toLocaleString("id-ID")}</span></div>
              <div className="flex justify-between"><span>Nilai histori</span><span className="font-semibold text-foreground">{formatCents(Number(importedRow?.totalCents ?? 0))}</span></div>
              <div className="flex justify-between"><span>Data terakhir</span><span className="font-semibold text-foreground">{importedRow?.lastDate ? new Date(importedRow.lastDate).toLocaleDateString("id-ID") : "—"}</span></div>
              <p className="mt-1 text-[9.5px]">Data impor tidak masuk omzet/HPP dasbor ini; dipakai untuk laporan historis saja.</p>
              <Link href={`/reports?outlet=${outlet.id}&days=90`} className="mt-1 font-semibold text-brand underline-offset-4 hover:underline">Lihat laporan historis →</Link>
            </div>
          </section>
        </div>
      </div>
    </PosChrome>
  );
}
