"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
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

function VoidButton({ entryId }: { entryId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<AccountingFormState, FormData>(voidJournalEntryAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="entryId" value={entryId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : t("je.table.void")}
      </Button>
      {state?.error && <p className="max-w-[220px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

/** Newest-first list of every journal entry, with each entry's lines shown
 * inline. Voiding never deletes or edits the original row (Integrity
 * pillar, same as the audit log) — it posts an automatic reversing entry
 * and marks the original "Voided", both visible here. */
export function JournalEntriesTable({ entries }: { entries: JournalEntryRow[] }) {
  const { lang, t } = useLanguage();
  const canApprove = useCanApprove();
  if (entries.length === 0) {
    return (
      <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
        {t("je.emptyList")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {entries.map((entry) => (
        <div
          key={entry.id}
          className={`rounded-lg border p-3 transition-colors ${entry.status === "Voided" ? "border-border/60 bg-muted/20 opacity-70" : "border-border"}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{entry.memo}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                  {SOURCE_KEYS[entry.source] ? t(SOURCE_KEYS[entry.source]) : entry.source}
                </span>
                {entry.status === "Voided" && (
                  <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium uppercase text-destructive">
                    {t("je.status.Voided")}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {entry.entryDate} · #{entry.id} · {formatCents(entry.totalCents)}
              </p>
            </div>
            {canApprove && entry.status === "Posted" && entry.source !== "reversal" && <VoidButton entryId={entry.id} />}
          </div>

          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-xs">
              <tbody>
                {entry.lines.map((line, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground">
                      {line.code} {accountDisplayName(line, lang)}
                      {line.memo && <span className="ml-1 italic">— {line.memo}</span>}
                    </td>
                    <td className="w-24 py-1 text-right">{line.debitCents > 0 ? formatCents(line.debitCents) : ""}</td>
                    <td className="w-24 py-1 pl-4 text-right">{line.creditCents > 0 ? formatCents(line.creditCents) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
