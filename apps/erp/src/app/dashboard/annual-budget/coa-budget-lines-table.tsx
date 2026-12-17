"use client";

import { useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Select } from "@nalara/ui/components/ui/select";
import { formatCents } from "@nalara/accounting-core";
import { LINE_STATUS_STYLES } from "@/lib/colors";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { removeCompanyBudgetLineAction, updateCompanyBudgetLineAction, type CompanyBudgetLineFormState } from "./actions";

export type CoaBudgetLineRow = {
  id: number;
  code: string;
  nameEn: string;
  nameId: string;
  accountType: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
  category: string;
  budgetCents: number;
  actualCents: number;
  notes: string | null;
  status: string;
};

const DISPLAY_STATUSES = ["Approved", "Pending", "Review", "Rejected"];

/** Stored status values stay untouched; only the display label is translated. */
function statusLabel(t: (key: string) => string, status: string) {
  return DISPLAY_STATUSES.includes(status) ? t(`budgetOps.status.${status}`) : status;
}

export function CoaBudgetLinesTable({ lines }: { lines: CoaBudgetLineRow[] }) {
  const { t } = useLanguage();

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
            <th className="px-3 py-2">{t("coa.account")}</th>
            <th className="px-3 py-2">{t("coa.accountType")}</th>
            <th className="px-3 py-2">{t("coa.budget")}</th>
            <th className="px-3 py-2">{t("coa.actual")}</th>
            <th className="px-3 py-2">{t("coa.status")}</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <CoaBudgetLineRow key={line.id} line={line} />
          ))}
          {lines.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-6 text-center text-sm text-muted-foreground">
                {t("coa.noLinesYet")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function CoaBudgetLineRow({ line }: { line: CoaBudgetLineRow }) {
  const { t, lang } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [updateState, updateFormAction, updatePending] = useActionState<CompanyBudgetLineFormState, FormData>(
    updateCompanyBudgetLineAction,
    undefined,
  );
  const [, removeFormAction, removePending] = useActionState<CompanyBudgetLineFormState, FormData>(
    removeCompanyBudgetLineAction,
    undefined,
  );

  const statusStyle = LINE_STATUS_STYLES[line.status] ?? LINE_STATUS_STYLES.Pending;
  const displayName = accountDisplayName(line, lang);

  if (editing) {
    return (
      <tr className="border-b border-border last:border-none">
        <td colSpan={6} className="px-3 py-3">
          <form
            action={(formData) => {
              updateFormAction(formData);
              setEditing(false);
            }}
            className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-3"
          >
            <input type="hidden" name="lineId" value={line.id} />
            <div className="text-sm font-medium sm:flex-1">
              {line.code} — {displayName}
            </div>
            <Input name="budget" defaultValue={(line.budgetCents / 100).toString()} className="sm:w-32" required />
            <Select name="status" defaultValue={line.status} className="sm:w-32">
              <option value="Pending">{t("budgetOps.status.Pending")}</option>
              <option value="Review">{t("budgetOps.status.Review")}</option>
              <option value="Approved">{t("budgetOps.status.Approved")}</option>
              <option value="Rejected">{t("budgetOps.status.Rejected")}</option>
            </Select>
            <Input name="notes" defaultValue={line.notes ?? ""} placeholder={t("budgetOps.notes")} className="sm:w-40" />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={updatePending}>
                {t("coa.save")}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
                {t("coa.cancel")}
              </Button>
            </div>
          </form>
          {updateState?.error && <p className="mt-2 text-sm text-destructive">{updateState.error}</p>}
        </td>
      </tr>
    );
  }

  return (
    <tr className="border-b border-border last:border-none">
      <td className="px-3 py-2">
        <span className="text-muted-foreground">{line.code}</span> {displayName}
      </td>
      <td className="px-3 py-2">{t(`accountType.${line.accountType}`)}</td>
      <td className="px-3 py-2">{formatCents(line.budgetCents)}</td>
      <td className="px-3 py-2">{formatCents(line.actualCents)}</td>
      <td className="px-3 py-2">
        <Badge style={{ backgroundColor: statusStyle.bg, color: statusStyle.fg }}>
          {statusLabel(t, line.status)}
        </Badge>
      </td>
      <td className="px-3 py-2 text-right">
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
            {t("budgetOps.edit")}
          </Button>
          <form
            action={(formData) => {
              if (confirm(t("budgetOps.confirmRemoveLine", { name: displayName }))) {
                removeFormAction(formData);
              }
            }}
          >
            <input type="hidden" name="lineId" value={line.id} />
            <Button type="submit" size="sm" variant="ghost" disabled={removePending} className="text-destructive">
              {t("budgetOps.remove")}
            </Button>
          </form>
        </div>
      </td>
    </tr>
  );
}
