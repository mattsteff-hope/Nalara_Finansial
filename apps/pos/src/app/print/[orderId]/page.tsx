import { and, asc, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { companies, posOrderLines, posOrders, posTables, users, warehouses } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { formatCents } from "@nalara/accounting-core";
import { getPosSettings, taxLabel } from "@/lib/pos-settings";
import { AutoPrint } from "../auto-print";

export const dynamic = "force-dynamic";

function formatDateTime(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(value);
}

/**
 * Printable receipt / kitchen ticket (browser print). Works with any printer
 * installed on the POS device (thermal 58/80 mm or A4) via the OS driver, so it
 * needs no print agent or gateway. `?type=kitchen` switches to a freight-free
 * kitchen ticket for the KDS.
 */
export default async function PrintTicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  const companyId = session.user.companyId;
  const { orderId: orderIdRaw } = await params;
  const query = await searchParams;
  const orderId = Number(orderIdRaw);
  const type = query.type === "kitchen" ? "kitchen" : "receipt";
  const width = query.width === "58" ? "58mm" : "80mm";

  if (!companyId || !Number.isInteger(orderId)) {
    return <main className="p-6 text-sm">Order not found.</main>;
  }

  const [order] = await db
    .select({
      id: posOrders.id,
      orderNumber: posOrders.orderNumber,
      orderLabel: posOrders.orderLabel,
      status: posOrders.status,
      source: posOrders.source,
      subtotalCents: posOrders.subtotalCents,
      discountCents: posOrders.discountCents,
      ppnCents: posOrders.ppnCents,
      totalCents: posOrders.totalCents,
      paymentMethod: posOrders.paymentMethod,
      createdAt: posOrders.createdAt,
      closedAt: posOrders.closedAt,
      outletName: warehouses.name,
      outletAddress: warehouses.address,
      outletPhone: warehouses.phone,
      tableName: posTables.name,
      waiterName: users.name,
    })
    .from(posOrders)
    .leftJoin(warehouses, eq(posOrders.warehouseId, warehouses.id))
    .leftJoin(posTables, eq(posOrders.tableId, posTables.id))
    .leftJoin(users, eq(posOrders.createdByUserId, users.id))
    .where(and(eq(posOrders.id, orderId), eq(posOrders.companyId, companyId)))
    .limit(1);

  if (!order) return <main className="p-6 text-sm">Order not found.</main>;

  const [company] = await db.select({ name: companies.name }).from(companies).where(eq(companies.id, companyId)).limit(1);
  const lines = await db
    .select()
    .from(posOrderLines)
    .where(eq(posOrderLines.orderId, orderId))
    .orderBy(asc(posOrderLines.sortOrder), asc(posOrderLines.id));

  const [orderWarehouse] = await db.select({ warehouseId: posOrders.warehouseId }).from(posOrders).where(eq(posOrders.id, orderId)).limit(1);
  const settings = orderWarehouse ? await getPosSettings(companyId, orderWarehouse.warehouseId) : null;
  const isKitchen = type === "kitchen";
  const money = (cents: number) => formatCents(cents);

  if (isKitchen) {
    return (
      <main className="bg-white p-4 text-black">
        <style>{`@page { size: 80mm auto; margin: 4mm; } body { font-family: ui-monospace, "Courier New", monospace; }`}</style>
        <AutoPrint auto={query.noprint !== "1"} />
        <div className="border-b border-dashed border-black pb-2">
          <p className="text-center text-lg font-bold">KITCHEN</p>
          <p className="text-center text-2xl font-extrabold">{order.orderNumber}</p>
          <p className="text-center text-sm">
            {order.tableName ? `Meja ${order.tableName}` : order.orderLabel ?? order.source}
          </p>
          <p className="text-center text-xs">{formatDateTime(order.createdAt)}</p>
        </div>
        <div className="mt-2 flex flex-col gap-2">
          {lines.map((line) => (
            <div key={line.id} className="flex items-start gap-2 border-b border-dotted border-black/40 pb-1">
              <span className="text-2xl font-extrabold">{line.quantity}×</span>
              <div className="flex flex-col">
                <span className="text-base font-bold">{line.description}</span>
                <span className="text-xs uppercase">{line.course}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-center text-xs">Nalara POS · {order.outletName}</p>
      </main>
    );
  }

  return (
    <main className="bg-white p-4 text-black print:p-0">
      <style>{`@page { size: ${width} auto; margin: 3mm; } body { font-family: ui-monospace, "Courier New", monospace; }`}</style>
      <AutoPrint auto={query.noprint !== "1"} />
      <div style={{ width }} className="mx-auto text-[11px] leading-tight">
        <div className="border-b border-dashed border-black pb-2 text-center">
          <p className="text-sm font-bold uppercase">{settings?.receiptHeader || company?.name || "Nalara POS"}</p>
          <p>{order.outletName}</p>
          {order.outletAddress && <p>{order.outletAddress}</p>}
          {order.outletPhone && <p>{order.outletPhone}</p>}
        </div>
        <p className="mt-1 text-center font-bold">{order.status === "Open" ? "BILL" : "STRUK PEMBAYARAN"}</p>
        <div className="mt-1 flex justify-between">
          <span>No. {order.orderNumber}</span>
          <span>{formatDateTime(order.createdAt)}</span>
        </div>
        <div className="flex justify-between">
          <span>{order.tableName ? `Meja ${order.tableName}` : order.orderLabel ?? order.source}</span>
          <span>{order.waiterName ? `Kasir: ${order.waiterName}` : ""}</span>
        </div>
        <div className="mt-2 border-t border-dashed border-black pt-1">
          {lines.map((line) => (
            <div key={line.id} className="mb-1">
              <div className="flex justify-between gap-1">
                <span>
                  {line.quantity}× {line.description}
                </span>
                <span className="whitespace-nowrap">{money(line.amountCents)}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1 border-t border-dashed border-black pt-1">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{money(order.subtotalCents)}</span>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between">
              <span>Diskon</span>
              <span>-{money(order.discountCents)}</span>
            </div>
          )}
          {order.ppnCents > 0 && (
            <div className="flex justify-between">
              <span>{settings ? taxLabel(settings) : "PPN"}</span>
              <span>{money(order.ppnCents)}</span>
            </div>
          )}
          <div className="mt-1 flex justify-between border-t border-black pt-1 text-sm font-bold">
            <span>TOTAL</span>
            <span>{money(order.totalCents)}</span>
          </div>
          {order.paymentMethod && (
            <div className="flex justify-between">
              <span>{order.paymentMethod}</span>
              <span>{money(order.totalCents)}</span>
            </div>
          )}
        </div>
        <div className="mt-3 border-t border-dashed border-black pt-1 text-center">
          <p>{settings?.receiptFooter || "Terima kasih!"}</p>
          {settings?.receiptMapsUrl && <p className="text-[10px] break-all">{settings.receiptMapsUrl}</p>}
          <p className="text-[10px]">Powered by Nalara POS</p>
        </div>
      </div>
    </main>
  );
}
