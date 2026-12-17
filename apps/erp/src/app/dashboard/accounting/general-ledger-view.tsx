"use client";

import { useMemo, useState } from "react";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";

// Asset and Expense accounts carry a normal debit balance; Liability,
// Equity, and Revenue carry a normal credit balance — kept as a tiny local
// copy of src/lib/ledger.ts's isDebitNormal() rather than importing that
// module here, so this client component doesn't pull the ledger/schema
// layer into the browser bundle for one boolean check.
function isDebitNormal(accountType: AccountOption["accountType"]): boolean {
  return accountType === "Asset" || accountType === "Expense";
}

export type AccountOption = {
  id: number;
  code: string;
  nameEn: string;
  nameId: string;
  accountType: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
};

export type LedgerLineRow = {
  entryId: number;
  entryDate: string;
  entryMemo: string;
  coaAccountId: number;
  debitCents: number;
  creditCents: number;
  memo: string | null;
};

const ACCOUNT_TYPE_ORDER = ["Asset", "Liability", "Equity", "Revenue", "Expense"] as const;

/** One account at a time, oldest-first with a running balance in that
 * account's own normal-balance direction — the classic "T-account" view.
 * Only Posted entries feed the ledger (see src/app/dashboard/accounting/
 * page.tsx), so this always reconciles with the Trial Balance. */
export function GeneralLedgerView({ accounts, lines }: { accounts: AccountOption[]; lines: LedgerLineRow[] }) {
  const { lang, t } = useLanguage();
  const [accountId, setAccountId] = useState<number | null>(accounts[0]?.id ?? null);

  const account = accounts.find((a) => a.id === accountId) ?? null;

  const rows = useMemo(() => {
    if (!account) return [];
    const filtered = lines
      .filter((l) => l.coaAccountId === account.id)
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.entryId - b.entryId);

    const debitNormal = isDebitNormal(account.accountType);
    let running = 0;
    return filtered.map((line) => {
      running += debitNormal ? line.debitCents - line.creditCents : line.creditCents - line.debitCents;
      return { ...line, runningCents: running };
    });
  }, [account, lines]);

  if (accounts.length === 0) {
    return (
      <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
        {t("acctCore.ledger.noAccounts")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5 sm:max-w-sm">
        <Select value={accountId ?? ""} onChange={(e) => setAccountId(Number(e.target.value))}>
          {ACCOUNT_TYPE_ORDER.map((accountType) => {
            const inType = accounts.filter((a) => a.accountType === accountType);
            if (inType.length === 0) return null;
            return (
              <optgroup key={accountType} label={t(`accountType.${accountType}`)}>
                {inType.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {accountDisplayName(a, lang)}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </Select>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
          {t("acctCore.ledger.noTransactions")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2">{t("je.table.date")}</th>
                <th className="px-3 py-2">{t("je.table.memo")}</th>
                <th className="px-3 py-2 text-right">{t("je.debit")}</th>
                <th className="px-3 py-2 text-right">{t("je.credit")}</th>
                <th className="px-3 py-2 text-right">{t("acctCore.ledger.balance")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className="border-b border-border last:border-none">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{row.entryDate}</td>
                  <td className="px-3 py-2">
                    {row.entryMemo}
                    {row.memo && <span className="ml-1 text-muted-foreground italic">— {row.memo}</span>}
                  </td>
                  <td className="px-3 py-2 text-right">{row.debitCents > 0 ? formatCents(row.debitCents) : ""}</td>
                  <td className="px-3 py-2 text-right">{row.creditCents > 0 ? formatCents(row.creditCents) : ""}</td>
                  <td className="px-3 py-2 text-right font-medium">{formatCents(row.runningCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
