import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { posSettings } from "@nalara/db/schema";

export type PosSettings = {
  taxMode: "PB1" | "PPN" | "NONE";
  taxRateBps: number;
  pricesIncludeTax: boolean;
  serviceChargeBps: number;
  paxRequired: boolean;
  shiftMode: "daily" | "per_shift";
  receiptHeader: string | null;
  receiptFooter: string | null;
  receiptMapsUrl: string | null;
};

export const DEFAULT_POS_SETTINGS: PosSettings = {
  taxMode: "PB1",
  taxRateBps: 1000,
  pricesIncludeTax: false,
  serviceChargeBps: 0,
  paxRequired: true,
  shiftMode: "daily",
  receiptHeader: null,
  receiptFooter: "Terima kasih!",
  receiptMapsUrl: null,
};

export function taxLabel(settings: Pick<PosSettings, "taxMode">) {
  if (settings.taxMode === "PPN") return "PPN";
  if (settings.taxMode === "PB1") return "PB1";
  return "Pajak";
}

export function formatTaxRate(bps: number) {
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`;
}

/** Loads the outlet's POS settings, falling back to sane defaults (PB1 10%). */
export async function getPosSettings(companyId: number, warehouseId: number): Promise<PosSettings> {
  const [row] = await db
    .select()
    .from(posSettings)
    .where(and(eq(posSettings.companyId, companyId), eq(posSettings.warehouseId, warehouseId)))
    .limit(1);
  if (!row) return DEFAULT_POS_SETTINGS;
  return {
    taxMode: row.taxMode as PosSettings["taxMode"],
    taxRateBps: row.taxRateBps,
    pricesIncludeTax: row.pricesIncludeTax,
    serviceChargeBps: row.serviceChargeBps,
    paxRequired: row.paxRequired,
    shiftMode: row.shiftMode as PosSettings["shiftMode"],
    receiptHeader: row.receiptHeader,
    receiptFooter: row.receiptFooter,
    receiptMapsUrl: row.receiptMapsUrl,
  };
}
