"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { posFloorLayouts, posTables, warehouses } from "@nalara/db/schema";
import { requireSession, canManagePosSetup } from "@nalara/auth";

export type FloorLayoutState = { error?: string; success?: string } | undefined;

type Position = { id: number; x: number; y: number; rotation: number };

const MAX_IMAGE_CHARS = 3_000_000;

async function resolveSession() {
  const session = await requireSession();
  if (!canManagePosSetup(session.user.role)) return { error: "Only an owner or manager can edit the floor plan." as const, session: null };
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." as const, session: null };
  return { session, companyId };
}

export async function saveFloorLayoutAction(_prevState: FloorLayoutState, formData: FormData): Promise<FloorLayoutState> {
  const resolved = await resolveSession();
  if (!resolved.session) return { error: resolved.error };

  const warehouseId = Number(formData.get("warehouseId"));
  const imageData = String(formData.get("imageData") ?? "");
  const imageWidth = Number(formData.get("imageWidth"));
  const imageHeight = Number(formData.get("imageHeight"));
  const positionsRaw = String(formData.get("positions") ?? "[]");

  if (!Number.isInteger(warehouseId)) return { error: "Invalid outlet." };
  if (!imageData.startsWith("data:image/")) return { error: "Upload a floor photo first." };
  if (imageData.length > MAX_IMAGE_CHARS) return { error: "That image is too large — try a smaller photo." };
  if (!Number.isFinite(imageWidth) || !Number.isFinite(imageHeight) || imageWidth <= 0 || imageHeight <= 0) {
    return { error: "That image couldn't be read." };
  }

  let positions: Position[] = [];
  try {
    const parsed = JSON.parse(positionsRaw) as unknown;
    if (Array.isArray(parsed)) {
      positions = parsed
        .map((row) => row as Partial<Position>)
        .filter((row) => Number.isInteger(row.id) && Number.isFinite(row.x) && Number.isFinite(row.y))
        .map((row) => ({
          id: row.id as number,
          x: Math.min(100, Math.max(0, Number(row.x))),
          y: Math.min(100, Math.max(0, Number(row.y))),
          rotation: Number.isFinite(row.rotation) ? Number(row.rotation) : 0,
        }));
    }
  } catch {
    return { error: "Couldn't read the table positions." };
  }

  const [outlet] = await db
    .select({ id: warehouses.id })
    .from(warehouses)
    .where(and(eq(warehouses.id, warehouseId), eq(warehouses.companyId, resolved.companyId)))
    .limit(1);
  if (!outlet) return { error: "Outlet not found." };

  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(posFloorLayouts)
        .values({ companyId: resolved.companyId, warehouseId, imageData, imageWidth, imageHeight })
        .onConflictDoUpdate({
          target: posFloorLayouts.warehouseId,
          set: { imageData, imageWidth, imageHeight, updatedAt: new Date() },
        });

      for (const position of positions) {
        await tx
          .update(posTables)
          .set({ floorX: position.x, floorY: position.y, rotation: position.rotation })
          .where(and(eq(posTables.id, position.id), eq(posTables.companyId, resolved.companyId), eq(posTables.warehouseId, warehouseId)));
      }
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save the floor plan." };
  }

  revalidatePath("/");
  revalidatePath("/floor-layout");
  return { success: "Floor plan saved." };
}

export async function clearFloorLayoutAction(_prevState: FloorLayoutState, formData: FormData): Promise<FloorLayoutState> {
  const resolved = await resolveSession();
  if (!resolved.session) return { error: resolved.error };

  const warehouseId = Number(formData.get("warehouseId"));
  if (!Number.isInteger(warehouseId)) return { error: "Invalid outlet." };

  try {
    await db.transaction(async (tx) => {
      await tx
        .delete(posFloorLayouts)
        .where(and(eq(posFloorLayouts.warehouseId, warehouseId), eq(posFloorLayouts.companyId, resolved.companyId)));
      await tx
        .update(posTables)
        .set({ floorX: null, floorY: null, rotation: 0 })
        .where(and(eq(posTables.companyId, resolved.companyId), eq(posTables.warehouseId, warehouseId)));
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not remove the floor plan." };
  }

  revalidatePath("/");
  revalidatePath("/floor-layout");
  return { success: "Floor plan removed." };
}
