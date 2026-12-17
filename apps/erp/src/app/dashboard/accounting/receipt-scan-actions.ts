"use server";

import { requireAccountingWrite } from "@nalara/auth";
import { runReceiptOcr } from "@/lib/receipt-ocr";
import { getServerI18n } from "@/lib/lang-server";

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
  const { t } = await getServerI18n();
  try {
    await requireAccountingWrite();
  } catch {
    return { ok: false, error: t("acctSales.error.notAuthorized") };
  }

  const dataUrl = String(formData.get("imageDataUrl") ?? "");
  if (!dataUrl.startsWith("data:image/")) return { ok: false, error: t("acctSales.receipt.error.choosePhoto") };

  // Rough byte-size check on the base64 payload (base64 is ~4/3 the raw size).
  const approxBytes = (dataUrl.length * 3) / 4;
  if (approxBytes > MAX_IMAGE_BYTES) return { ok: false, error: t("acctSales.receipt.error.tooLarge") };

  try {
    const result = await runReceiptOcr(dataUrl);
    return { ok: true, vendorName: result.vendorName, date: result.date, totalCents: result.totalCents, rawText: result.rawText };
  } catch {
    return { ok: false, error: t("acctSales.receipt.error.read") };
  }
}
