"use client";

import { useMemo, useRef, useState, useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Select } from "@nalara/ui/components/ui/select";
import { ANNUAL_IMPORT_CSV_TEMPLATE, parseCsv } from "@/lib/csv";
import { bestMatch, FUZZY_MATCH_THRESHOLD } from "@/lib/fuzzy-match";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { importCompanyBudgetActualsAction } from "./actions";

type ExistingLine = { id: number; code: string; nameEn: string; nameId: string };
type AvailableAccount = { id: number; code: string; nameEn: string; nameId: string };

type ReviewRow = {
  description: string;
  amount: string;
  date: string;
  // "existing" posts against an already-budgeted line for this fiscal
  // year. "new" creates a zero-budget line against a chosen Chart of
  // Accounts account first (a company budget line must reference a real
  // account, unlike the project workspace's free-text line items).
  targetLineId: number | "new";
  newAccountId: number | null;
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function downloadTemplate() {
  const blob = new Blob([ANNUAL_IMPORT_CSV_TEMPLATE], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "nalara-annual-budget-import-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function AnnualImportPanel({
  fiscalYear,
  existingLines,
  availableAccounts,
}: {
  fiscalYear: string;
  existingLines: ExistingLine[];
  availableAccounts: AvailableAccount[];
}) {
  const { t, tCount, lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [state, formAction, pending] = useActionState(importCompanyBudgetActualsAction, undefined);

  const lineById = useMemo(() => new Map(existingLines.map((l) => [l.id, l])), [existingLines]);
  // Any account not already budgeted this fiscal year is a valid pick for a "new" row.
  const accountCandidates = useMemo(
    () => availableAccounts.map((a) => ({ ...a, searchText: `${a.code} ${a.nameEn} ${a.nameId}` })),
    [availableAccounts],
  );

  function handleFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const parsed = parseCsv(text);
      if (parsed.length < 2) return;

      const header = parsed[0].map((h) => h.trim().toLowerCase());
      const idx = {
        description: header.indexOf("description"),
        amount: header.indexOf("amount"),
        date: header.indexOf("date"),
        accountCode: header.indexOf("account code"),
      };
      if (idx.description === -1 || idx.amount === -1) return;

      const proposed: ReviewRow[] = parsed.slice(1).map((cells) => {
        const description = cells[idx.description]?.trim() ?? "";
        const amount = cells[idx.amount]?.trim() ?? "";
        const date = (idx.date >= 0 ? cells[idx.date]?.trim() : "") || todayIso();
        const accountCode = idx.accountCode >= 0 ? cells[idx.accountCode]?.trim() : "";

        // 1. Exact account code match against an already-budgeted line.
        if (accountCode) {
          const exactLine = existingLines.find((l) => l.code === accountCode);
          if (exactLine) {
            return { description, amount, date, targetLineId: exactLine.id, newAccountId: null };
          }
          const exactAccount = accountCandidates.find((a) => a.code === accountCode);
          if (exactAccount) {
            return { description, amount, date, targetLineId: "new", newAccountId: exactAccount.id };
          }
        }

        // 2. Fuzzy-match the description against already-budgeted lines.
        const lineMatch = bestMatch(description, existingLines, (l) => `${l.code} ${l.nameEn} ${l.nameId}`);
        if (lineMatch && lineMatch.score >= FUZZY_MATCH_THRESHOLD) {
          return { description, amount, date, targetLineId: lineMatch.item.id, newAccountId: null };
        }

        // 3. Fuzzy-match against not-yet-budgeted accounts.
        const accountMatch = bestMatch(description, accountCandidates, (a) => a.searchText);
        const matchedAccountId =
          accountMatch && accountMatch.score >= FUZZY_MATCH_THRESHOLD ? accountMatch.item.id : null;

        return { description, amount, date, targetLineId: "new", newAccountId: matchedAccountId };
      });

      setRows(proposed);
    };
    reader.readAsText(file);
  }

  function updateRow(i: number, patch: Partial<ReviewRow>) {
    setRows((prev) => (prev ? prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) : prev));
  }

  const readyRows = rows ? rows.filter((r) => r.description && r.amount && (r.targetLineId !== "new" || r.newAccountId !== null)) : [];

  const payload = rows
    ? JSON.stringify({
        fiscalYear,
        rows: readyRows.map((r) =>
          r.targetLineId === "new"
            ? {
                targetType: "new" as const,
                coaAccountId: r.newAccountId,
                description: r.description,
                amount: r.amount,
                date: r.date,
              }
            : {
                targetType: "existing" as const,
                companyBudgetLineId: r.targetLineId,
                description: r.description,
                amount: r.amount,
                date: r.date,
              },
        ),
      })
    : "";

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-heading font-semibold">{t("coa.importData")}</h3>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
            {t("budgetOps.import.downloadTemplate")}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen((v) => !v)}>
            {open ? t("budgetOps.close") : t("budgetOps.import.importCsv")}
          </Button>
        </div>
      </div>

      {open && (
        <div className="flex flex-col gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
            className="text-sm"
          />

          {rows && rows.length > 0 && (
            <form action={formAction} className="flex flex-col gap-3">
              <input type="hidden" name="payload" value={payload} />

              <p className="text-xs text-muted-foreground">
                {t("budgetOps.import.reviewHint")}
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-2">{t("budgetOps.import.description")}</th>
                      <th className="py-2 pr-2">{t("je.amount")}</th>
                      <th className="py-2 pr-2">{t("je.date")}</th>
                      <th className="py-2 pr-2">{t("budgetOps.import.targetAccount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => {
                      const matchedLine = row.targetLineId !== "new" ? lineById.get(row.targetLineId) : null;
                      return (
                        <tr key={i} className="border-b border-border last:border-none">
                          <td className="py-2 pr-2">{row.description}</td>
                          <td className="py-2 pr-2">{row.amount}</td>
                          <td className="py-2 pr-2">{row.date}</td>
                          <td className="py-2 pr-2">
                            <Select
                              value={row.targetLineId === "new" ? `new:${row.newAccountId ?? ""}` : String(row.targetLineId)}
                              onChange={(e) => {
                                const value = e.target.value;
                                if (value.startsWith("new:")) {
                                  const accountId = value.slice(4);
                                  updateRow(i, { targetLineId: "new", newAccountId: accountId ? Number(accountId) : null });
                                } else {
                                  updateRow(i, { targetLineId: Number(value), newAccountId: null });
                                }
                              }}
                              className="h-8 min-w-[220px] text-xs"
                            >
                              {matchedLine && (
                                <option value={String(matchedLine.id)}>
                                  {matchedLine.code} — {accountDisplayName(matchedLine, lang)}{" "}
                                  {t("budgetOps.import.existingLine")}
                                </option>
                              )}
                              <optgroup label={t("budgetOps.import.newLineGroup")}>
                                <option value="new:">{t("budgetOps.import.selectAccount")}</option>
                                {accountCandidates.map((a) => (
                                  <option key={a.id} value={`new:${a.id}`}>
                                    {a.code} — {accountDisplayName(a, lang)}
                                  </option>
                                ))}
                              </optgroup>
                              {existingLines
                                .filter((l) => l.id !== matchedLine?.id)
                                .map((l) => (
                                  <option key={l.id} value={String(l.id)}>
                                    {l.code} — {accountDisplayName(l, lang)}
                                  </option>
                                ))}
                            </Select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {state?.error && (
                <p role="alert" className="text-sm text-destructive">
                  {state.error}
                </p>
              )}
              {state?.success && (
                <p role="status" className="text-sm text-muted-foreground">
                  {state.success}
                </p>
              )}

              <Button type="submit" disabled={pending || readyRows.length === 0} className="w-fit">
                {pending ? t("budgetOps.import.posting") : tCount("budgetOps.import.post", readyRows.length)}
              </Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
