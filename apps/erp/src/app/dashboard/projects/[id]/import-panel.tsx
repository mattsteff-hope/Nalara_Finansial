"use client";

import { useMemo, useRef, useState, useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { IMPORT_CSV_TEMPLATE, parseCsv } from "@/lib/csv";
import { bestMatch, FUZZY_MATCH_THRESHOLD } from "@/lib/fuzzy-match";
import { importActualsAction } from "./actions";

type ExistingLine = { id: number; item: string; category: "Direct" | "Indirect" | "Contingency" };

type ReviewRow = {
  description: string;
  amount: string;
  date: string;
  // "existing" locks category to the matched line's own category (shown
  // disabled), "new" defaults to the CSV's Category column (Direct/Indirect
  // only, Contingency is auto-calculated and can never be created here),
  // matching the spec's Import Data review step exactly.
  targetLineId: number | "new";
  newCategory: "Direct" | "Indirect";
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function downloadTemplate() {
  const blob = new Blob([IMPORT_CSV_TEMPLATE], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "nalara-import-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportPanel({ projectId, existingLines }: { projectId: number; existingLines: ExistingLine[] }) {
  const { t, tCount } = useLanguage();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [state, formAction, pending] = useActionState(importActualsAction, undefined);

  const lineById = useMemo(() => new Map(existingLines.map((l) => [l.id, l])), [existingLines]);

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
        category: header.indexOf("category"),
      };
      if (idx.description === -1 || idx.amount === -1) return;

      const proposed: ReviewRow[] = parsed.slice(1).map((cells) => {
        const description = cells[idx.description]?.trim() ?? "";
        const amount = cells[idx.amount]?.trim() ?? "";
        const date = (idx.date >= 0 ? cells[idx.date]?.trim() : "") || todayIso();
        const csvCategory = idx.category >= 0 ? cells[idx.category]?.trim() : "";

        const match = bestMatch(description, existingLines, (l) => l.item);
        const matched = match && match.score >= FUZZY_MATCH_THRESHOLD ? match.item : null;

        return {
          description,
          amount,
          date,
          targetLineId: matched ? matched.id : "new",
          newCategory: csvCategory === "Indirect" ? "Indirect" : "Direct",
        };
      });

      setRows(proposed);
    };
    reader.readAsText(file);
  }

  function updateRow(i: number, patch: Partial<ReviewRow>) {
    setRows((prev) => (prev ? prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) : prev));
  }

  const payload = rows
    ? JSON.stringify({
        rows: rows
          .filter((r) => r.description && r.amount)
          .map((r) =>
            r.targetLineId === "new"
              ? {
                  targetType: "new" as const,
                  newItem: r.description,
                  newCategory: r.newCategory,
                  description: r.description,
                  amount: r.amount,
                  date: r.date,
                }
              : {
                  targetType: "existing" as const,
                  budgetLineId: r.targetLineId,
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
            {t("projectAdmin.import.downloadTemplate")}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen((v) => !v)}>
            {open ? t("projectAdmin.import.close") : t("projectAdmin.import.importCsv")}
          </Button>
        </div>
      </div>

      {open && (
        <div className="flex flex-col gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            aria-label={t("projectAdmin.import.chooseFile")}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
            className="text-sm"
          />

          {rows && rows.length > 0 && (
            <form action={formAction} className="flex flex-col gap-3">
              <input type="hidden" name="projectId" value={projectId} />
              <input type="hidden" name="payload" value={payload} />

              <p className="text-xs text-muted-foreground">
                {t("projectAdmin.import.reviewHint")}
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-2">{t("projectAdmin.import.description")}</th>
                      <th className="py-2 pr-2">{t("je.amount")}</th>
                      <th className="py-2 pr-2">{t("je.date")}</th>
                      <th className="py-2 pr-2">{t("projectAdmin.import.targetLine")}</th>
                      <th className="py-2 pr-2">{t("coa.category")}</th>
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
                              value={String(row.targetLineId)}
                              onChange={(e) => {
                                const value = e.target.value;
                                updateRow(i, { targetLineId: value === "new" ? "new" : Number(value) });
                              }}
                              className="h-8 min-w-[180px] text-xs"
                            >
                              <option value="new">{t("projectAdmin.import.createNewLine")}</option>
                              {existingLines
                                .filter((l) => l.category !== "Contingency")
                                .map((l) => (
                                  <option key={l.id} value={l.id}>
                                    {l.item}
                                  </option>
                                ))}
                            </Select>
                          </td>
                          <td className="py-2 pr-2">
                            {matchedLine ? (
                              <span className="text-xs text-muted-foreground">
                                {t("projectAdmin.import.categoryLocked", {
                                  category: t(`projectAdmin.category.${matchedLine.category}`),
                                })}
                              </span>
                            ) : (
                              <Select
                                value={row.newCategory}
                                onChange={(e) => updateRow(i, { newCategory: e.target.value as "Direct" | "Indirect" })}
                                className="h-8 min-w-[120px] text-xs"
                              >
                                <option value="Direct">{t("projectAdmin.category.Direct")}</option>
                                <option value="Indirect">{t("projectAdmin.category.Indirect")}</option>
                              </Select>
                            )}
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

              <Button type="submit" disabled={pending} className="w-fit">
                {pending ? t("projectAdmin.import.posting") : tCount("projectAdmin.import.post", rows.length)}
              </Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
