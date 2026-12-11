"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { pushOfflineOp } from "@/lib/offline-outbox";
import { openPosOrderAction, type PosFormState } from "./pos-actions";

export type TableShape = "square" | "round" | "rectangle";

export type PosTableRow = {
  id: number;
  name: string;
  section: string | null;
  seats: number | null;
  shape: TableShape;
  floorX: number | null;
  floorY: number | null;
  rotation: number;
  openOrderTotalCents: number | null;
  openOrderCovers: number | null;
  openOrderOpenedAt: string | null;
  openOrderItemCount: number | null;
  openOrderReadyCount: number | null;
  status: "Available" | "Occupied" | "NeedsBill" | "Reserved";
  isActive: boolean;
  openOrderId: number | null;
};

const STATUS_SHAPE_STYLE: Record<string, string> = {
  Available: "border-border bg-card",
  Occupied: "border-amber-300 bg-amber-50",
  NeedsBill: "border-destructive/40 bg-destructive/5",
  Reserved: "border-sky-300 bg-sky-50",
};

const BADGE_STYLE: Record<string, string> = {
  Available: "bg-emerald-100 text-emerald-800",
  Occupied: "bg-amber-200 text-amber-900",
  NeedsBill: "bg-destructive/10 text-destructive",
  Reserved: "bg-sky-100 text-sky-800",
};

const CHAIR_DOT_STYLE: Record<string, string> = {
  Available: "bg-border",
  Occupied: "bg-amber-300",
  NeedsBill: "bg-destructive/40",
  Reserved: "bg-sky-300",
};

// Fixed-size tiles per shape (still no free-form x/y canvas, see the
// schema header comment on pos_tables.section) — round/square are
// compact, a long table is wider to visually read as seating more
// people, so a flex-wrap floor (see FloorGrid below) reads like an
// actual room instead of a uniform button grid.
const SHAPE_CONTAINER: Record<TableShape, string> = {
  round: "h-28 w-28",
  square: "h-28 w-28",
  rectangle: "h-24 w-44",
};
const SHAPE_CORE: Record<TableShape, string> = {
  round: "h-16 w-16 rounded-full",
  square: "h-16 w-16 rounded-xl",
  rectangle: "h-12 w-36 rounded-xl",
};
const MAX_CHAIRS_SHOWN = 10;

/** Chair-dot positions (percent of the tile), purely decorative — round/square get an even ring, a long table gets two facing rows, matching how each shape reads as a real table. */
function chairPositions(shape: TableShape, seats: number): { top: string; left: string }[] {
  const count = Math.min(seats, MAX_CHAIRS_SHOWN);
  if (count <= 0) return [];

  if (shape === "rectangle") {
    const topCount = Math.ceil(count / 2);
    const bottomCount = count - topCount;
    const row = (n: number, top: string) =>
      Array.from({ length: n }, (_, i) => ({ top, left: `${n === 1 ? 50 : (100 * (i + 0.5)) / n}%` }));
    return [...row(topCount, "2%"), ...row(bottomCount, "98%")];
  }

  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count - Math.PI / 2;
    return { top: `${50 + 44 * Math.sin(angle)}%`, left: `${50 + 44 * Math.cos(angle)}%` };
  });
}

function TableShapeVisual({ table, pending }: { table: PosTableRow; pending: boolean }) {
  const chairs = table.seats ? chairPositions(table.shape, table.seats) : [];
  const chairStyle = CHAIR_DOT_STYLE[table.status] ?? CHAIR_DOT_STYLE.Available;
  const coreStyle = STATUS_SHAPE_STYLE[table.status] ?? STATUS_SHAPE_STYLE.Available;

  return (
    <div className={`relative flex shrink-0 items-center justify-center ${SHAPE_CONTAINER[table.shape]}`}>
      {chairs.map((pos, i) => (
        <span
          key={i}
          className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${chairStyle}`}
          style={{ top: pos.top, left: pos.left }}
        />
      ))}
      <div
        className={`flex items-center justify-center border-2 px-2 text-center text-sm font-semibold transition-colors ${SHAPE_CORE[table.shape]} ${coreStyle} ${
          pending ? "opacity-60" : ""
        }`}
      >
        {table.name}
      </div>
    </div>
  );
}

function TableFooter({ table, pending }: { table: PosTableRow; pending: boolean }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center gap-1">
      <Badge className={BADGE_STYLE[table.status] ?? BADGE_STYLE.Available}>{pending ? "…" : t(`pos.floor.status.${table.status}`)}</Badge>
      {table.seats !== null && <span className="text-xs text-muted-foreground">{t("pos.floor.seats", { count: table.seats })}</span>}
    </div>
  );
}

function TableTile({ table, warehouseId }: { table: PosTableRow; warehouseId: number }) {
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(openPosOrderAction, undefined);

  if (table.status === "Occupied" && table.openOrderId !== null) {
    return (
      <Link href={`/floor/${table.openOrderId}`} className="flex flex-col items-center gap-2 transition-transform duration-150 hover:scale-[1.04]">
        <TableShapeVisual table={table} pending={false} />
        <TableFooter table={table} pending={false} />
      </Link>
    );
  }

  if (table.status !== "Available") {
    // NeedsBill/Reserved are valid pos_tables.status values (see the
    // schema header comment) but nothing sets them in this pass, so
    // they're display-only for now, not wired to an action.
    return (
      <div className="flex flex-col items-center gap-2">
        <TableShapeVisual table={table} pending={false} />
        <TableFooter table={table} pending={false} />
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col items-center gap-2">
      <input type="hidden" name="warehouseId" value={warehouseId} />
      <input type="hidden" name="tableId" value={table.id} />
      <button
        type="submit"
        disabled={pending}
        className="flex flex-col items-center gap-2 transition-transform duration-150 active:scale-[0.97] disabled:cursor-wait"
      >
        <TableShapeVisual table={table} pending={pending} />
      </button>
      <TableFooter table={table} pending={pending} />
      {state?.error && <span className="max-w-28 text-center text-xs text-destructive">{state.error}</span>}
    </form>
  );
}

function TakeawayButton({ warehouseId }: { warehouseId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(openPosOrderAction, undefined);
  const [offlineQueued, setOfflineQueued] = useState(false);
  return (
    <form
      action={formAction}
      className="flex items-center gap-2"
      onSubmit={(event) => {
        if (navigator.onLine) return;
        event.preventDefault();
        pushOfflineOp({ type: "openOrder", warehouseId, tableId: null });
        setOfflineQueued(true);
      }}
    >
      <input type="hidden" name="warehouseId" value={warehouseId} />
      <Button type="submit" size="sm" disabled={pending} className="transition-transform active:scale-[0.98]">
        {pending ? "…" : offlineQueued ? "✓ Tersimpan offline" : t("pos.floor.newTakeaway")}
      </Button>
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}

/**
 * The table grid a Waiter (or manager) works from (Phase 26, restyled
 * Phase 30 to look like an actual restaurant floor rather than plain
 * buttons — round/square/long-table shapes with chair dots sized by
 * seat count, colored by status). Tap an Available tile to open a tab
 * there, tap an Occupied tile to jump straight to its ticket (see
 * openPosOrderAction/settlePosOrderAction in pos-actions.ts). A
 * takeaway tab has no table at all, the button above the floor opens
 * one directly. Tables (including shape) are managed on the Menu tab
 * (createPosTableAction), this component is purely operational — still
 * no free-form x/y positioning, see the schema header comment on
 * pos_tables.section.
 */
export type FloorTakeawayTicket = {
  id: number;
  orderNumber: string;
  orderLabel: string | null;
  totalCents: number;
  covers: number | null;
  openedAt: string;
  itemCount: number;
  readyCount: number;
};

const CARD_STATUS: Record<string, string> = {
  Available: "border-black/10 bg-[#FFFDF8] hover:border-black/20 dark:border-white/10 dark:bg-[#241F1A] dark:hover:border-white/20",
  Occupied:
    "border-[#B24A2F]/35 bg-[linear-gradient(155deg,rgba(178,74,47,0.10),transparent_68%),#FFFDF8] hover:border-[#B24A2F]/55 dark:border-[#C25A3C]/40 dark:bg-[linear-gradient(155deg,rgba(194,90,60,0.16),transparent_68%),#241F1A]",
  NeedsBill:
    "border-[#A32A2A]/35 bg-[linear-gradient(155deg,rgba(163,42,42,0.10),transparent_68%),#FFFDF8] dark:border-[#E07A6A]/40 dark:bg-[#2A241D]",
  Reserved: "border-[#2F6B8F]/30 bg-[#F2F8FB] dark:border-[#9BA8B5]/30 dark:bg-[#242F36]",
};

const DOT_STATUS: Record<string, string> = {
  Available: "bg-[#2E5B4E]",
  Occupied: "bg-[#B24A2F]",
  NeedsBill: "bg-[#A32A2A]",
  Reserved: "bg-[#2F6B8F]",
};

function elapsedLabel(openedAt: string | null, now: number | null) {
  if (!openedAt || now === null) return null;
  const minutes = Math.max(0, Math.round((now - new Date(openedAt).getTime()) / 60000));
  if (minutes < 60) return `${minutes} mnt`;
  return `${Math.floor(minutes / 60)} j ${minutes % 60} mnt`;
}

const chipClass = "rounded-full bg-black/[0.06] px-2 py-0.5 text-[9.5px] font-semibold text-[#5F5951] dark:bg-white/10 dark:text-[#C9BDAC]";
const readyChipClass = "rounded-full bg-[#2E5B4E]/12 px-2 py-0.5 text-[9.5px] font-semibold text-[#2E5B4E] dark:bg-[#6FA392]/20 dark:text-[#9BC8B7]";

function TableCard({ table, warehouseId, now }: { table: PosTableRow; warehouseId: number; now: number | null }) {
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(openPosOrderAction, undefined);
  const [offlineOpen, setOfflineOpen] = useState(false);
  const isOpen = table.status === "Occupied" && table.openOrderId !== null;
  const elapsed = elapsedLabel(table.openOrderOpenedAt, now);

  const body = (
    <div className={`flex min-h-[118px] w-full flex-col gap-1 rounded-xl border p-3 text-left transition-all duration-150 ${CARD_STATUS[table.status] ?? CARD_STATUS.Available} ${pending ? "opacity-60" : "active:scale-[0.985]"}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[17px] font-extrabold leading-none tracking-tight">{table.name}</span>
        <span className="rounded-full border border-black/10 px-1.5 py-0.5 text-[9px] font-semibold text-[#8B8272] dark:border-white/15 dark:text-[#C9BDAC]">⌘ {table.seats ?? "—"}</span>
      </div>
      {isOpen ? (
        <>
          <p className="mt-0.5 text-[15px] font-extrabold leading-tight">{formatCents(table.openOrderTotalCents ?? 0)}</p>
          <p className="flex items-center gap-1 text-[10.5px] text-[#5F5951] dark:text-[#C9BDAC]">
            <span className={`inline-block size-1.5 rounded-full ${DOT_STATUS.Occupied}`} />
            {table.openOrderCovers ?? "—"} tamu{elapsed ? ` · ${elapsed}` : ""}
          </p>
          <div className="mt-auto flex flex-wrap gap-1 pt-1">
            <span className={chipClass}>{table.openOrderItemCount ?? 0} item</span>
            {(table.openOrderReadyCount ?? 0) > 0 && <span className={readyChipClass}>{table.openOrderReadyCount} siap</span>}
          </div>
        </>
      ) : table.status === "Available" ? (
        <>
          <p className="flex items-center gap-1 text-[11px] text-[#5F5951] dark:text-[#C9BDAC]">
            <span className={`inline-block size-1.5 rounded-full ${DOT_STATUS.Available}`} /> Kosong
          </p>
          <p className="text-[10.5px] text-[#8B8272] dark:text-[#8E8477]">{table.section ?? "—"}</p>
          <span className={`${chipClass} mt-auto w-fit`}>{offlineOpen ? "✓ Dibuka offline — sinkron dulu" : "Ketik untuk buka"}</span>
        </>
      ) : (
        <>
          <p className="text-[10.5px] text-[#8B8272] dark:text-[#8E8477]">{table.section ?? "—"}</p>
          <span className={`${chipClass} mt-auto w-fit`}>{table.status === "NeedsBill" ? "Minta bill" : "Reserved"}</span>
        </>
      )}
    </div>
  );

  if (isOpen) {
    return (
      <Link href={`/floor/${table.openOrderId}`} className="block">
        {body}
      </Link>
    );
  }
  if (table.status === "Available") {
    return (
      <form
        action={formAction}
        onSubmit={(event) => {
          if (navigator.onLine) return;
          event.preventDefault();
          pushOfflineOp({ type: "openOrder", warehouseId, tableId: table.id });
          setOfflineOpen(true);
        }}
      >
        <input type="hidden" name="warehouseId" value={warehouseId} />
        <input type="hidden" name="tableId" value={table.id} />
        <button type="submit" disabled={pending} className="w-full disabled:cursor-wait">
          {body}
        </button>
        {state?.error && <span className="mt-1 block text-center text-[10px] text-destructive">{state.error}</span>}
      </form>
    );
  }
  return body;
}

export function FloorGrid({
  tables,
  takeawayTickets,
  warehouseId,
  canManage,
  layout,
}: {
  tables: PosTableRow[];
  takeawayTickets: FloorTakeawayTicket[];
  warehouseId: number;
  canManage: boolean;
  layout: { imageData: string; imageWidth: number; imageHeight: number } | null;
}) {
  const { t } = useLanguage();
  const [now, setNow] = useState<number | null>(null);
  const [activeSection, setActiveSection] = useState<string>("all");
  const [view, setView] = useState<"cards" | "photo">("cards");

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeTables = tables.filter((tbl) => tbl.isActive);
  const sections = [...new Set(activeTables.map((tbl) => tbl.section).filter((section): section is string => Boolean(section)))];
  const visibleTables = activeSection === "all" ? activeTables : activeTables.filter((tbl) => tbl.section === activeSection);
  const placedTables = activeTables.filter((tbl) => tbl.floorX !== null && tbl.floorY !== null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSection("all")}
            className={`rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
              activeSection === "all"
                ? "border-[#B24A2F] bg-[#B24A2F]/8 text-[#B24A2F] dark:border-[#C25A3C] dark:bg-[#C25A3C]/15 dark:text-[#E8A28E]"
                : "border-black/10 bg-[#FFFDF8] text-[#5F5951] hover:bg-[#F7F1E7] dark:border-white/10 dark:bg-[#241F1A] dark:text-[#C9BDAC]"
            }`}
          >
            {"Semua zona"}
          </button>
          {sections.map((section) => (
            <button
              key={section}
              type="button"
              onClick={() => setActiveSection(section)}
              className={`rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                activeSection === section
                  ? "border-[#B24A2F] bg-[#B24A2F]/8 text-[#B24A2F] dark:border-[#C25A3C] dark:bg-[#C25A3C]/15 dark:text-[#E8A28E]"
                  : "border-black/10 bg-[#FFFDF8] text-[#5F5951] hover:bg-[#F7F1E7] dark:border-white/10 dark:bg-[#241F1A] dark:text-[#C9BDAC]"
              }`}
            >
              {section}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {layout && placedTables.length > 0 && (
            <div className="flex overflow-hidden rounded-lg border border-black/10 text-[11.5px] font-semibold dark:border-white/10">
              <button type="button" onClick={() => setView("cards")} className={`px-3 py-1.5 ${view === "cards" ? "bg-[#1C1915] text-white dark:bg-[#F5EEE3] dark:text-[#1C1915]" : "bg-[#FFFDF8] text-[#5F5951] dark:bg-[#241F1A] dark:text-[#C9BDAC]"}`}>
                Kartu meja
              </button>
              <button type="button" onClick={() => setView("photo")} className={`px-3 py-1.5 ${view === "photo" ? "bg-[#1C1915] text-white dark:bg-[#F5EEE3] dark:text-[#1C1915]" : "bg-[#FFFDF8] text-[#5F5951] dark:bg-[#241F1A] dark:text-[#C9BDAC]"}`}>
                Denah foto
              </button>
            </div>
          )}
          <TakeawayButton warehouseId={warehouseId} />
          {canManage && (
            <Link href={`/floor-layout?outlet=${warehouseId}`} className="text-[11.5px] font-semibold text-brand underline-offset-4 hover:underline">
              Edit denah
            </Link>
          )}
        </div>
      </div>

      {activeTables.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {canManage ? t("pos.floor.noTablesManage") : t("pos.floor.noTables")}
        </p>
      ) : view === "photo" && layout && placedTables.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div
            className="relative w-full overflow-hidden rounded-2xl border border-border bg-card shadow-sm dark:bg-[#241F1A]"
            style={{ aspectRatio: `${Math.max(layout.imageWidth, 1)} / ${Math.max(layout.imageHeight, 1)}` }}
          >
            <img src={layout.imageData} alt="Restaurant floor plan" className="absolute inset-0 h-full w-full object-contain" />
            {placedTables.map((tbl) => (
              <div
                key={tbl.id}
                className="absolute z-10"
                style={{ left: `${tbl.floorX}%`, top: `${tbl.floorY}%`, transform: `translate(-50%, -50%) rotate(${tbl.rotation ?? 0}deg)` }}
              >
                <TableTile table={tbl} warehouseId={warehouseId} />
              </div>
            ))}
          </div>
          <p className="text-[10.5px] text-muted-foreground">
            {placedTables.length} dari {activeTables.length} meja ditempatkan pada denah foto.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {visibleTables.map((tbl) => (
            <TableCard key={tbl.id} table={tbl} warehouseId={warehouseId} now={now} />
          ))}
        </div>
      )}

      {takeawayTickets.length > 0 && (
        <div className="mt-1 flex flex-col gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8B8272] dark:text-[#8E8477]">Tiket terbuka (bawa pulang)</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {takeawayTickets.map((ticket) => (
              <Link
                key={ticket.id}
                href={`/floor/${ticket.id}`}
                className="flex flex-col gap-1 rounded-xl border border-black/10 bg-[#FFFDF8] p-3 transition-colors hover:border-black/20 dark:border-white/10 dark:bg-[#241F1A] dark:hover:border-white/20"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold">{ticket.orderNumber}</span>
                  <span className={chipClass}>Bawa pulang</span>
                </div>
                <p className="text-[10.5px] text-[#5F5951] dark:text-[#C9BDAC]">
                  {ticket.covers ?? "—"} tamu{ticket.itemCount > 0 ? ` · ${ticket.itemCount} item` : ""}
                </p>
                <p className="text-[14px] font-extrabold">{formatCents(ticket.totalCents)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
