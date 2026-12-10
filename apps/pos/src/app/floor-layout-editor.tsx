"use client";

import { useActionState, useRef, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { clearFloorLayoutAction, saveFloorLayoutAction, type FloorLayoutState } from "./floor-actions";

export type FloorEditorTable = {
  id: number;
  name: string;
  seats: number | null;
  shape: string;
  floorX: number | null;
  floorY: number | null;
  rotation: number;
};

const MAX_DIMENSION = 1600;
const MAX_FALLBACK_DIMENSION = 1200;

function clampPercent(value: number) {
  return Math.min(98, Math.max(2, value));
}

async function compressImage(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const attempt = (maxDimension: number, quality: number) => {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't process that image.");
    ctx.drawImage(bitmap, 0, 0, width, height);
    return { dataUrl: canvas.toDataURL("image/jpeg", quality), width, height };
  };

  // Supabase's pooler drops statements whose bound text parameter is above
  // roughly 32 KB, so the stored data URL must stay comfortably below that.
  // Step the resolution/quality down until it fits (~28 KB of base64).
  const TARGET_CHARS = 28_000;
  let dimension = MAX_DIMENSION;
  let quality = 0.82;
  let result = attempt(dimension, quality);
  for (let step = 0; step < 10 && result.dataUrl.length > TARGET_CHARS && dimension > 520; step += 1) {
    dimension = Math.round(dimension * 0.85);
    quality = Math.max(0.4, quality - 0.06);
    result = attempt(dimension, quality);
  }
  if (result.dataUrl.length > TARGET_CHARS) {
    dimension = Math.min(dimension, MAX_FALLBACK_DIMENSION);
    result = attempt(dimension, 0.4);
  }
  return result;
}

export function FloorLayoutEditor({
  warehouseId,
  outletName,
  tables,
  initialLayout,
}: {
  warehouseId: number;
  outletName: string;
  tables: FloorEditorTable[];
  initialLayout: { dataUrl: string; width: number; height: number } | null;
}) {
  const [layout, setLayout] = useState(initialLayout);
  const [positions, setPositions] = useState<Record<number, { x: number; y: number; rotation: number }>>(() => {
    const next: Record<number, { x: number; y: number; rotation: number }> = {};
    tables.forEach((table, index) => {
      next[table.id] =
        table.floorX !== null && table.floorY !== null
          ? { x: table.floorX, y: table.floorY, rotation: table.rotation }
          : { x: clampPercent(12 + (index % 5) * 18), y: clampPercent(16 + Math.floor(index / 5) * 22), rotation: 0 };
    });
    return next;
  });
  const [dragId, setDragId] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [saveState, saveAction, savePending] = useActionState<FloorLayoutState, FormData>(saveFloorLayoutAction, undefined);
  const [clearState, clearAction, clearPending] = useActionState<FloorLayoutState, FormData>(clearFloorLayoutAction, undefined);

  async function handlePhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPhotoError("Choose an image file (JPG/PNG).");
      return;
    }
    setPhotoError(null);
    setUploading(true);
    try {
      const compressed = await compressImage(file);
      setLayout(compressed);
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "Couldn't read that image.");
    } finally {
      setUploading(false);
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>, tableId: number) {
    if (dragId !== tableId) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = clampPercent(((event.clientX - rect.left) / rect.width) * 100);
    const y = clampPercent(((event.clientY - rect.top) / rect.height) * 100);
    setPositions((current) => ({ ...current, [tableId]: { ...current[tableId], x, y } }));
  }

  const positionPayload = JSON.stringify(
    tables.map((table) => ({
      id: table.id,
      x: positions[table.id]?.x ?? 50,
      y: positions[table.id]?.y ?? 50,
      rotation: positions[table.id]?.rotation ?? 0,
    })),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold">Floor plan · {outletName}</h1>
          <p className="text-sm text-muted-foreground">
            Upload a photo or sketch of the restaurant floor, then drag each table to where it really stands.
            Table names, seats and shapes are edited on the Menu tab.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-muted/40">
          {uploading ? "Reading photo…" : layout ? "Replace photo" : "Upload floor photo"}
          <input type="file" accept="image/*" className="hidden" onChange={handlePhoto} disabled={uploading} />
        </label>
      </div>

      {photoError && <p className="text-sm text-destructive">{photoError}</p>}

      {layout ? (
        <div
          ref={containerRef}
          className="relative w-full touch-none overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
          style={{ aspectRatio: `${Math.max(layout.width, 1)} / ${Math.max(layout.height, 1)}` }}
        >
          <img src={layout.dataUrl} alt="Floor plan" className="absolute inset-0 h-full w-full select-none object-contain" draggable={false} />
          {tables.map((table) => {
            const position = positions[table.id] ?? { x: 50, y: 50, rotation: 0 };
            return (
              <div
                key={table.id}
                className="absolute z-10 cursor-grab touch-none rounded-xl border-2 border-brand/50 bg-white/90 px-3 py-2 text-center text-xs font-semibold text-ink shadow-sm active:cursor-grabbing"
                style={{
                  left: `${position.x}%`,
                  top: `${position.y}%`,
                  transform: `translate(-50%, -50%) rotate(${position.rotation}deg)`,
                }}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDragId(table.id);
                }}
                onPointerMove={(event) => handlePointerMove(event, table.id)}
                onPointerUp={() => setDragId(null)}
                onPointerCancel={() => setDragId(null)}
              >
                <span className="block">{table.name}</span>
                <span className="block text-[10px] font-normal text-muted-foreground">
                  {table.seats ? `${table.seats} seats` : "—"} · {table.shape}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-muted/20 p-10 text-center">
          <p className="text-sm font-medium">No floor photo yet</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Take a photo of the floor plan, a sketch on paper, or a screenshot of the layout drawing — then place the
            tables on it. Phone photos are fine; they are compressed in the browser before saving.
          </p>
        </div>
      )}

      {tables.length === 0 && (
        <p className="text-sm text-muted-foreground">Create tables first (Menu tab → tables), then place them here.</p>
      )}

      <form action={saveAction} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="warehouseId" value={warehouseId} />
        <input type="hidden" name="imageData" value={layout?.dataUrl ?? ""} />
        <input type="hidden" name="imageWidth" value={layout?.width ?? 0} />
        <input type="hidden" name="imageHeight" value={layout?.height ?? 0} />
        <input type="hidden" name="positions" value={positionPayload} />
        <Button type="submit" disabled={!layout || savePending}>
          {savePending ? "Saving…" : "Save floor plan"}
        </Button>
        {saveState?.error && <p className="text-sm text-destructive">{saveState.error}</p>}
        {saveState?.success && <p className="text-sm text-emerald-600">{saveState.success}</p>}
      </form>

      {layout && (
        <form action={clearAction}>
          <input type="hidden" name="warehouseId" value={warehouseId} />
          <Button type="submit" variant="outline" size="sm" disabled={clearPending}>
            {clearPending ? "…" : "Remove floor photo"}
          </Button>
          {clearState?.error && <span className="ml-3 text-sm text-destructive">{clearState.error}</span>}
          {clearState?.success && <span className="ml-3 text-sm text-emerald-600">{clearState.success}</span>}
        </form>
      )}
    </div>
  );
}
