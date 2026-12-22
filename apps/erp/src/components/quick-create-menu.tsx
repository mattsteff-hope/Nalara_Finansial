"use client";

import { type MouseEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, FileText, PiggyBank, Plus, ReceiptText } from "lucide-react";
import { useLanguage } from "@nalara/i18n";

const QUICK_ACTIONS = [
  { href: "/dashboard/accounting#entries", labelKey: "je.newEntry", icon: BookOpen },
  { href: "/dashboard/accounting#invoices", labelKey: "acctSales.invoice.title", icon: ReceiptText },
  { href: "/dashboard/accounting#bills", labelKey: "acctPurchases.bill.new", icon: FileText },
  { href: "/dashboard/annual-budget", labelKey: "hub.companyBudget.title", icon: PiggyBank },
] as const;

/** One-step doors into the ERP's most common bookkeeping tasks. */
export function QuickCreateMenu() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleActionClick(event: MouseEvent<HTMLAnchorElement>, href: string) {
    setOpen(false);
    const hashIndex = href.indexOf("#");
    if (hashIndex < 0) return;
    if (window.location.pathname !== href.slice(0, hashIndex)) return;
    event.preventDefault();
    // Next appends fragments for same-route links; replace the URL and notify
    // the accounting nav with one clean hashchange event.
    window.history.replaceState(null, "", href);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={t("quickCreate.button")}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        <Plus className="size-3.5" aria-hidden />
        <span className="hidden md:inline">{t("quickCreate.button")}</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t("quickCreate.title")}
          className="desk-reveal absolute right-0 top-[calc(100%+0.5rem)] z-50 w-64 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl"
        >
          <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {t("quickCreate.title")}
          </p>
          {QUICK_ACTIONS.map(({ href, labelKey, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              role="menuitem"
              onClick={(event) => handleActionClick(event, href)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:bg-muted"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Icon className="size-3.5" aria-hidden />
              </span>
              {t(labelKey)}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
