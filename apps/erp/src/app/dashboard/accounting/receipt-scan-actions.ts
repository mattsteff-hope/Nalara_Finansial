"use server";

import { requireAccountingWrite } from "@nalara/auth";
import { runReceiptOcr } from "@/lib/receipt-ocr";

/**
 * Receipt OCR capture (Tier 3) — see src/lib/receipt-ocr.ts for the
 * extraction itself. This action does no writes (nothing is saved until
 * the user reviews the pre-filled draft form and submits it normally),
 * so it's gated the same as any other write-tier accounting action
 * (Viewer can't scan) but isn't audit-logged — there's nothing yet to
 * audit until an actual Bill/Expense Claim is created.
 */

export type ReceiptScanFormState =
  | { ok: false; error: string }
  | { ok: true; vendorName: string | null; date: string | null; totalCents: number | null; rawText: string }
  | undefined;

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB source photo cap

export async function scanReceiptAction(_prevState: ReceiptScanFormState, formData: FormData): Promise<ReceiptScanFormState> {
  try {
    await requireAccountingWrite();
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Not authorized." };
  }

  const dataUrl = String(formData.get("imageDataUrl") ?? "");
  if (!dataUrl.startsWith("data:image/")) return { ok: false, error: "Choose a receipt photo first." };

  // Rough byte-size check on the base64 payload (base64 is ~4/3 the raw size).
  const approxBytes = (dataUrl.length * 3) / 4;
  if (approxBytes > MAX_IMAGE_BYTES) return { ok: false, error: "That photo is too large — try a smaller image (under 8 MB)." };

  try {
    const result = await runReceiptOcr(dataUrl);
    return { ok: true, vendorName: result.vendorName, date: result.date, totalCents: result.totalCents, rawText: result.rawText };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? `Could not read this receipt: ${error.message}` : "Could not read this receipt." };
  }
}
