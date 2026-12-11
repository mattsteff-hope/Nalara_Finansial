/**
 * Client-side outbox for POS actions performed while the device is offline.
 * Stored in localStorage, replayed by the server action in pos-actions.ts when
 * the connection returns. Kept dependency-free so client components can import it.
 */
export type OfflineOpInput =
  | { type: "addLine"; orderId: number; menuItemId: number; quantity: number }
  | { type: "sendKitchen"; orderId: number }
  | { type: "advanceLine"; lineId: number; toStatus: "Preparing" | "Ready" }
  | { type: "ticketReady"; orderId: number }
  | { type: "settleOrder"; orderId: number; discount: string; paymentMethod: string; depositAccountId: number }
  | { type: "setCovers"; orderId: number; covers: number }
  | { type: "removeLine"; lineId: number }
  | { type: "moveTable"; orderId: number; newTableId: number }
  | { type: "openOrder"; warehouseId: number; tableId: number | null; orderLabel?: string }
  | { type: "splitOrder"; orderId: number; lineIds: number[] }
  | { type: "mergeTable"; orderId: number; targetOrderId: number };

export type OfflineOp = OfflineOpInput & { id: string };

const STORAGE_KEY = "nalara-pos-offline-ops";
export const OUTBOX_EVENT = "nalara-offline-outbox-change";

function readRaw(): OfflineOp[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as OfflineOp[]) : [];
  } catch {
    return [];
  }
}

export function readOfflineOps(): OfflineOp[] {
  return readRaw();
}

export function offlineOpCount(): number {
  return readRaw().length;
}

export function pushOfflineOp(op: OfflineOpInput) {
  const ops = readRaw();
  ops.push({ ...op, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` } as OfflineOp);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ops));
  } catch {
    // storage optional
  }
  notifyOutboxChange();
}

export function removeOfflineOps(ids: string[]) {
  const remaining = readRaw().filter((op) => !ids.includes(op.id));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
  } catch {
    // ignore
  }
  notifyOutboxChange();
}

export function clearOfflineOps() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  notifyOutboxChange();
}

export function notifyOutboxChange() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OUTBOX_EVENT));
}
