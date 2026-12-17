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
  ignoreDeliverySettlementAction,
  postDeliverySettlementAction,
  pullDeliverySettlementsAction,
  saveDeliveryProviderConfigAction,
  type DeliveryFormState,
} from "./delivery-actions";
import { DELIVERY_PLATFORM_LABELS, type DeliveryPlatformName } from "@/lib/delivery-connector";
import type { AccountOption } from "./journal-entry-form";
import { useCanApprove } from "./role-context";

export type DeliveryProviderConfigRow = {
  platform: DeliveryPlatformName;
  storeName: string | null;
  revenueAccountId: number | null;
  feeExpenseAccountId: number | null;
  depositAccountId: number | null;
  isActive: boolean;
  lastSyncedAt: string | null;
};

export type DeliverySettlementRow = {
  id: number;
  platform: DeliveryPlatformName;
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

const DELIVERY_PLATFORMS: DeliveryPlatformName[] = ["gofood", "grabfood"];

function ConnectorSettingsForm({
  platform,
  config,
  revenueAccounts,
  expenseAccounts,
  bankAccounts,
}: {
  platform: DeliveryPlatformName;
  config: DeliveryProviderConfigRow | undefined;
  revenueAccounts: AccountOption[];
  expenseAccounts: AccountOption[];
  bankAccounts: AccountOption[];
}) {
  const { lang, t } = useLanguage();
  const canApprove = useCanApprove();
  const [state, formAction, pending] = useActionState<DeliveryFormState, FormData>(saveDeliveryProviderConfigAction, undefined);

  return (
    <details className="rounded-md border border-border/60 p-3" open={!config}>
      <summary className="cursor-pointer text-sm font-medium transition-opacity hover:opacity-70">{t("acctOps.common.connectorSettings")}</summary>
      <fieldset disabled={!canApprove} className="mt-3">
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="platform" value={platform} />
          <p className="text-xs text-muted-foreground">
            {t("acctOps.common.connectorNote", { platform: DELIVERY_PLATFORM_LABELS[platform] })}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`storeName-${platform}`}>{t("acctOps.common.storeName")}</Label>
              <Input id={`storeName-${platform}`} name="storeName" defaultValue={config?.storeName ?? ""} placeholder={t("acctOps.common.storeNamePlaceholder")} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`revenueAccountId-${platform}`}>{t("acctOps.common.revenueAccount")}</Label>
              <Select id={`revenueAccountId-${platform}`} name="revenueAccountId" defaultValue={config?.revenueAccountId ?? ""} required>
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
              <Label htmlFor={`feeExpenseAccountId-${platform}`}>{t("acctOps.common.feeExpenseAccount")}</Label>
              <Select id={`feeExpenseAccountId-${platform}`} name="feeExpenseAccountId" defaultValue={config?.feeExpenseAccountId ?? ""} required>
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
              <Label htmlFor={`depositAccountId-${platform}`}>{t("acctOps.common.depositAccount")}</Label>
              <Select id={`depositAccountId-${platform}`} name="depositAccountId" defaultValue={config?.depositAccountId ?? ""} required>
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

function PullSettlementsButton({ platform, lastSyncedAt }: { platform: DeliveryPlatformName; lastSyncedAt: string | null }) {
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState<DeliveryFormState, FormData>(pullDeliverySettlementsAction, undefined);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <form action={formAction}>
          <input type="hidden" name="platform" value={platform} />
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
  const [state, formAction, pending] = useActionState<DeliveryFormState, FormData>(postDeliverySettlementAction, undefined);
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
  const [state, formAction, pending] = useActionState<DeliveryFormState, FormData>(ignoreDeliverySettlementAction, undefined);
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

function SettlementRow({ settlement, canApprove }: { settlement: DeliverySettlementRow; canApprove: boolean }) {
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
 * Delivery-platform settlement sync (Phase 28) — GoFood, GrabFood. Each
 * platform has its own connector config (revenue/fee/deposit accounts)
 * and its own staged settlement list; posting books one balanced
 * journal entry per settlement — see delivery-actions.ts. Deliberately
 * the same shape as MarketplaceView, since the accounting problem is
 * the same (reconcile a third-party payout against the books), just a
 * different kind of platform.
 */
export function DeliveryView({
  accounts,
  bankAccounts,
  configs,
  settlementsByPlatform,
}: {
  accounts: AccountOption[];
  bankAccounts: AccountOption[];
  configs: DeliveryProviderConfigRow[];
  settlementsByPlatform: Record<string, DeliverySettlementRow[]>;
}) {
  const { t } = useLanguage();
  const canApprove = useCanApprove();
  const revenueAccounts = accounts.filter((a) => a.accountType === "Revenue");
  const expenseAccounts = accounts.filter((a) => a.accountType === "Expense");
  const configByPlatform = new Map(configs.map((c) => [c.platform, c]));

  return (
    <div className="flex flex-col gap-6">
      {DELIVERY_PLATFORMS.map((platform) => {
        const config = configByPlatform.get(platform);
        const settlements = settlementsByPlatform[platform] ?? [];
        return (
          <div key={platform} className="flex flex-col gap-3 rounded-lg border border-border p-4">
            <h3 className="font-heading font-semibold">{DELIVERY_PLATFORM_LABELS[platform]}</h3>
            <ConnectorSettingsForm platform={platform} config={config} revenueAccounts={revenueAccounts} expenseAccounts={expenseAccounts} bankAccounts={bankAccounts} />
            {config?.isActive && (
              <>
                <PullSettlementsButton platform={platform} lastSyncedAt={config.lastSyncedAt} />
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
