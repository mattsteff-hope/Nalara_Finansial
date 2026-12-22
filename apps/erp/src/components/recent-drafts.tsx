"use client";

import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Clock3, ReceiptText } from "lucide-react";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import {
  readInvoiceDraft,
  readJournalDraft,
  type InvoiceDraft,
  type JournalDraft,
} from "@/lib/local-drafts";

type DraftSet = { invoice: InvoiceDraft | null; journal: JournalDraft | null };

function readDrafts(): DraftSet {
  return { invoice: readInvoiceDraft(), journal: readJournalDraft() };
}

export function RecentDrafts() {
  const { lang, t } = useLanguage();
  const [drafts, setDrafts] = useState<DraftSet | null>(null);

  useEffect(() => {
    function sync() {
      setDrafts(readDrafts());
    }
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  if (!drafts || (!drafts.invoice && !drafts.journal)) return null;
  const timeFormat = new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const formattedTime = (value: string) => timeFormat.format(new Date(value));

  return (
    <section className="desk-card desk-reveal p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Clock3 className="size-4" aria-hidden />
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">{t("draft.recentEyebrow")}</p>
          <h2 className="mt-0.5 font-heading text-xl font-semibold tracking-[-0.02em]">{t("draft.recentTitle")}</h2>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {drafts.invoice && (
          // Full navigation keeps the accounting resume fragment clean across
          // Next router transitions (which can otherwise append a second hash).
          <a
            href="/dashboard/accounting#invoices"
            className="group flex items-start gap-3 rounded-2xl border border-border/70 bg-background/45 p-3 transition-colors hover:bg-muted"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ReceiptText className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {t("draft.invoiceTitle")}
              </span>
              <span className="mt-0.5 block truncate text-sm font-medium">
                {drafts.invoice.customerName || t("draft.noCustomer")}
              </span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                {drafts.invoice.totalCents > 0
                  ? `${formatCents(drafts.invoice.totalCents, drafts.invoice.currency)} · `
                  : ""}
                {t("draft.savedAt", { time: formattedTime(drafts.invoice.savedAt) })}
              </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 self-center text-xs font-medium text-primary">
              {t("draft.resume")}
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
          </a>
        )}
        {drafts.journal && (
          <a
            href="/dashboard/accounting#entries"
            className="group flex items-start gap-3 rounded-2xl border border-border/70 bg-background/45 p-3 transition-colors hover:bg-muted"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BookOpen className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {t("draft.journalTitle")}
              </span>
              <span className="mt-0.5 block truncate text-sm font-medium">
                {drafts.journal.memo.trim() || t("je.newEntry")}
              </span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                {drafts.journal.totalCents > 0 ? `${formatCents(drafts.journal.totalCents)} · ` : ""}
                {t("draft.savedAt", { time: formattedTime(drafts.journal.savedAt) })}
              </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 self-center text-xs font-medium text-primary">
              {t("draft.resume")}
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
          </a>
        )}
      </div>
    </section>
  );
}
