"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { useLanguage } from "@nalara/i18n";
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
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="warehouseId" value={warehouseId} />
      <Button type="submit" size="sm" disabled={pending} className="transition-transform active:scale-[0.98]">
        {pending ? "…" : t("pos.floor.newTakeaway")}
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
export function FloorGrid({
  tables,
  warehouseId,
  canManage,
  layout,
}: {
  tables: PosTableRow[];
  warehouseId: number;
  canManage: boolean;
  layout: { imageData: string; imageWidth: number; imageHeight: number } | null;
}) {
  const { t } = useLanguage();
  const activeTables = tables.filter((tbl) => tbl.isActive);
  const bySection = new Map<string, PosTableRow[]>();
  for (const tbl of activeTables) {
    const key = tbl.section ?? t("pos.floor.noSection");
    const list = bySection.get(key) ?? [];
    list.push(tbl);
    bySection.set(key, list);
  }

  const placedTables = activeTables.filter((tbl) => tbl.floorX !== null && tbl.floorY !== null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TakeawayButton warehouseId={warehouseId} />
        {canManage && (
          <Link
            href={`/floor-layout?outlet=${warehouseId}`}
            className="text-sm text-brand underline-offset-4 hover:underline"
          >
            Edit floor plan
          </Link>
        )}
      </div>
      {layout && placedTables.length > 0 ? (
        <div className="flex flex-col gap-3">
          <div
            className="relative w-full overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
            style={{ aspectRatio: `${Math.max(layout.imageWidth, 1)} / ${Math.max(layout.imageHeight, 1)}` }}
          >
            <img
              src={layout.imageData}
              alt="Restaurant floor plan"
              className="absolute inset-0 h-full w-full object-contain"
            />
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
          <p className="text-xs text-muted-foreground">
            {placedTables.length} of {activeTables.length} table(s) placed on the floor plan.
          </p>
        </div>
      ) : activeTables.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {canManage ? t("pos.floor.noTablesManage") : t("pos.floor.noTables")}
        </p>
      ) : (
        [...bySection.entries()].map(([section, sectionTables]) => (
          <div key={section} className="flex flex-col gap-3 rounded-xl border border-dashed border-border/60 bg-muted/20 p-4">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{section}</h4>
            <div className="flex flex-wrap gap-4">
              {sectionTables.map((tbl) => (
                <TableTile key={tbl.id} table={tbl} warehouseId={warehouseId} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
