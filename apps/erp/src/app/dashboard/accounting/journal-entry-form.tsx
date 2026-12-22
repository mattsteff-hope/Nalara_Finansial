"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { createJournalEntryAction, type AccountingFormState } from "./actions";

export type AccountOption = {
  id: number;
  code: string;
  nameEn: string;
  nameId: string;
  accountType: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
};

const ACCOUNT_TYPE_ORDER = ["Asset", "Liability", "Equity", "Revenue", "Expense"] as const;

type Row = { key: number; accountId: string; direction: "debit" | "credit"; amount: string; memo: string };

let rowKeySeq = 0;
function newRow(direction: "debit" | "credit" = "debit"): Row {
  rowKeySeq += 1;
  return { key: rowKeySeq, accountId: "", direction, amount: "", memo: "" };
}

/**
 * The full manual Journal Entry form — the general-purpose double-entry
 * posting screen behind Accurate/Jurnal.id/Xero-style bookkeeping.
 * Dynamic line rows via the same "parallel getAll() arrays" pattern used
 * elsewhere (see createJournalEntryAction), each row a free debit-or-
 * credit line against any Chart of Accounts account. The running
 * debit/credit totals and balance check below are a client-side
 * convenience only — the authoritative check is postJournalEntry()'s
 * server-side balance validation, see src/lib/ledger.ts.
 */
export function JournalEntryForm({ accounts }: { accounts: AccountOption[] }) {
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState<AccountingFormState, FormData>(
    createJournalEntryAction,
    undefined,
  );
  const [rows, setRows] = useState<Row[]>([newRow("debit"), newRow("credit")]);

  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const row of rows) {
      const cents = parseAmountToCents(row.amount || "0") ?? 0;
      if (cents <= 0) continue;
      if (row.direction === "debit") debit += cents;
      else credit += cents;
    }
    return { debit, credit };
  }, [rows]);

  const balanced = totals.debit > 0 && totals.debit === totals.credit;

  // React 19 resets a <form action={...}> to its uncontrolled defaults
  // after a successful action, independent of React's own re-render — for
  // this form's line rows (controlled state, not plain defaultValue) that
  // race leaves the selects showing the wrong account. Recognize the same
  // success and explicitly reset our own state to match, rather than
  // leaving it desynced from what the browser just cleared.
  const lastHandledState = useRef<AccountingFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      setRows([newRow("debit"), newRow("credit")]);
    }
  }, [state]);

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addRow() {
    setRows((prev) => [...prev, newRow()]);
  }

  function removeRow(key: number) {
    setRows((prev) => (prev.length <= 2 ? prev : prev.filter((r) => r.key !== key)));
  }

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("je.newEntry")}</h3>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="entryDate">{t("je.date")}</Label>
          <Input id="entryDate" name="entryDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="memo">{t("je.memo")}</Label>
          <Input id="memo" name="memo" placeholder={t("je.memoPlaceholder")} required />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[minmax(0,2fr)_100px_minmax(0,1fr)_minmax(0,1fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>{t("je.account")}</span>
          <span>{t("je.drCr")}</span>
          <span>{t("je.amount")}</span>
          <span>{t("je.lineMemo")}</span>
          <span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,2fr)_100px_minmax(0,1fr)_minmax(0,1fr)_32px] gap-2">
            <Select
              name="lineAccountId"
              required
              value={row.accountId}
              onChange={(e) => updateRow(row.key, { accountId: e.target.value })}
            >
              <option value="" disabled>
                {t("je.chooseAccount")}
              </option>
              {ACCOUNT_TYPE_ORDER.map((accountType) => {
                const inType = accounts.filter((a) => a.accountType === accountType);
                if (inType.length === 0) return null;
                return (
                  <optgroup key={accountType} label={t(`accountType.${accountType}`)}>
                    {inType.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.code} — {accountDisplayName(account, lang)}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </Select>
            <Select
              name="lineDirection"
              value={row.direction}
              onChange={(e) => updateRow(row.key, { direction: e.target.value as "debit" | "credit" })}
            >
              <option value="debit">{t("je.debit")}</option>
              <option value="credit">{t("je.credit")}</option>
            </Select>
            <Input
              name="lineAmount"
              placeholder="0"
              value={row.amount}
              onChange={(e) => updateRow(row.key, { amount: e.target.value })}
            />
            <Input
              name="lineMemo"
              placeholder={t("je.lineMemoPlaceholder")}
              value={row.memo}
              onChange={(e) => updateRow(row.key, { memo: e.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground transition-transform active:scale-90"
              disabled={rows.length <= 2}
              onClick={() => removeRow(row.key)}
              aria-label="Remove line"
            >
              ×
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={addRow}>
          {t("je.addLine")}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm transition-colors">
        <span>
          {t("je.debits")}: <strong>{formatCents(totals.debit)}</strong>
        </span>
        <span>
          {t("je.credits")}: <strong>{formatCents(totals.credit)}</strong>
        </span>
        <span className={`font-medium transition-colors ${balanced ? "text-emerald-600" : "text-destructive"}`}>
          {balanced ? t("je.balanced") : t("je.notBalanced")}
        </span>
      </div>

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}

      <Button type="submit" disabled={pending} className="w-fit transition-transform active:scale-[0.98]">
        {pending ? "…" : t("je.postEntry")}
      </Button>
    </form>
  );
}
