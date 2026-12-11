"use server";

import { and, eq, gte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { posOrders, posShifts } from "@nalara/db/schema";
import { requirePosOperate, assertOutletAccess } from "@nalara/auth";

export type ShiftState = { error?: string; success?: string } | undefined;

function parseRupiahToCents(raw: unknown) {
  const text = String(raw ?? "")
    .replace(/[^\d.,]/g, "")
    .replaceAll(".", "")
    .replace(",", ".");
  const value = Number(text);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

/** Any member can open a shift with the cash-drawer float. */
export async function openShiftAction(_prevState: ShiftState, formData: FormData): Promise<ShiftState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const warehouseId = Number(formData.get("warehouseId"));
  const openingFloatCents = parseRupiahToCents(formData.get("openingFloat"));
  if (!Number.isInteger(warehouseId)) return { error: "Choose an outlet." };
  if (openingFloatCents === null || openingFloatCents < 0) return { error: "Enter a valid opening float." };
  try {
    assertOutletAccess(session, warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const [existing] = await db
    .select({ id: posShifts.id })
    .from(posShifts)
    .where(and(eq(posShifts.companyId, companyId), eq(posShifts.warehouseId, warehouseId), eq(posShifts.status, "Open")))
    .limit(1);
  if (existing) return { error: "This outlet already has an open shift." };

  await db.insert(posShifts).values({
    companyId,
    warehouseId,
    status: "Open",
    openedByUserId: session.user.id,
    openedByName: session.user.name ?? session.user.email ?? "Staff",
    openingFloatCents,
  });
  revalidatePath("/shift");
  return { success: "Shift opened." };
}

/** Any member can close the open shift with a counted-cash figure. */
export async function closeShiftAction(_prevState: ShiftState, formData: FormData): Promise<ShiftState> {
  let session;
  try {
    session = await requirePosOperate();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const shiftId = Number(formData.get("shiftId"));
  const countedCashCents = parseRupiahToCents(formData.get("countedCash"));
  const notes = String(formData.get("notes") ?? "").trim() || null;
  if (!Number.isInteger(shiftId)) return { error: "Invalid shift." };
  if (countedCashCents === null || countedCashCents < 0) return { error: "Enter the counted cash amount." };

  const [shift] = await db
    .select()
    .from(posShifts)
    .where(and(eq(posShifts.id, shiftId), eq(posShifts.companyId, companyId)))
    .limit(1);
  if (!shift) return { error: "Shift not found." };
  if (shift.status !== "Open") return { error: "This shift is already closed." };
  try {
    assertOutletAccess(session, shift.warehouseId);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized for this outlet." };
  }

  const cashSales = await db
    .select({ totalCents: posOrders.totalCents })
    .from(posOrders)
    .where(
      and(
        eq(posOrders.companyId, companyId),
        eq(posOrders.warehouseId, shift.warehouseId),
        eq(posOrders.status, "Completed"),
        eq(posOrders.paymentMethod, "Cash"),
        gte(posOrders.closedAt, shift.openedAt),
      ),
    );
  const expectedCashCents = shift.openingFloatCents + cashSales.reduce((sum, row) => sum + row.totalCents, 0);
  const varianceCents = countedCashCents - expectedCashCents;

  await db
    .update(posShifts)
    .set({
      status: "Closed",
      closedByUserId: session.user.id,
      closedByName: session.user.name ?? session.user.email ?? "Staff",
      closedAt: new Date(),
      countedCashCents,
      expectedCashCents,
      varianceCents,
      notes,
    })
    .where(eq(posShifts.id, shiftId));
  revalidatePath("/shift");
  return { success: "Shift closed." };
}
