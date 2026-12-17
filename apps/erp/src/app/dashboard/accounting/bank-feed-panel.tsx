"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import {
  confirmBankFeedMatchesAction,
  pullBankFeedTransactionsAction,
  saveBankFeedConfigAction,
  type BankFeedFormState,
} from "./bank-feed-actions";
import type { AccountOption } from "./journal-entry-form";
import type { UnclearedLineRow } from "./reconciliation-view";
import { useCanApprove } from "./role-context";

export type BankFeedConfigRow = {
  coaAccountId: number;
  provider: string;
  bankName: string | null;
  accountNumberMasked: string | null;
  isActive: boolean;
  lastSyncedAt: string | null;
};

export type BankFeedTransactionRow = {
  id: number;
  transactionDate: string;
  description: string;
  amountCents: number; // signed, same convention as UnclearedLineRow
};

type ResolveRow = {
  id: number;
  transactionDate: string;
  description: string;
  amountCents: number;
  action: "skip" | "match" | "new" | "ignore";
  matchedLineId: string;
  offsetAccountId: string;
};

/**
 * Live bank feeds (Tier 2) — a second front door onto the same
 * uncleared-lines matching flow the CSV-paste reconciliation above uses.
 * "Pull feed" stages new bank_feed_transactions rows (mock provider —
 * see src/lib/bank-feed-provider.ts); the review table below proposes
 * matches client-side exactly like the CSV flow, and the server
 * re-verifies everything before clearing any ledger line — see
 * bank-feed-actions.ts.
 */
export function BankFeedPanel({
  bankAccounts,
  allAccounts,
  unclearedLinesByAccount,
  configs,
  transactionsByAccount,
}: {
  bankAccounts: AccountOption[];
  allAccounts: AccountOption[];
  unclearedLinesByAccount: Record<number, UnclearedLineRow[]>;
  configs: BankFeedConfigRow[];
  transactionsByAccount: Record<number, BankFeedTransactionRow[]>;
}) {
  const { lang, t, tCount } = useLanguage();
  const canApprove = useCanApprove();
  const [accountId, setAccountId] = useState<string>(bankAccounts[0] ? String(bankAccounts[0].id) : "");

  const configByAccount = useMemo(() => new Map(configs.map((c) => [c.coaAccountId, c])), [configs]);
  const config = configByAccount.get(Number(accountId));
  const unclearedLines = useMemo(() => unclearedLinesByAccount[Number(accountId)] ?? [], [unclearedLinesByAccount, accountId]);
  const feedTransactions = useMemo(() => transactionsByAccount[Number(accountId)] ?? [], [transactionsByAccount, accountId]);

  const [settingsState, settingsAction, settingsPending] = useActionState<BankFeedFormState, FormData>(saveBankFeedConfigAction, undefined);
  const [pullState, pullAction, pullPending] = useActionState<BankFeedFormState, FormData>(pullBankFeedTransactionsAction, undefined);
  const [confirmState, confirmAction, confirmPending] = useActionState<BankFeedFormState, FormData>(confirmBankFeedMatchesAction, undefined);

  const [rows, setRows] = useState<ResolveRow[]>([]);
  const proposedForAccount = useRef<string>("");

  useEffect(() => {
    // Re-propose matches whenever the selected account's staged
    // transaction list changes (after a pull, or after a previous
    // confirm removed the resolved rows) — not on every render.
    const key = `${accountId}:${feedTransactions.map((t) => t.id).join(",")}`;
    if (proposedForAccount.current === key) return;
    proposedForAccount.current = key;

    const usedLineIds = new Set<number>();
    const proposed: ResolveRow[] = feedTransactions.map((t) => {
      let best: UnclearedLineRow | null = null;
      let bestDiff = Infinity;
      for (const candidate of unclearedLines) {
        if (usedLineIds.has(candidate.id)) continue;
        if (candidate.amountCents !== t.amountCents) continue;
        const diff = Math.abs(new Date(candidate.entryDate).getTime() - new Date(t.transactionDate).getTime());
        if (diff < bestDiff) {
          best = candidate;
          bestDiff = diff;
        }
      }
      if (best) usedLineIds.add(best.id);
      return {
        id: t.id,
        transactionDate: t.transactionDate,
        description: t.description,
        amountCents: t.amountCents,
        action: best ? "match" : "skip",
        matchedLineId: best ? String(best.id) : "",
        offsetAccountId: "",
      };
    });
    setRows(proposed);
  }, [accountId, feedTransactions, unclearedLines]);

  function updateRow(id: number, patch: Partial<ResolveRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  const resolutions = rows
    .filter((r) => r.action !== "skip")
    .map((r) => ({
      feedTransactionId: r.id,
      action: r.action,
      matchedLineId: r.action === "match" && r.matchedLineId ? Number(r.matchedLineId) : undefined,
      offsetAccountId: r.action === "new" && r.offsetAccountId ? Number(r.offsetAccountId) : undefined,
    }))
    .filter((r) => r.action === "ignore" || (r.action === "match" && r.matchedLineId) || (r.action === "new" && r.offsetAccountId));

  const offsetAccounts = allAccounts.filter((a) => String(a.id) !== accountId);

  if (bankAccounts.length === 0) return null;

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("acctOps.bankFeed.title")}</h3>

      <div className="flex flex-col gap-1.5 sm:w-64">
        <Label htmlFor="feedAccount">{t("coa.account")}</Label>
        <Select id="feedAccount" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {bankAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.code} — {accountDisplayName(a, lang)}
            </option>
          ))}
        </Select>
      </div>

      <details className="rounded-md border border-border/60 p-3" open={!config}>
        <summary className="cursor-pointer text-sm font-medium transition-opacity hover:opacity-70">{t("acctOps.bankFeed.settingsHeading")}</summary>
        <fieldset disabled={!canApprove} className="mt-3">
          <form action={settingsAction} className="flex flex-col gap-3">
            <input type="hidden" name="coaAccountId" value={accountId} />
            <p className="text-xs text-muted-foreground">
              {t("acctOps.bankFeed.providerNote")}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="feedProvider">{t("acctOps.common.provider")}</Label>
                <Select id="feedProvider" name="provider" defaultValue={config?.provider ?? "mock"}>
                  <option value="mock">{t("acctOps.bankFeed.provider.mock")}</option>
                  <option value="brick">{t("acctOps.bankFeed.provider.brick")}</option>
                  <option value="moota">{t("acctOps.bankFeed.provider.moota")}</option>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="feedBankName">{t("acctOps.bankFeed.bankName")}</Label>
                <Input id="feedBankName" name="bankName" defaultValue={config?.bankName ?? ""} placeholder={t("acctOps.bankFeed.bankNamePlaceholder")} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="feedAccountNumber">{t("acctOps.bankFeed.accountNumber")}</Label>
                <Input id="feedAccountNumber" name="accountNumberMasked" defaultValue={config?.accountNumberMasked ?? ""} placeholder="••••1234" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="isActive" defaultChecked={config?.isActive ?? true} />
              {t("acctOps.bankFeed.active")}
            </label>
            <Button type="submit" size="sm" disabled={settingsPending} className="w-fit">
              {settingsPending ? "…" : t("acctOps.bankFeed.save")}
            </Button>
            {settingsState?.error && <p className="text-sm text-destructive">{settingsState.error}</p>}
            {settingsState?.success && <p className="text-sm text-status-positive-fg">{settingsState.success}</p>}
          </form>
        </fieldset>
      </details>

      {config?.isActive && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <form action={pullAction}>
              <input type="hidden" name="coaAccountId" value={accountId} />
              <Button type="submit" variant="outline" size="sm" disabled={pullPending}>
                {pullPending ? "…" : t("acctOps.bankFeed.pull")}
              </Button>
            </form>
            <p className="text-xs text-muted-foreground">
              {config.lastSyncedAt
                        ? t("acctOps.common.lastSynced", {
                            date: new Date(config.lastSyncedAt).toLocaleString(lang === "id" ? "id-ID" : "en-US"),
                          })
                : t("acctOps.common.neverSynced")}
            </p>
          </div>
          {pullState?.error && <p className="text-sm text-destructive">{pullState.error}</p>}
          {pullState?.success && <p className="text-sm text-status-positive-fg">{pullState.success}</p>}

          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("acctOps.bankFeed.empty")}</p>
          ) : (
            <form action={confirmAction} className="flex flex-col gap-3">
              <input type="hidden" name="coaAccountId" value={accountId} />
              <input type="hidden" name="resolutions" value={JSON.stringify(resolutions)} />
              <p className="text-xs text-muted-foreground">
                {tCount("acctOps.bankFeed.unmatched", feedTransactions.length)}
              </p>
              <div className="flex flex-col gap-2">
                {rows.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 gap-2 rounded-md border border-border/60 p-2 sm:grid-cols-[minmax(0,1fr)_120px_minmax(0,1.6fr)] sm:items-center"
                  >
                    <div className="text-sm">
                      <span className="font-medium">{row.transactionDate}</span> — {row.description}
                    </div>
                    <div className="text-right text-sm font-medium">{formatCents(row.amountCents)}</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Select value={row.action} onChange={(e) => updateRow(row.id, { action: e.target.value as ResolveRow["action"] })} className="w-auto">
                        <option value="skip">{t("acctOps.common.actionSkipForNow")}</option>
                        <option value="match">{t("acctOps.common.actionMatchExisting")}</option>
                        <option value="new">{t("acctOps.common.actionCreateNew")}</option>
                        <option value="ignore">{t("acctOps.common.actionIgnore")}</option>
                      </Select>
                      {row.action === "match" && (
                        <Select value={row.matchedLineId} onChange={(e) => updateRow(row.id, { matchedLineId: e.target.value })} className="w-auto">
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
                        <Select value={row.offsetAccountId} onChange={(e) => updateRow(row.id, { offsetAccountId: e.target.value })} className="w-auto">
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

              {canApprove ? (
                <Button type="submit" disabled={confirmPending || resolutions.length === 0} className="w-fit">
                  {confirmPending ? "…" : t("acctOps.bankFeed.confirm")}
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">{t("acctOps.bankFeed.confirmRequires")}</p>
              )}
              {confirmState?.error && <p className="text-sm text-destructive">{confirmState.error}</p>}
              {confirmState?.success && <p className="text-sm text-status-positive-fg">{confirmState.success}</p>}
            </form>
          )}
        </>
      )}
    </div>
  );
}
