"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { cn } from "@nalara/ui/utils";
import type { AccountOption } from "./journal-entry-form";

const ACCOUNT_TYPE_ORDER = ["Asset", "Liability", "Equity", "Revenue", "Expense"] as const;

export function JournalAccountPicker({
  accounts,
  value,
  onChange,
  inputName,
  id,
  ariaLabel,
  invalid = false,
}: {
  accounts: AccountOption[];
  value: string;
  onChange: (value: string) => void;
  inputName: string;
  id?: string;
  ariaLabel?: string;
  invalid?: boolean;
}) {
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => accounts.find((account) => String(account.id) === value), [accounts, value]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return accounts;
    return accounts.filter((account) =>
      `${account.code} ${account.nameEn} ${account.nameId}`.toLowerCase().includes(needle),
    );
  }, [accounts, query]);
  const groups = useMemo(
    () =>
      ACCOUNT_TYPE_ORDER.map((type) => ({
        type,
        items: filtered.filter((account) => account.accountType === type),
      })).filter((group) => group.items.length > 0),
    [filtered],
  );
  const flatOptions = useMemo(() => groups.flatMap((group) => group.items), [groups]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", onPointerDown);
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  function openPicker() {
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  }

  function selectAccount(account: AccountOption) {
    onChange(String(account.id));
    setOpen(false);
    setQuery("");
  }

  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      if (flatOptions.length === 0) return;
      setActiveIndex((index) =>
        event.key === "ArrowDown"
          ? (index + 1) % flatOptions.length
          : (index - 1 + flatOptions.length) % flatOptions.length,
      );
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const account = flatOptions[activeIndex];
      if (account) selectAccount(account);
    }
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      <input type="hidden" name={inputName} value={value} />
      <button
        type="button"
        id={id}
        aria-label={ariaLabel ?? (selected ? `${selected.code} ${accountDisplayName(selected, lang)}` : t("je.chooseAccount"))}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPicker())}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-border/80 bg-background/55 px-3 text-left text-sm outline-none transition-[border-color,box-shadow,background-color] duration-150 hover:border-primary/40 hover:bg-background focus-visible:ring-2 focus-visible:ring-ring",
          open && "border-primary/60 bg-background ring-2 ring-primary/15",
          invalid && "border-destructive/70 ring-1 ring-destructive/20",
          !selected && "text-muted-foreground",
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {selected ? (
            <>
              <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                {selected.code}
              </span>
              <span className="truncate font-medium text-foreground">{accountDisplayName(selected, lang)}</span>
            </>
          ) : (
            <span className="truncate">{t("je.chooseAccount")}</span>
          )}
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-180 text-primary")}
          aria-hidden
        />
      </button>

      {open && (
        <div className="desk-reveal absolute left-0 top-[calc(100%+0.375rem)] z-50 w-full min-w-[290px] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl">
          <div className="flex items-center gap-2 border-b border-border/70 px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={onSearchKeyDown}
              placeholder={t("journalFlow.searchAccount")}
              aria-label={t("journalFlow.searchAccount")}
              className="h-11 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div role="listbox" aria-label={t("journalFlow.accountList")} className="desk-scroll-hint max-h-72 overflow-y-auto p-1.5">
            {groups.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t("journalFlow.noAccountResults")}</p>
            ) : (
              groups.map((group) => (
                <div key={group.type} className="mb-1 last:mb-0">
                  <p className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {t(`accountType.${group.type}`)}
                  </p>
                  <div className="flex flex-col gap-0.5">
                    {group.items.map((account) => {
                      const index = flatOptions.findIndex((option) => option.id === account.id);
                      const active = index === activeIndex;
                      const isSelected = String(account.id) === value;
                      return (
                        <button
                          key={account.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => selectAccount(account)}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
                            active ? "bg-muted text-foreground" : "text-foreground hover:bg-muted/60",
                          )}
                        >
                          <span className="w-10 shrink-0 text-[11px] tabular-nums text-muted-foreground">{account.code}</span>
                          <span className="min-w-0 flex-1 truncate">{accountDisplayName(account, lang)}</span>
                          {isSelected && <Check className="size-3.5 shrink-0 text-primary" aria-hidden />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
