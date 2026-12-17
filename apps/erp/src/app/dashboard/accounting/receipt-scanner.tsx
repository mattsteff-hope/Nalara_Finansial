"use client";

import { useRef, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { formatCents } from "@nalara/accounting-core";
import { scanReceiptAction, type ReceiptScanFormState } from "./receipt-scan-actions";

export type ReceiptScanResult = {
  vendorName: string | null;
  matchedContactId: number | null;
  date: string | null;
  totalCents: number | null;
  imageDataUrl: string;
};

function fuzzyMatchContact(vendorName: string | null, contacts: { id: number; name: string }[]): number | null {
  if (!vendorName) return null;
  const needle = vendorName.trim().toLowerCase();
  if (!needle) return null;
  // Exact (case-insensitive) match first, then "one contains the other"
  // for near-matches like OCR dropping a legal suffix ("PT", "Toko").
  const exact = contacts.find((c) => c.name.trim().toLowerCase() === needle);
  if (exact) return exact.id;
  const partial = contacts.find((c) => {
    const name = c.name.trim().toLowerCase();
    return name.length >= 3 && (needle.includes(name) || name.includes(needle));
  });
  return partial ? partial.id : null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * "Scan receipt" (Tier 3) — photograph or upload a receipt, run it
 * through server-side OCR (src/lib/receipt-ocr.ts, Tesseract.js, no
 * external API), and hand the caller a best-guess draft to pre-fill its
 * own form fields with. Nothing is saved here; the extracted fields
 * land in ordinary form inputs the user can still edit before
 * submitting, same as typing them in by hand.
 *
 * This component is always rendered *inside* another <form> (BillForm's
 * "New bill" form, ExpenseClaimForm's form) — so it deliberately does
 * NOT render a <form> of its own and does NOT use useActionState's
 * form-wiring. Nested <form> elements are invalid HTML: the browser
 * silently drops/reparents the inner form tag, which desyncs it from
 * React's hydration and makes requestSubmit() dispatch fall through to a
 * native submission instead of the server action (silently: no
 * pending/error/success state ever gets set, no console output beyond a
 * generic "A React form was unexpectedly submitted" warning). Calling
 * the server action directly as a plain async function — the same
 * pattern attachments-panel.tsx already uses — sidesteps the whole
 * problem.
 */
export function ReceiptScanner({
  contacts,
  onExtracted,
}: {
  /** Vendors (for a Bill) or employees (for an Expense Claim) to fuzzy-match the detected name against. */
  contacts: { id: number; name: string }[];
  onExtracted: (result: ReceiptScanResult) => void;
}) {
  const [state, setState] = useState<ReceiptScanFormState>(undefined);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileName(file.name);
    setPending(true);
    setState(undefined);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const formData = new FormData();
      formData.set("imageDataUrl", dataUrl);
      const result = await scanReceiptAction(undefined, formData);
      setState(result);
      if (result?.ok) {
        onExtracted({
          vendorName: result.vendorName,
          matchedContactId: fuzzyMatchContact(result.vendorName, contacts),
          date: result.date,
          totalCents: result.totalCents,
          imageDataUrl: dataUrl,
        });
      }
    } catch (error) {
      setState({ ok: false, error: error instanceof Error ? error.message : "Could not read this receipt." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-dashed border-border/70 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
          data-testid="receipt-scan-input"
        />
        <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={pending}>
          {pending ? "Reading receipt…" : "Scan receipt"}
        </Button>
        {fileName && !pending && <span className="text-xs text-muted-foreground">{fileName}</span>}
      </div>
      <p className="text-xs text-muted-foreground">
        Photograph or upload a receipt to pre-fill the fields below — extraction runs locally (Tesseract.js, no external service) and is a
        starting draft, not guaranteed accurate. Review everything before saving.
      </p>
      {state && !state.ok && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.ok && (
        <p className="text-xs text-status-positive-fg">
          Detected: {state.vendorName ?? "(no vendor found)"} · {state.date ?? "(no date found)"} ·{" "}
          {state.totalCents != null ? formatCents(state.totalCents) : "(no amount found)"} — fields below pre-filled, please check them.
        </p>
      )}
    </div>
  );
}
