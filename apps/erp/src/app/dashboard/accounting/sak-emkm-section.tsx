"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Textarea } from "@nalara/ui/components/ui/textarea";
import { saveSakEmkmNotesAction } from "./sak-emkm-actions";

/**
 * SAK EMKM statement export (task #131) — a notes composer for the
 * "Catatan atas Laporan Keuangan" (c) disclosure (see
 * sak-emkm-actions.ts's header comment) plus a download link for the
 * generated three-statement PDF. Lives inside ReportsView, right after
 * the Balance Sheet section it shares its figures with — the PDF button
 * is a plain `<a>` (Button asChild) rather than a form submit, same
 * "asChild wraps a real anchor" pattern as DocumentPdfPanel's Download
 * button (task #128), since a Server Action can't stream a binary file.
 */
export function SakEmkmSection({ fiscalYear, initialNotesText }: { fiscalYear: string; initialNotesText: string }) {
  const [state, formAction, pending] = useActionState(saveSakEmkmNotesAction, undefined);

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-1">
        <h3 className="font-heading font-semibold">SAK EMKM Statements — FY{fiscalYear}</h3>
        <p className="text-xs text-muted-foreground">
          Laporan Posisi Keuangan, Laporan Laba Rugi, and Catatan atas Laporan Keuangan — the three statements SAK EMKM (Standar Akuntansi
          Keuangan Entitas Mikro, Kecil, dan Menengah) requires, built from the same Balance Sheet and Profit &amp; Loss figures above.
        </p>
      </div>

      <form action={formAction} className="flex flex-col gap-2">
        <input type="hidden" name="fiscalYear" value={fiscalYear} />
        <label htmlFor="notesText" className="text-xs font-medium text-muted-foreground">
          Catatan atas Laporan Keuangan — rincian dan penjelasan tambahan (opsional)
        </label>
        <Textarea
          id="notesText"
          name="notesText"
          rows={5}
          defaultValue={initialNotesText}
          placeholder="Contoh: Rincian aset tetap, perubahan modal pemilik, kontinjensi, atau peristiwa setelah tanggal pelaporan yang relevan untuk periode ini…"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending} variant="outline">
            {pending ? "Saving…" : "Save notes"}
          </Button>
          <Button asChild>
            <a href={`/api/reports/sak-emkm/${fiscalYear}/pdf`} target="_blank" rel="noopener noreferrer">
              Download SAK EMKM PDF
            </a>
          </Button>
          {state?.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
          {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
        </div>
        <p className="text-xs text-muted-foreground">
          The general statement of SAK EMKM compliance and the accounting-policy summary are included automatically — only period-specific
          detail needs to be typed here.
        </p>
      </form>
    </section>
  );
}
