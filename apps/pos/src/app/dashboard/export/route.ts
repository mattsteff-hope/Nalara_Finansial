import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@nalara/db";
import { warehouses } from "@nalara/db/schema";
import { requireSession, canManagePosSetup } from "@nalara/auth";
import { getDashboardData, type DashboardSource } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

/** CSV export of the owner dashboard's daily numbers (range + outlet + source). */
export async function GET(request: Request) {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId || !canManagePosSetup(session.user.role)) {
    return new NextResponse("forbidden", { status: 403 });
  }
  const url = new URL(request.url);
  const outletId = Number(url.searchParams.get("outlet"));
  const days = Number(url.searchParams.get("days"));
  const range = days === 1 || days === 7 || days === 30 ? days : 7;
  const requestedSource = url.searchParams.get("src");
  const source: DashboardSource = requestedSource === "native" || requestedSource === "imported" ? requestedSource : "all";

  const [outlet] = await db
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .where(and(eq(warehouses.id, outletId), eq(warehouses.companyId, companyId)))
    .limit(1);
  if (!outlet) return new NextResponse("outlet not found", { status: 404 });

  const data = await getDashboardData(companyId, outlet.id, range, source);
  const { overview } = data;
  const lines = [
    `Nalara POS - Dasbor pemilik - ${outlet.name} - ${range} hari - sumber: ${data.sourceLabel}`,
    "",
    "Tanggal,Omzet (Rp),Transaksi,HPP (Rp),Laba kotor (Rp)",
    ...overview.daily.map((row) => {
      const gross = row.salesCents - row.cogsCents;
      return `${row.day},${row.salesCents / 100},${row.orderCount},${row.cogsCents / 100},${gross / 100}`;
    }),
    "",
    "Ringkasan",
    `Sumber,${data.sourceLabel}`,
    `Omzet,${overview.revenueCents / 100}`,
    `Transaksi,${overview.orderCount}`,
    `Rata-rata per transaksi,${overview.avgTicketCents / 100}`,
    `Tamu (pax),${overview.covers}`,
    `HPP,${data.financialsAvailable ? overview.cogsCents / 100 : ""}`,
    `Laba kotor,${data.financialsAvailable ? overview.grossProfitCents / 100 : ""}`,
    `PPN/PB1,${source === "native" || data.financialsAvailable ? overview.ppnCents / 100 : ""}`,
    `Diskon,${source === "native" || data.financialsAvailable ? overview.discountCents / 100 : ""}`,
    "",
    "Metode pembayaran,Total (Rp),Transaksi",
    ...overview.paymentMix.map((row) => `${row.method},${row.totalCents / 100},${row.orderCount}`),
  ];
  const filename = `nalara-dasbor-${outlet.id}-${range}h-${source}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
