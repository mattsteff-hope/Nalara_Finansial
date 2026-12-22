"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@nalara/ui/utils";
import { useLanguage } from "@nalara/i18n";
import { CanApproveProvider } from "./role-context";

/**
 * Accounting section navigation (Phase 19 — "make it clean and as
 * dropdown sidemenu... copy how Xero present their accounting menu").
 *
 * Replaces the old single-page horizontal Tabs strip (16 tabs wrapping
 * across several lines) with a left-hand sidebar, grouped the way Xero
 * groups its own accounting nav: a handful of top-level sections (Sales,
 * Purchases, Accounting, Reports) that expand to reveal their pages, plus
 * a couple of standalone entries (Inventory, Payroll) that need no
 * grouping. Only the active page's content is mounted on the right, same
 * as the Tabs component it replaces — switching sections is instant,
 * client-side state, no navigation/data refetch.
 */

export type NavLeaf = {
  key: string;
  label: string;
  icon: LucideIcon;
  content: React.ReactNode;
};

export type NavGroup = {
  key: string;
  label: string;
  icon: LucideIcon;
  children: NavLeaf[];
};

export type NavEntry = NavGroup | NavLeaf;

function isGroup(entry: NavEntry): entry is NavGroup {
  return "children" in entry;
}

function findGroupKeyFor(entries: NavEntry[], activeKey: string): string | null {
  for (const entry of entries) {
    if (isGroup(entry) && entry.children.some((c) => c.key === activeKey)) return entry.key;
  }
  return null;
}

export function AccountingSidebarNav({
  entries,
  defaultActiveKey,
  canWrite = true,
  canApprove = true,
}: {
  entries: NavEntry[];
  defaultActiveKey: string;
  /** Viewer role: false. Disables every form control in the active page via a native `<fieldset disabled>` — one central gate rather than threading a prop through every "New X" form, since read-only is all-or-nothing per page. The server-side requireAccountingWrite() check is the real boundary; this is the matching UI state. */
  canWrite?: boolean;
  /** Bookkeeper role: false. Made available to leaf components via useCanApprove() (role-context.tsx) so they can hide their own void/approve/reconcile/etc. buttons — those need per-button granularity a fieldset can't give. */
  canApprove?: boolean;
}) {
  const { t } = useLanguage();
  const [activeKey, setActiveKey] = useState(defaultActiveKey);
  const initialOpenGroup = useMemo(() => findGroupKeyFor(entries, defaultActiveKey), [entries, defaultActiveKey]);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(initialOpenGroup ? [initialOpenGroup] : []));

  useEffect(() => {
    function syncFromHash() {
      const hash = window.location.hash.slice(1).split("#").filter(Boolean).pop() ?? "";
      if (!hash) return;
      const exists = entries.some((entry) =>
        isGroup(entry) ? entry.children.some((child) => child.key === hash) : entry.key === hash,
      );
      if (!exists) return;
      setActiveKey(hash);
      const parent = findGroupKeyFor(entries, hash);
      if (parent) setOpenGroups((prev) => new Set(prev).add(parent));
    }
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [entries]);

  const activeLeaf = useMemo(() => {
    for (const entry of entries) {
      if (isGroup(entry)) {
        const found = entry.children.find((c) => c.key === activeKey);
        if (found) return found;
      } else if (entry.key === activeKey) {
        return entry;
      }
    }
    return null;
  }, [entries, activeKey]);

  function toggleGroup(key: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function selectLeaf(key: string, parentGroupKey?: string) {
    setActiveKey(key);
    window.history.replaceState(null, "", `#${key}`);
    if (parentGroupKey) {
      setOpenGroups((prev) => new Set(prev).add(parentGroupKey));
    }
  }

  return (
    <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:gap-6">
      <nav
        aria-label={t("accounting.nav.sectionsAria")}
        className="flex w-full shrink-0 flex-col gap-0.5 xl:sticky xl:top-4 xl:w-52 xl:self-start"
      >
        {entries.map((entry) => {
          if (!isGroup(entry)) {
            const Icon = entry.icon;
            const active = entry.key === activeKey;
            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => selectLeaf(entry.key)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium transition-colors duration-[120ms]",
                  active
                    ? "bg-primary/10 text-primary ring-1 ring-inset ring-primary/10"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{entry.label}</span>
              </button>
            );
          }

          const Icon = entry.icon;
          const open = openGroups.has(entry.key);
          const groupHasActive = entry.children.some((c) => c.key === activeKey);

          return (
            <div key={entry.key} className="flex flex-col">
              <button
                type="button"
                onClick={() => toggleGroup(entry.key)}
                aria-expanded={open}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium transition-colors duration-[120ms]",
                  groupHasActive ? "text-primary" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className="flex-1 truncate">{entry.label}</span>
                <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} aria-hidden />
              </button>
              {open && (
                <div className="ml-3.5 flex flex-col gap-0.5 border-l border-border pl-3.5 py-0.5">
                  {entry.children.map((child) => {
                    const active = child.key === activeKey;
                    return (
                      <button
                        key={child.key}
                        type="button"
                        onClick={() => selectLeaf(child.key, entry.key)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors duration-[120ms]",
                          active
                            ? "bg-primary/10 font-medium text-primary ring-1 ring-inset ring-primary/10"
                            : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                        )}
                      >
                        {child.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="min-w-0 flex-1 border-border xl:border-l xl:pl-6">
        {!canWrite && (
          <p className="mb-4 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {t("accounting.nav.viewerNotice")}
          </p>
        )}
        <fieldset disabled={!canWrite} className="contents">
          <CanApproveProvider canApprove={canApprove}>{activeLeaf?.content}</CanApproveProvider>
        </fieldset>
      </div>
    </div>
  );
}
