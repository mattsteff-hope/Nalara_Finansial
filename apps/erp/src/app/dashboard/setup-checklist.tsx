"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { useLanguage } from "@nalara/i18n";

export type SetupStep = {
  key: string;
  label: string;
  description: string;
  href: string;
  complete: boolean;
};

function storageKey(companyId: number) {
  return `nalara-setup-checklist-dismissed-${companyId}`;
}

/**
 * First-run setup checklist (task #129, "The Table Stakes") — a
 * dashboard-hub banner nudging a brand-new company through the handful
 * of things that make the rest of the app actually useful: a company
 * address (task #127, feeds invoice/bill PDFs), the Chart of Accounts
 * (auto-seeded already, this just surfaces that), inviting a teammate,
 * and raising a first invoice.
 *
 * Every step's `complete` flag is computed server-side in
 * dashboard/page.tsx straight from existing data — no new schema, no
 * separate "onboarding progress" table to keep in sync. The only
 * client-side state is whether the user dismissed the card, kept in
 * localStorage (per-browser, per-company) since it's a pure UI
 * convenience, not something that needs to sync across devices or
 * teammates the way real app state would.
 */
export function SetupChecklist({ companyId, steps }: { companyId: number; steps: SetupStep[] }) {
  const { t } = useLanguage();
  const [dismissed, setDismissed] = useState<boolean | null>(null);

  useEffect(() => {
    // localStorage doesn't exist during SSR, so this has to run after
    // mount rather than during render (a lazy useState initializer would
    // read `window` on the server and crash, or desync from what the
    // server actually rendered) — the `dismissed === null` guard below
    // renders nothing until this resolves, so there's no dismiss-flag
    // flash either way.
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDismissed(window.localStorage.getItem(storageKey(companyId)) === "1");
    } catch {
      setDismissed(false);
    }
  }, [companyId]);

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(storageKey(companyId), "1");
    } catch {
      // Private browsing / storage disabled — dismissal just won't stick
      // across reloads, not worth failing over.
    }
  }

  // Avoid a flash of the checklist before localStorage has been read.
  if (dismissed === null) return null;
  if (dismissed) return null;

  const doneCount = steps.filter((s) => s.complete).length;
  const allDone = doneCount === steps.length;

  if (allDone) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-status-positive-fg/25 bg-status-positive-bg px-4 py-2.5 text-sm">
        <span className="text-status-positive-fg">{t("setup.complete")}</span>
        <button
          type="button"
          onClick={dismiss}
          className="text-xs text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
        >
          {t("setup.hide")}
        </button>
      </div>
    );
  }

  return (
    <div>
      <Card className="desk-card">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>{t("setup.title")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("setup.progress", { done: doneCount, total: steps.length })}</p>
            <div className="mt-3 h-1.5 w-44 max-w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
                style={{ width: `${Math.round((doneCount / steps.length) * 100)}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="shrink-0 text-xs text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
          >
            {t("setup.hideThis")}
          </button>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2">
            {steps.map((step) => (
              <li
                key={step.key}
                className={`flex items-start gap-3 rounded-xl border p-2.5 transition-colors ${
                  step.complete ? "border-border/40 bg-muted/15" : "border-border/60 bg-background/35 hover:border-primary/30"
                }`}
              >
                <span
                  className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs transition-colors ${
                    step.complete
                      ? "bg-status-positive-bg text-status-positive-fg"
                      : "border border-border text-muted-foreground"
                  }`}
                  aria-hidden
                >
                  {step.complete ? <Check className="size-3" aria-hidden /> : ""}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${step.complete ? "text-muted-foreground" : ""}`}>
                    {t(`setup.step.${step.key}.label`) !== `setup.step.${step.key}.label` ? t(`setup.step.${step.key}.label`) : step.label}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t(`setup.step.${step.key}.desc`) !== `setup.step.${step.key}.desc` ? t(`setup.step.${step.key}.desc`) : step.description}
                  </p>
                </div>
                {!step.complete && (
                  <Link
                    href={step.href}
                    className="shrink-0 self-center text-xs font-medium text-primary transition-colors hover:underline"
                  >
                    {t("setup.go")}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
