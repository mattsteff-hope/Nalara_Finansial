"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useActionState } from "react";
import { ArrowUpRight, Bookmark, BookOpen, BookmarkCheck, Search, X } from "lucide-react";
import { Button } from "@nalara/ui/components/ui/button";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { cn } from "@nalara/ui/utils";
import { SideDrawer } from "@/components/side-drawer";
import { voidJournalEntryAction, type AccountingFormState } from "./actions";
import { useCanApprove } from "./role-context";

export type JournalEntryLineRow = {
  coaAccountId: number;
  code: string;
  nameEn: string;
  nameId: string;
  debitCents: number;
  creditCents: number;
  memo: string | null;
};

export type JournalEntryRow = {
  id: number;
  entryDate: string;
  memo: string;
  source: string;
  status: string;
  lines: JournalEntryLineRow[];
  totalCents: number;
};

const SOURCE_KEYS: Record<string, string> = {
  manual: "je.source.manual",
  "quick-spend": "je.source.quickSpend",
  reversal: "je.source.reversal",
};

type StatusFilter = "all" | "posted" | "voided";
type SavedView = { id: string; name: string; query: string; status: StatusFilter };
const SAVED_VIEWS_KEY = "nalara.journal-list.views.v1";

function localeFor(lang: string) {
  return lang === "id" ? "id-ID" : "en-US";
}

function formatEntryDate(value: string, lang: string) {
  return new Intl.DateTimeFormat(localeFor(lang), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function formatEntryMonth(value: string, lang: string) {
  return new Intl.DateTimeFormat(localeFor(lang), { month: "short" })
    .format(new Date(`${value}T00:00:00`))
    .replace(".", "");
}

function VoidButton({ entryId, onVoided }: { entryId: number; onVoided?: () => void }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<AccountingFormState, FormData>(voidJournalEntryAction, undefined);
  const lastHandledState = useRef<AccountingFormState>(undefined);

  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      onVoided?.();
    }
  }, [state, onVoided]);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="entryId" value={entryId} />
      <Button
        type="submit"
        variant="outline"
        size="sm"
        disabled={pending}
        className="h-9 rounded-xl border-status-critical-fg/25 text-status-critical-fg hover:bg-status-critical-bg hover:text-status-critical-fg"
      >
        {pending ? "…" : t("je.table.void")}
      </Button>
      {state?.error && <p className="max-w-[240px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

/**
 * Newest-first journal ledger for the Signature Nalara pilot. The list is
 * calm by default — a search, three quick filters, saved views and compact
 * entry cards. Full lines live in a contextual side sheet so the page stays
 * scannable, while voiding remains the same audited reversing-entry flow.
 * Voiding never deletes or edits the original row.
 */
export function JournalEntriesTable({ entries }: { entries: JournalEntryRow[] }) {
  const { lang, t } = useLanguage();
  const canApprove = useCanApprove();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [viewName, setViewName] = useState("");
  const [viewsLoaded, setViewsLoaded] = useState(false);

  // Saved views are a per-browser convenience: only search/filter state is
  // persisted, never company data. Read after mount to avoid SSR mismatch.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_VIEWS_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((view): view is SavedView => {
          if (!view || typeof view !== "object") return false;
          const candidate = view as Partial<SavedView>;
          return (
            typeof candidate.id === "string" &&
            typeof candidate.name === "string" &&
            typeof candidate.query === "string" &&
            (candidate.status === "all" || candidate.status === "posted" || candidate.status === "voided")
          );
        });
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSavedViews(valid.slice(-8));
      }
    } catch {
      // Storage disabled or malformed: views are optional.
    }
    setViewsLoaded(true);
  }, []);

  function persistViews(next: SavedView[]) {
    setSavedViews(next);
    try {
      window.localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(next));
    } catch {
      // The views still work for this session if storage is unavailable.
    }
  }

  function saveCurrentView() {
    const name = viewName.trim();
    if (!name) return;
    const view: SavedView = {
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`,
      name: name.slice(0, 40),
      query: query.trim(),
      status: statusFilter,
    };
    persistViews([...savedViews, view].slice(-8));
    setViewName("");
    setShowSaveForm(false);
  }

  function applySavedView(view: SavedView) {
    setQuery(view.query);
    setStatusFilter(view.status);
  }

  function removeSavedView(id: string) {
    persistViews(savedViews.filter((view) => view.id !== id));
  }

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
  }

  const filteredEntries = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter === "posted" && entry.status !== "Posted") return false;
      if (statusFilter === "voided" && entry.status !== "Voided") return false;
      if (!needle) return true;
      const source = SOURCE_KEYS[entry.source] ? t(SOURCE_KEYS[entry.source]) : entry.source;
      const haystack = [
        entry.memo,
        String(entry.id),
        String(entry.totalCents),
        source,
        entry.entryDate,
        ...entry.lines.flatMap((line) => [line.code, line.nameEn, line.nameId, accountDisplayName(line, lang), line.memo ?? ""]),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [entries, lang, query, statusFilter, t]);

  const selectedEntry = selectedId === null ? null : (entries.find((entry) => entry.id === selectedId) ?? null);
  const hasFilters = query.trim().length > 0 || statusFilter !== "all";
  const activeSavedView = savedViews.find((view) => view.query === query.trim() && view.status === statusFilter);

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-[1.25rem] border border-dashed border-border/80 bg-muted/15 px-6 py-10 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
          <BookOpen className="size-5" aria-hidden />
        </span>
        <p className="mt-3 max-w-sm text-sm text-muted-foreground">{t("je.emptyList")}</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("journalList.searchPlaceholder")}
              aria-label={t("journalList.searchPlaceholder")}
              className="h-10 w-full rounded-xl border border-border/80 bg-background/50 pl-9 pr-3 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="inline-flex h-10 items-center rounded-xl border border-border/70 bg-muted/40 p-0.5" role="group" aria-label={t("journalList.filterLabel")}>
            {(
              [
                ["all", "journalList.filter.all"],
                ["posted", "journalList.filter.posted"],
                ["voided", "journalList.filter.voided"],
              ] as const
            ).map(([value, labelKey]) => (
              <button
                key={value}
                type="button"
                aria-pressed={statusFilter === value}
                onClick={() => setStatusFilter(value)}
                className={cn(
                  "h-8 rounded-[0.65rem] px-3 text-xs font-medium transition-colors",
                  statusFilter === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(labelKey)}
              </button>
            ))}
          </div>
        </div>

        {savedViews.length > 0 || showSaveForm ? (
          <div className="flex flex-wrap items-center gap-2">
            {savedViews.map((view) => {
              const active = activeSavedView?.id === view.id;
              return (
                <span
                  key={view.id}
                  className={cn(
                    "inline-flex h-8 items-center gap-1 rounded-full border px-1 text-xs transition-colors",
                    active ? "border-primary/40 bg-primary/10 text-primary" : "border-border/70 bg-background/35 text-muted-foreground",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => applySavedView(view)}
                    className="inline-flex items-center gap-1.5 rounded-full py-1 pl-2 pr-1 hover:text-foreground"
                  >
                    {active ? <BookmarkCheck className="size-3.5" aria-hidden /> : <Bookmark className="size-3.5" aria-hidden />}
                    {view.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSavedView(view.id)}
                    aria-label={t("journalList.removeView", { name: view.name })}
                    className="inline-flex size-6 items-center justify-center rounded-full transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-3" aria-hidden />
                  </button>
                </span>
              );
            })}
            {showSaveForm ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  saveCurrentView();
                }}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-border/70 bg-background/35 pl-2 pr-1"
              >
                <input
                  value={viewName}
                  onChange={(event) => setViewName(event.target.value)}
                  maxLength={40}
                  placeholder={t("journalList.viewNamePlaceholder")}
                  aria-label={t("journalList.viewNamePlaceholder")}
                  className="h-6 w-36 bg-transparent px-1 text-xs text-foreground outline-none placeholder:text-muted-foreground"
                />
                <button type="submit" className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground">
                  {t("journalList.save")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSaveForm(false);
                    setViewName("");
                  }}
                  className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                  aria-label={t("journalList.cancel")}
                >
                  <X className="size-3" aria-hidden />
                </button>
              </form>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{t("journalList.count", { shown: filteredEntries.length, total: entries.length })}</span>
          <div className="flex items-center gap-3">
            {!showSaveForm ? (
              <button
                type="button"
                onClick={() => setShowSaveForm(true)}
                disabled={!viewsLoaded}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 transition-colors hover:underline disabled:opacity-50"
              >
                <Bookmark className="size-3.5" aria-hidden />
                {t("journalList.saveView")}
              </button>
            ) : null}
            {hasFilters ? (
              <button type="button" onClick={resetFilters} className="text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">
                {t("journalList.reset")}
              </button>
            ) : null}
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="flex flex-col items-center rounded-[1.25rem] border border-dashed border-border/80 bg-muted/15 px-6 py-9 text-center">
            <p className="text-sm text-muted-foreground">{t("journalList.emptyFilter")}</p>
            <button type="button" onClick={resetFilters} className="mt-2 text-xs font-medium text-primary hover:underline">
              {t("journalList.reset")}
            </button>
          </div>
        ) : (
          <div className="desk-stagger flex flex-col gap-2.5">
            {filteredEntries.map((entry) => {
              const source = SOURCE_KEYS[entry.source] ? t(SOURCE_KEYS[entry.source]) : entry.source;
              const accountSummary = entry.lines
                .slice(0, 3)
                .map((line) => `${line.code} ${accountDisplayName(line, lang)}`)
                .join(" · ");
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedId(entry.id)}
                  className={cn(
                    "desk-card desk-card-interactive group flex w-full items-center gap-3 p-4 text-left",
                    entry.status === "Voided" && "opacity-70",
                  )}
                >
                  <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-muted/70 text-center">
                    <span className="font-heading text-xl font-semibold leading-none">{Number(entry.entryDate.slice(-2))}</span>
                    <span className="mt-1 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
                      {formatEntryMonth(entry.entryDate, lang)}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold">{entry.memo}</span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                        {source}
                      </span>
                      {entry.status === "Voided" && (
                        <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium uppercase text-destructive">
                          {t("je.status.Voided")}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block truncate text-[11px] text-muted-foreground">
                      #{entry.id} · {accountSummary}
                      {entry.lines.length > 3 ? ` · +${entry.lines.length - 3}` : ""}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground sm:hidden">
                      {formatEntryDate(entry.entryDate, lang)} · {formatCents(entry.totalCents)}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-right sm:block">
                    <span className="block text-sm font-semibold tabular-nums">{formatCents(entry.totalCents)}</span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">{formatEntryDate(entry.entryDate, lang)}</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                </button>
              );
            })}
          </div>
        )}
      </div>

      <SideDrawer
        open={selectedEntry !== null}
        onClose={() => setSelectedId(null)}
        eyebrow={selectedEntry ? t("journalList.drawerEyebrow", { id: selectedEntry.id }) : undefined}
        title={selectedEntry?.memo ?? ""}
        description={selectedEntry ? formatEntryDate(selectedEntry.entryDate, lang) : undefined}
        closeLabel={t("journalList.close")}
        footer={
          selectedEntry ? (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="inline-flex h-9 items-center justify-center rounded-xl border border-border/80 bg-background px-4 text-sm font-medium transition-colors hover:bg-muted"
              >
                {t("journalList.close")}
              </button>
              {canApprove && selectedEntry.status === "Posted" && selectedEntry.source !== "reversal" ? (
                <VoidButton entryId={selectedEntry.id} onVoided={() => setSelectedId(null)} />
              ) : null}
            </div>
          ) : undefined
        }
      >
        {selectedEntry && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-muted-foreground">
                {SOURCE_KEYS[selectedEntry.source] ? t(SOURCE_KEYS[selectedEntry.source]) : selectedEntry.source}
              </span>
              <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-muted-foreground">
                {t("je.status." + selectedEntry.status)}
              </span>
              {selectedEntry.status === "Voided" && (
                <span className="rounded-full bg-destructive/10 px-2.5 py-1 font-medium text-destructive">
                  {t("journalList.voidedNotice")}
                </span>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-border/70">
              <div className="grid grid-cols-[minmax(0,1fr)_90px_90px] gap-2 bg-muted/50 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                <span>{t("je.account")}</span>
                <span className="text-right">{t("je.debit")}</span>
                <span className="text-right">{t("je.credit")}</span>
              </div>
              {selectedEntry.lines.map((line, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[minmax(0,1fr)_90px_90px] gap-2 border-t border-border/50 px-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium leading-snug">
                      <span className="mr-1.5 text-[11px] tabular-nums text-muted-foreground">{line.code}</span>
                      {accountDisplayName(line, lang)}
                    </p>
                    {line.memo && <p className="mt-0.5 text-[11px] italic text-muted-foreground">{line.memo}</p>}
                  </div>
                  <span className="text-right tabular-nums">{line.debitCents > 0 ? formatCents(line.debitCents) : "—"}</span>
                  <span className="text-right tabular-nums">{line.creditCents > 0 ? formatCents(line.creditCents) : "—"}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/50 px-4 py-3 text-sm">
              <span className="text-muted-foreground">{t("journalList.total")}</span>
              <strong className="tabular-nums">{formatCents(selectedEntry.totalCents)}</strong>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{t("journalList.drawerHint")}</p>
          </div>
        )}
      </SideDrawer>
    </>
  );
}
