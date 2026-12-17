"use client";

import { useActionState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import {
  ignoreMarketplaceSettlementAction,
  postMarketplaceSettlementAction,
  pullMarketplaceSettlementsAction,
  saveMarketplaceConnectorConfigAction,
  type MarketplaceFormState,
} from "./marketplace-actions";
import { MARKETPLACE_LABELS, type MarketplaceName } from "@/lib/marketplace-connector";
import type { AccountOption } from "./journal-entry-form";
import { useCanApprove } from "./role-context";

export type MarketplaceConnectorConfigRow = {
  marketplace: MarketplaceName;
  storeName: string | null;
  revenueAccountId: number | null;
  feeExpenseAccountId: number | null;
  depositAccountId: number | null;
  isActive: boolean;
  lastSyncedAt: string | null;
};

export type MarketplaceSettlementRow = {
  id: number;
  marketplace: MarketplaceName;
  orderReference: string;
  settlementDate: string;
  grossSalesCents: number;
  commissionFeeCents: number;
  otherFeeCents: number;
  netPayoutCents: number;
  status: string;
};

const STATUS_STYLE: Record<string, string> = {
  Pending: "bg-muted text-muted-foreground",
  Posted: "bg-status-positive-bg text-status-positive-fg",
  Ignored: "bg-destructive/10 text-destructive",
};

const MARKETPLACES: MarketplaceName[] = ["shopee", "tokopedia", "tiktok_shop"];

function ConnectorSettingsForm({
  marketplace,
  config,
  revenueAccounts,
  expenseAccounts,
  bankAccounts,
}: {
  marketplace: MarketplaceName;
  config: MarketplaceConnectorConfigRow | undefined;
  revenueAccounts: AccountOption[];
  expenseAccounts: AccountOption[];
  bankAccounts: AccountOption[];
}) {
  const { lang, t } = useLanguage();
  const canApprove = useCanApprove();
  const [state, formAction, pending] = useActionState<MarketplaceFormState, FormData>(saveMarketplaceConnectorConfigAction, undefined);

  return (
    <details className="rounded-md border border-border/60 p-3" open={!config}>
      <summary className="cursor-pointer text-sm font-medium transition-opacity hover:opacity-70">{t("acctOps.common.connectorSettings")}</summary>
      <fieldset disabled={!canApprove} className="mt-3">
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="marketplace" value={marketplace} />
          <p className="text-xs text-muted-foreground">
            {t("acctOps.common.connectorNote", { platform: MARKETPLACE_LABELS[marketplace] })}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`storeName-${marketplace}`}>{t("acctOps.common.storeName")}</Label>
              <Input id={`storeName-${marketplace}`} name="storeName" defaultValue={config?.storeName ?? ""} placeholder={t("acctOps.common.storeNamePlaceholder")} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`revenueAccountId-${marketplace}`}>{t("acctOps.common.revenueAccount")}</Label>
              <Select id={`revenueAccountId-${marketplace}`} name="revenueAccountId" defaultValue={config?.revenueAccountId ?? ""} required>
                <option value="" disabled>
                  {t("acctOps.common.choose")}
                </option>
                {revenueAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {accountDisplayName(a, lang)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`feeExpenseAccountId-${marketplace}`}>{t("acctOps.common.feeExpenseAccount")}</Label>
              <Select id={`feeExpenseAccountId-${marketplace}`} name="feeExpenseAccountId" defaultValue={config?.feeExpenseAccountId ?? ""} required>
                <option value="" disabled>
                  {t("acctOps.common.choose")}
                </option>
                {expenseAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {accountDisplayName(a, lang)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`depositAccountId-${marketplace}`}>{t("acctOps.common.depositAccount")}</Label>
              <Select id={`depositAccountId-${marketplace}`} name="depositAccountId" defaultValue={config?.depositAccountId ?? ""} required>
                <option value="" disabled>
                  {t("acctOps.common.choose")}
                </option>
                {bankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {accountDisplayName(a, lang)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isActive" defaultChecked={config?.isActive ?? true} />
            {t("acctOps.common.connectorActive")}
          </label>
          <Button type="submit" size="sm" disabled={pending} className="w-fit">
            {pending ? "…" : t("acctOps.common.saveConnectorSettings")}
          </Button>
          {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
          {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
        </form>
      </fieldset>
    </details>
  );
}

function PullSettlementsButton({ marketplace, lastSyncedAt }: { marketplace: MarketplaceName; lastSyncedAt: string | null }) {
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState<MarketplaceFormState, FormData>(pullMarketplaceSettlementsAction, undefined);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <form action={formAction}>
          <input type="hidden" name="marketplace" value={marketplace} />
          <Button type="submit" variant="outline" size="sm" disabled={pending}>
            {pending ? "…" : t("acctOps.common.pullSettlements")}
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">
          {lastSyncedAt
                ? t("acctOps.common.lastSynced", {
                    date: new Date(lastSyncedAt).toLocaleString(lang === "id" ? "id-ID" : "en-US"),
                  })
            : t("acctOps.common.neverSynced")}
        </p>
      </div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
    </div>
  );
}

function PostButton({ settlementId }: { settlementId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<MarketplaceFormState, FormData>(postMarketplaceSettlementAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="settlementId" value={settlementId} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : t("acctOps.common.post")}
      </Button>
      {state?.error && <p className="max-w-[200px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function IgnoreButton({ settlementId }: { settlementId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<MarketplaceFormState, FormData>(ignoreMarketplaceSettlementAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="settlementId" value={settlementId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : t("acctOps.common.ignore")}
      </Button>
      {state?.error && <p className="max-w-[200px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function SettlementRow({ settlement, canApprove }: { settlement: MarketplaceSettlementRow; canApprove: boolean }) {
  const { t } = useLanguage();
  return (
    <div className="grid grid-cols-1 gap-2 rounded-md border border-border/60 p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] sm:items-center">
      <div className="text-sm">
        <span className="font-medium">{settlement.orderReference}</span>
        <Badge className={`ml-2 ${STATUS_STYLE[settlement.status] ?? ""}`}>{t(`acctOps.status.${settlement.status}`)}</Badge>
        <p className="text-xs text-muted-foreground">{settlement.settlementDate}</p>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("acctOps.common.gross")} {formatCents(settlement.grossSalesCents)} · {t("acctOps.common.fees")} {formatCents(settlement.commissionFeeCents + settlement.otherFeeCents)} · {t("acctOps.common.net")}{" "}
        {formatCents(settlement.netPayoutCents)}
      </p>
      {settlement.status === "Pending" && canApprove ? (
        <div className="flex items-center gap-2">
          <PostButton settlementId={settlement.id} />
          <IgnoreButton settlementId={settlement.id} />
        </div>
      ) : (
        <span />
      )}
    </div>
  );
}

/**
 * Marketplace Sync (Tier 2) — Shopee, Tokopedia, TikTok Shop. Each
 * marketplace has its own connector config (revenue/fee/deposit
 * accounts) and its own staged settlement list; posting books one
 * balanced journal entry per settlement — see marketplace-actions.ts.
 */
export function MarketplaceView({
  accounts,
  bankAccounts,
  configs,
  settlementsByMarketplace,
}: {
  accounts: AccountOption[];
  bankAccounts: AccountOption[];
  configs: MarketplaceConnectorConfigRow[];
  settlementsByMarketplace: Record<string, MarketplaceSettlementRow[]>;
}) {
  const { t } = useLanguage();
  const canApprove = useCanApprove();
  const revenueAccounts = accounts.filter((a) => a.accountType === "Revenue");
  const expenseAccounts = accounts.filter((a) => a.accountType === "Expense");
  const configByMarketplace = new Map(configs.map((c) => [c.marketplace, c]));

  return (
    <div className="flex flex-col gap-6">
      {MARKETPLACES.map((marketplace) => {
        const config = configByMarketplace.get(marketplace);
        const settlements = settlementsByMarketplace[marketplace] ?? [];
        return (
          <div key={marketplace} className="flex flex-col gap-3 rounded-lg border border-border p-4">
            <h3 className="font-heading font-semibold">{MARKETPLACE_LABELS[marketplace]}</h3>
            <ConnectorSettingsForm marketplace={marketplace} config={config} revenueAccounts={revenueAccounts} expenseAccounts={expenseAccounts} bankAccounts={bankAccounts} />
            {config?.isActive && (
              <>
                <PullSettlementsButton marketplace={marketplace} lastSyncedAt={config.lastSyncedAt} />
                {settlements.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("acctOps.common.noSettlements")}</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {settlements.map((s) => (
                      <SettlementRow key={s.id} settlement={s} canApprove={canApprove} />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
