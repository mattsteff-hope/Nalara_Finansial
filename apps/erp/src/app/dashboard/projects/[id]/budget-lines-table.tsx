"use client";

import { useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Select } from "@nalara/ui/components/ui/select";
import { formatCents } from "@nalara/accounting-core";
import { useLanguage } from "@nalara/i18n";
import { LINE_STATUS_STYLES } from "@/lib/colors";
import { removeBudgetLineAction, updateBudgetLineAction, type BudgetLineFormState } from "./actions";

export type BudgetLineRowData = {
  id: number;
  item: string;
  category: "Direct" | "Indirect" | "Contingency";
  budgetCents: number;
  actualCents: number;
  notes: string | null;
  status: string;
  isAutoContingency: boolean;
};

const STATUS_KEYS: Record<string, string> = {
  Pending: "projectAdmin.lineStatus.Pending",
  Review: "projectAdmin.lineStatus.Review",
  Approved: "projectAdmin.lineStatus.Approved",
  Rejected: "projectAdmin.lineStatus.Rejected",
};

export function BudgetLinesTable({
  projectId,
  lines,
  currency,
}: {
  projectId: number;
  lines: BudgetLineRowData[];
  currency: string;
}) {
  const { t } = useLanguage();

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
            <th className="px-3 py-2">{t("projectAdmin.lines.item")}</th>
            <th className="px-3 py-2">{t("coa.category")}</th>
            <th className="px-3 py-2">{t("coa.budget")}</th>
            <th className="px-3 py-2">{t("coa.actual")}</th>
            <th className="px-3 py-2">{t("coa.status")}</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <BudgetLineRow key={line.id} projectId={projectId} line={line} currency={currency} />
          ))}
          {lines.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-6 text-center text-sm text-muted-foreground">
                {t("projectAdmin.lines.empty")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function BudgetLineRow({
  projectId,
  line,
  currency,
}: {
  projectId: number;
  line: BudgetLineRowData;
  currency: string;
}) {
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [updateState, updateFormAction, updatePending] = useActionState<BudgetLineFormState, FormData>(
    updateBudgetLineAction,
    undefined,
  );
  const [, removeFormAction, removePending] = useActionState<BudgetLineFormState, FormData>(
    removeBudgetLineAction,
    undefined,
  );

  const statusStyle = LINE_STATUS_STYLES[line.status] ?? LINE_STATUS_STYLES.Pending;
  const statusKey = STATUS_KEYS[line.status];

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
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="lineId" value={line.id} />
            <Input name="item" defaultValue={line.item} className="sm:flex-1" required />
            <Input name="budget" defaultValue={(line.budgetCents / 100).toString()} className="sm:w-32" required />
            <Select name="status" defaultValue={line.status} className="sm:w-32">
              <option value="Pending">{t("projectAdmin.lineStatus.Pending")}</option>
              <option value="Review">{t("projectAdmin.lineStatus.Review")}</option>
              <option value="Approved">{t("projectAdmin.lineStatus.Approved")}</option>
              <option value="Rejected">{t("projectAdmin.lineStatus.Rejected")}</option>
            </Select>
            <Input
              name="notes"
              defaultValue={line.notes ?? ""}
              placeholder={t("projectAdmin.common.notes")}
              className="sm:w-40"
            />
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
        {line.item}
        {line.isAutoContingency && (
          <span className="ml-2 text-xs text-muted-foreground">{t("projectAdmin.lines.auto")}</span>
        )}
      </td>
      <td className="px-3 py-2">{t(`projectAdmin.category.${line.category}`)}</td>
      <td className="px-3 py-2">{formatCents(line.budgetCents, currency)}</td>
      <td className="px-3 py-2">{formatCents(line.actualCents, currency)}</td>
      <td className="px-3 py-2">
        <Badge style={{ backgroundColor: statusStyle.bg, color: statusStyle.fg }}>
          {statusKey ? t(statusKey) : line.status}
        </Badge>
      </td>
      <td className="px-3 py-2 text-right">
        {!line.isAutoContingency && (
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
              {t("projectAdmin.common.edit")}
            </Button>
            <form
              action={(formData) => {
                if (confirm(t("projectAdmin.lines.confirmRemove", { item: line.item }))) {
                  removeFormAction(formData);
                }
              }}
            >
              <input type="hidden" name="projectId" value={projectId} />
              <input type="hidden" name="lineId" value={line.id} />
              <Button type="submit" size="sm" variant="ghost" disabled={removePending} className="text-destructive">
                {t("projectAdmin.common.remove")}
              </Button>
            </form>
          </div>
        )}
      </td>
    </tr>
  );
}
