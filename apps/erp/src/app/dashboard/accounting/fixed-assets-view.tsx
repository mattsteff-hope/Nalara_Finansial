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
  disposeAssetAction,
  registerAssetAction,
  runDepreciationAction,
  type FixedAssetFormState,
} from "./fixed-assets-actions";
import type { AccountOption } from "./journal-entry-form";
import { useCanApprove } from "./role-context";

export type AssetRow = {
  id: number;
  name: string;
  assetAccountCode: string;
  assetAccountName: string;
  accumulatedDepreciationAccountCode: string;
  accumulatedDepreciationAccountName: string;
  depreciationExpenseAccountCode: string;
  depreciationExpenseAccountName: string;
  acquisitionDate: string;
  acquisitionCostCents: number;
  usefulLifeMonths: number;
  salvageValueCents: number;
  status: string;
  accumulatedDepreciationCents: number;
};

const STATUS_STYLE: Record<string, string> = {
  Active: "bg-status-positive-bg text-status-positive-fg",
  FullyDepreciated: "bg-muted text-muted-foreground",
  Disposed: "bg-muted text-muted-foreground",
};

function RegisterAssetForm({ accounts }: { accounts: AccountOption[] }) {
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState<FixedAssetFormState, FormData>(registerAssetAction, undefined);
  const assetAccounts = accounts.filter((a) => a.accountType === "Asset");
  const expenseAccounts = accounts.filter((a) => a.accountType === "Expense");

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("acctOps.fixedAssets.register")}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="assetName">{t("acctOps.fixedAssets.assetName")}</Label>
          <Input id="assetName" name="name" placeholder={t("acctOps.fixedAssets.assetNamePlaceholder")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="acquisitionDate">{t("acctOps.fixedAssets.acquisitionDate")}</Label>
          <Input id="acquisitionDate" name="acquisitionDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="assetAccountId">{t("acctOps.fixedAssets.assetAccount")}</Label>
          <Select id="assetAccountId" name="assetAccountId" required defaultValue="">
            <option value="" disabled>
              {t("acctOps.common.choose")}
            </option>
            {assetAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} — {accountDisplayName(a, lang)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="accumulatedDepreciationAccountId">{t("acctOps.fixedAssets.accumulatedDepreciationAccount")}</Label>
          <Select id="accumulatedDepreciationAccountId" name="accumulatedDepreciationAccountId" required defaultValue="">
            <option value="" disabled>
              {t("acctOps.common.choose")}
            </option>
            {assetAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} — {accountDisplayName(a, lang)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="depreciationExpenseAccountId">{t("acctOps.fixedAssets.depreciationExpenseAccount")}</Label>
          <Select id="depreciationExpenseAccountId" name="depreciationExpenseAccountId" required defaultValue="">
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
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="acquisitionCost">{t("acctOps.fixedAssets.acquisitionCost")}</Label>
          <Input id="acquisitionCost" name="acquisitionCost" placeholder="0" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="salvageValue">{t("acctOps.fixedAssets.salvageValue")}</Label>
          <Input id="salvageValue" name="salvageValue" placeholder="0" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="usefulLifeMonths">{t("acctOps.fixedAssets.usefulLife")}</Label>
          <Input id="usefulLifeMonths" name="usefulLifeMonths" placeholder={t("acctOps.fixedAssets.usefulLifePlaceholder")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="offsetAccountId">{t("acctOps.fixedAssets.offsetAccount")}</Label>
          <Select id="offsetAccountId" name="offsetAccountId" required defaultValue="">
            <option value="" disabled>
              {t("acctOps.common.choose")}
            </option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} — {accountDisplayName(a, lang)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}

      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "…" : t("acctOps.fixedAssets.register")}
      </Button>
    </form>
  );
}

function RunDepreciationForm() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<FixedAssetFormState, FormData>(runDepreciationAction, undefined);
  if (!useCanApprove()) return null;
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="periodDate">{t("acctOps.fixedAssets.runDepreciationFor")}</Label>
        <Input id="periodDate" name="periodDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required className="w-48" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "…" : t("acctOps.fixedAssets.runDepreciation")}
      </Button>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function DisposeButton({ assetId }: { assetId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<FixedAssetFormState, FormData>(disposeAssetAction, undefined);
  if (!useCanApprove()) return null;
  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="assetId" value={assetId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending}>
        {pending ? "…" : t("acctOps.fixedAssets.markDisposed")}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function AssetsTable({ assets }: { assets: AssetRow[] }) {
  const { t } = useLanguage();
  if (assets.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("acctOps.fixedAssets.empty")}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
            <th className="py-1 pr-2">{t("acctOps.fixedAssets.colAsset")}</th>
            <th className="py-1 pr-2">{t("acctOps.fixedAssets.colAcquired")}</th>
            <th className="py-1 pr-2 text-right">{t("acctOps.fixedAssets.colCost")}</th>
            <th className="py-1 pr-2 text-right">{t("acctOps.fixedAssets.colAccumDepr")}</th>
            <th className="py-1 pr-2 text-right">{t("acctOps.fixedAssets.colBookValue")}</th>
            <th className="py-1 pr-2">{t("acctOps.fixedAssets.colUsefulLife")}</th>
            <th className="py-1 pr-2">{t("coa.status")}</th>
            <th className="py-1" />
          </tr>
        </thead>
        <tbody>
          {assets.map((a) => {
            const bookValue = a.acquisitionCostCents - a.accumulatedDepreciationCents;
            return (
              <tr key={a.id} className="border-b border-border/40">
                <td className="py-1.5 pr-2">
                  <div className="font-medium">{a.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {a.assetAccountCode} · {t("acctOps.fixedAssets.accumShort")}: {a.accumulatedDepreciationAccountCode} · {t("acctOps.fixedAssets.expShort")}: {a.depreciationExpenseAccountCode}
                  </div>
                </td>
                <td className="py-1.5 pr-2 text-muted-foreground">{a.acquisitionDate}</td>
                <td className="py-1.5 pr-2 text-right">{formatCents(a.acquisitionCostCents)}</td>
                <td className="py-1.5 pr-2 text-right">{formatCents(a.accumulatedDepreciationCents)}</td>
                <td className="py-1.5 pr-2 text-right font-medium">{formatCents(bookValue)}</td>
                <td className="py-1.5 pr-2 text-muted-foreground">{t("acctOps.fixedAssets.months", { count: a.usefulLifeMonths })}</td>
                <td className="py-1.5 pr-2">
                  <Badge className={STATUS_STYLE[a.status] ?? ""}>{t(`acctOps.status.${a.status}`)}</Badge>
                </td>
                <td className="py-1.5">{a.status !== "Disposed" && <DisposeButton assetId={a.id} />}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function FixedAssetsView({ accounts, assets }: { accounts: AccountOption[]; assets: AssetRow[] }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-6">
      <RegisterAssetForm accounts={accounts} />
      <RunDepreciationForm />
      <div className="rounded-lg border border-border p-4">
        <h3 className="mb-2 font-heading font-semibold">{t("acctOps.fixedAssets.registerTitle")}</h3>
        <AssetsTable assets={assets} />
      </div>
    </div>
  );
}
