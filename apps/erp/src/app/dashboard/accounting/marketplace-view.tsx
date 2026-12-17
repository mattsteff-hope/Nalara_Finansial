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
  const { lang } = useLanguage();
  const canApprove = useCanApprove();
  const [state, formAction, pending] = useActionState<MarketplaceFormState, FormData>(saveMarketplaceConnectorConfigAction, undefined);

  return (
    <details className="rounded-md border border-border/60 p-3" open={!config}>
      <summary className="cursor-pointer text-sm font-medium transition-opacity hover:opacity-70">Connector settings</summary>
      <fieldset disabled={!canApprove} className="mt-3">
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="marketplace" value={marketplace} />
          <p className="text-xs text-muted-foreground">
            Provider-agnostic by design — only the sandbox &quot;Mock&quot; connector is wired up today, generating realistic simulated settlements so
            the pull → review → post flow works end-to-end without live {MARKETPLACE_LABELS[marketplace]} API credentials.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`storeName-${marketplace}`}>Store name (optional)</Label>
              <Input id={`storeName-${marketplace}`} name="storeName" defaultValue={config?.storeName ?? ""} placeholder="e.g. Toko Hopemity" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`revenueAccountId-${marketplace}`}>Revenue account</Label>
              <Select id={`revenueAccountId-${marketplace}`} name="revenueAccountId" defaultValue={config?.revenueAccountId ?? ""} required>
                <option value="" disabled>
                  Choose…
                </option>
                {revenueAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {accountDisplayName(a, lang)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`feeExpenseAccountId-${marketplace}`}>Platform-fee expense account</Label>
              <Select id={`feeExpenseAccountId-${marketplace}`} name="feeExpenseAccountId" defaultValue={config?.feeExpenseAccountId ?? ""} required>
                <option value="" disabled>
                  Choose…
                </option>
                {expenseAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {accountDisplayName(a, lang)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`depositAccountId-${marketplace}`}>Deposit account</Label>
              <Select id={`depositAccountId-${marketplace}`} name="depositAccountId" defaultValue={config?.depositAccountId ?? ""} required>
                <option value="" disabled>
                  Choose…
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
            Connector active
          </label>
          <Button type="submit" size="sm" disabled={pending} className="w-fit">
            {pending ? "…" : "Save connector settings"}
          </Button>
          {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
          {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
        </form>
      </fieldset>
    </details>
  );
}

function PullSettlementsButton({ marketplace, lastSyncedAt }: { marketplace: MarketplaceName; lastSyncedAt: string | null }) {
  const [state, formAction, pending] = useActionState<MarketplaceFormState, FormData>(pullMarketplaceSettlementsAction, undefined);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <form action={formAction}>
          <input type="hidden" name="marketplace" value={marketplace} />
          <Button type="submit" variant="outline" size="sm" disabled={pending}>
            {pending ? "…" : "Pull settlements"}
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">{lastSyncedAt ? `Last synced ${new Date(lastSyncedAt).toLocaleString("id-ID")}` : "Never synced yet."}</p>
      </div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
    </div>
  );
}

function PostButton({ settlementId }: { settlementId: number }) {
  const [state, formAction, pending] = useActionState<MarketplaceFormState, FormData>(postMarketplaceSettlementAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="settlementId" value={settlementId} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : "Post"}
      </Button>
      {state?.error && <p className="max-w-[200px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function IgnoreButton({ settlementId }: { settlementId: number }) {
  const [state, formAction, pending] = useActionState<MarketplaceFormState, FormData>(ignoreMarketplaceSettlementAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="settlementId" value={settlementId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : "Ignore"}
      </Button>
      {state?.error && <p className="max-w-[200px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function SettlementRow({ settlement, canApprove }: { settlement: MarketplaceSettlementRow; canApprove: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-2 rounded-md border border-border/60 p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] sm:items-center">
      <div className="text-sm">
        <span className="font-medium">{settlement.orderReference}</span>
        <Badge className={`ml-2 ${STATUS_STYLE[settlement.status] ?? ""}`}>{settlement.status}</Badge>
        <p className="text-xs text-muted-foreground">{settlement.settlementDate}</p>
      </div>
      <p className="text-xs text-muted-foreground">
        Gross {formatCents(settlement.grossSalesCents)} · Fees {formatCents(settlement.commissionFeeCents + settlement.otherFeeCents)} · Net{" "}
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
                  <p className="text-sm text-muted-foreground">No settlements yet.</p>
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
