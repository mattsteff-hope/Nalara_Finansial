"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { Textarea } from "@nalara/ui/components/ui/textarea";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { confirmReconciliationAction, type ReconciliationFormState } from "./reconciliation-actions";
import type { AccountOption } from "./journal-entry-form";
import { useCanApprove } from "./role-context";
import { BankFeedPanel, type BankFeedConfigRow, type BankFeedTransactionRow } from "./bank-feed-panel";

export type UnclearedLineRow = {
  id: number;
  entryDate: string;
  memo: string;
  amountCents: number; // signed: positive = debit to the bank account (money in), negative = credit (money out)
};

export type ReconciliationHistoryRow = {
  id: number;
  accountCode: string;
  accountName: string;
  statementDate: string;
  statementEndingBalanceCents: number;
  clearedCount: number;
};

type StatementRow = {
  key: number;
  date: string;
  description: string;
  amountCents: number;
  action: "none" | "match" | "new";
  matchedLineId: string; // journal_entry_lines.id as string, when action === "match"
  offsetAccountId: string; // when action === "new"
};

let rowKeySeq = 0;

/**
 * Bank Reconciliation (Phase 11) — upload/paste a bank statement CSV,
 * propose matches against this account's uncleared journal_entry_lines by
 * date+amount (client-side, same "propose then confirm" shape as the
 * budget CSV import), let the user review/override each proposal or turn
 * an unmatched row into a brand-new journal entry, then confirm. The
 * server re-verifies every match before marking anything cleared — see
 * reconciliation-actions.ts.
 */
export function ReconciliationView({
  bankAccounts,
  allAccounts,
  unclearedLinesByAccount,
  history,
  bankFeedConfigs,
  bankFeedTransactionsByAccount,
}: {
  bankAccounts: AccountOption[];
  allAccounts: AccountOption[];
  unclearedLinesByAccount: Record<number, UnclearedLineRow[]>;
  history: ReconciliationHistoryRow[];
  bankFeedConfigs: BankFeedConfigRow[];
  bankFeedTransactionsByAccount: Record<number, BankFeedTransactionRow[]>;
}) {
  const { lang, t, tCount } = useLanguage();
  const canApprove = useCanApprove();
  const [accountId, setAccountId] = useState<string>(bankAccounts[0] ? String(bankAccounts[0].id) : "");
  const [statementDate, setStatementDate] = useState(new Date().toISOString().slice(0, 10));
  const [statementEndingBalance, setStatementEndingBalance] = useState("");
  const [csvText, setCsvText] = useState("");
  const [rows, setRows] = useState<StatementRow[]>([]);

  const [state, formAction, pending] = useActionState<ReconciliationFormState, FormData>(
    confirmReconciliationAction,
    undefined,
  );

  const lastHandledState = useRef<ReconciliationFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      setRows([]);
      setCsvText("");
      setStatementEndingBalance("");
    }
  }, [state]);

  const unclearedLines = unclearedLinesByAccount[Number(accountId)] ?? [];

  function parseCsv() {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: StatementRow[] = [];
    const usedLineIds = new Set<number>();

    for (const line of lines) {
      const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      if (cols.length < 3) continue;
      const [rawDate, rawDescription, rawAmount] = cols;
      // Skip an obvious header row.
      if (/^date$/i.test(rawDate) || !/^-?\d/.test(rawAmount.replace(/[^0-9.-]/g, "") || "x")) {
        if (!/^\d{4}-\d{2}-\d{2}/.test(rawDate)) continue;
      }
      const amountCents = parseAmountToCents(rawAmount);
      const date = /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : "";
      if (amountCents === null || amountCents === 0 || !date) continue;

      // Propose the closest-by-date uncleared line with the exact same
      // signed amount, that hasn't already been claimed by an earlier row.
      let best: UnclearedLineRow | null = null;
      let bestDiff = Infinity;
      for (const candidate of unclearedLines) {
        if (usedLineIds.has(candidate.id)) continue;
        if (candidate.amountCents !== amountCents) continue;
        const diff = Math.abs(new Date(candidate.entryDate).getTime() - new Date(date).getTime());
        if (diff < bestDiff) {
          best = candidate;
          bestDiff = diff;
        }
      }
      if (best) usedLineIds.add(best.id);

      rowKeySeq += 1;
      parsed.push({
        key: rowKeySeq,
        date,
        description: rawDescription || t("acctOps.recon.defaultDescription"),
        amountCents,
        action: best ? "match" : "none",
        matchedLineId: best ? String(best.id) : "",
        offsetAccountId: "",
      });
    }
    setRows(parsed);
  }

  function updateRow(key: number, patch: Partial<StatementRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  const clearedCents = useMemo(
    () => rows.filter((r) => r.action === "match" || r.action === "new").reduce((sum, r) => sum + r.amountCents, 0),
    [rows],
  );

  const newEntriesPayload = JSON.stringify(
    rows
      .filter((r) => r.action === "new" && r.offsetAccountId)
      .map((r) => ({
        date: r.date,
        description: r.description,
        amountCents: r.amountCents,
        offsetAccountId: Number(r.offsetAccountId),
      })),
  );
  const matchedIds = rows.filter((r) => r.action === "match" && r.matchedLineId).map((r) => r.matchedLineId);

  const offsetAccounts = allAccounts.filter((a) => String(a.id) !== accountId);

  return (
    <div className="flex flex-col gap-6">
      <BankFeedPanel
        bankAccounts={bankAccounts}
        allAccounts={allAccounts}
        unclearedLinesByAccount={unclearedLinesByAccount}
        configs={bankFeedConfigs}
        transactionsByAccount={bankFeedTransactionsByAccount}
      />

      <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
        <h3 className="font-heading font-semibold">{t("acctOps.recon.heading")}</h3>

        {bankAccounts.length === 0 ? (
          <p className="text-sm text-destructive">
            {t("acctOps.recon.noBankAccounts")}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reconAccount">{t("coa.account")}</Label>
                <Select
                  id="reconAccount"
                  value={accountId}
                  onChange={(e) => {
                    setAccountId(e.target.value);
                    setRows([]);
                  }}
                >
                  {bankAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {accountDisplayName(a, lang)}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="statementDate">{t("acctOps.recon.statementDate")}</Label>
                <Input
                  id="statementDate"
                  type="date"
                  value={statementDate}
                  onChange={(e) => setStatementDate(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="statementEndingBalance">{t("acctOps.recon.statementEndingBalance")}</Label>
                <Input
                  id="statementEndingBalance"
                  placeholder="0"
                  value={statementEndingBalance}
                  onChange={(e) => setStatementEndingBalance(e.target.value)}
                  required
                />
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              {tCount("acctOps.recon.uncleared", unclearedLines.length)}
            </p>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="csvText">{t("acctOps.recon.csvLabel")}</Label>
              <Textarea
                id="csvText"
                rows={6}
                placeholder={t("acctOps.recon.csvPlaceholder")}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {t("acctOps.recon.csvHint")}
              </p>
              <Button type="button" variant="outline" size="sm" className="w-fit" onClick={parseCsv} disabled={!csvText.trim()}>
                {t("acctOps.recon.propose")}
              </Button>
            </div>
          </>
        )}
      </div>

      {rows.length > 0 && (
        <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
          <input type="hidden" name="coaAccountId" value={accountId} />
          <input type="hidden" name="statementDate" value={statementDate} />
          <input type="hidden" name="statementEndingBalance" value={statementEndingBalance} />
          <input type="hidden" name="newEntries" value={newEntriesPayload} />
          {matchedIds.map((id) => (
            <input key={id} type="hidden" name="matchedLineId" value={id} />
          ))}

          <h3 className="font-heading font-semibold">{t("acctOps.recon.reviewHeading")}</h3>
          <div className="flex flex-col gap-2">
            {rows.map((row) => (
              <div key={row.key} className="grid grid-cols-1 gap-2 rounded-md border border-border/60 p-2 sm:grid-cols-[minmax(0,1fr)_120px_minmax(0,1.6fr)] sm:items-center">
                <div className="text-sm">
                  <span className="font-medium">{row.date}</span> — {row.description}
                </div>
                <div className="text-right text-sm font-medium">{formatCents(row.amountCents)}</div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={row.action}
                    onChange={(e) => updateRow(row.key, { action: e.target.value as StatementRow["action"] })}
                    className="w-auto"
                  >
                    <option value="none">{t("acctOps.common.actionSkip")}</option>
                    <option value="match">{t("acctOps.common.actionMatchExisting")}</option>
                    <option value="new">{t("acctOps.common.actionCreateNew")}</option>
                  </Select>
                  {row.action === "match" && (
                    <Select
                      value={row.matchedLineId}
                      onChange={(e) => updateRow(row.key, { matchedLineId: e.target.value })}
                      className="w-auto"
                    >
                      <option value="" disabled>
                        {t("acctOps.common.chooseTransaction")}
                      </option>
                      {unclearedLines
                        .filter((l) => l.amountCents === row.amountCents)
                        .map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.entryDate} · {l.memo} · {formatCents(l.amountCents)}
                          </option>
                        ))}
                    </Select>
                  )}
                  {row.action === "new" && (
                    <Select
                      value={row.offsetAccountId}
                      onChange={(e) => updateRow(row.key, { offsetAccountId: e.target.value })}
                      className="w-auto"
                    >
                      <option value="" disabled>
                        {t("acctOps.common.offsetAccount")}
                      </option>
                      {offsetAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {accountDisplayName(a, lang)}
                        </option>
                      ))}
                    </Select>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm">
            <span>
              {t("acctOps.recon.clearedSession")}: <strong>{formatCents(clearedCents)}</strong>
            </span>
            {statementEndingBalance && (
              <span>
                {t("acctOps.recon.statementEndingBalance")}: <strong>{formatCents(parseAmountToCents(statementEndingBalance) ?? 0)}</strong>
              </span>
            )}
          </div>

          {canApprove ? (
            <Button type="submit" disabled={pending} className="w-fit">
              {pending ? "…" : t("acctOps.recon.confirm")}
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">{t("acctOps.recon.confirmRequires")}</p>
          )}
        </form>
      )}

      {/* Deliberately rendered outside the rows-gated review form above:
          a successful confirm clears `rows` (so the review UI collapses
          back to the empty state), which would otherwise unmount this
          message in the same instant it appears. */}
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}

      {history.length > 0 && (
        <div className="rounded-lg border border-border p-4">
          <h3 className="mb-2 font-heading font-semibold">{t("acctOps.recon.history")}</h3>
          <div className="flex flex-col gap-1">
            {history.map((h) => (
              <p key={h.id} className="text-xs text-muted-foreground">
                {t("acctOps.recon.historyLine", {
                  date: h.statementDate,
                  code: h.accountCode,
                  name: h.accountName,
                  amount: formatCents(h.statementEndingBalanceCents),
                  cleared: h.clearedCount,
                })}
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
