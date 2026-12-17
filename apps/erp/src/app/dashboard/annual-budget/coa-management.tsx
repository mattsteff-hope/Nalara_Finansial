"use client";

import { Fragment, useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import {
  createCoaAccountAction,
  moveCoaAccountAction,
  toggleCoaAccountActiveAction,
  updateCoaAccountAction,
  type CompanyBudgetLineFormState,
} from "./actions";

export type CoaManagementRow = {
  id: number;
  code: string;
  nameEn: string;
  nameId: string;
  accountType: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
  category: string;
  isActive: boolean;
};

const ACCOUNT_TYPE_ORDER = ["Asset", "Liability", "Equity", "Revenue", "Expense"] as const;

export function CoaManagement({ accounts, canManage }: { accounts: CoaManagementRow[]; canManage: boolean }) {
  const { t } = useLanguage();
  const [showAddForm, setShowAddForm] = useState(false);

  const byType = ACCOUNT_TYPE_ORDER.map((accountType) => ({
    accountType,
    rows: accounts.filter((a) => a.accountType === accountType),
  })).filter((group) => group.rows.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">{t("coa.manageIntro")}</p>

      {byType.map((group) => (
        <div key={group.accountType} className="flex flex-col gap-2 rounded-lg border border-border p-4">
          <h3 className="font-heading font-semibold">{t(`accountType.${group.accountType}`)}</h3>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2">{t("coa.code")}</th>
                  <th className="px-3 py-2">{t("coa.nameEnLabel")}</th>
                  <th className="px-3 py-2">{t("coa.nameIdLabel")}</th>
                  <th className="px-3 py-2">{t("coa.category")}</th>
                  <th className="px-3 py-2">{t("coa.status")}</th>
                  {canManage && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody>
                {group.rows.map((account, index) => (
                  <CoaAccountRow
                    key={account.id}
                    account={account}
                    isFirst={index === 0}
                    isLast={index === group.rows.length - 1}
                    canManage={canManage}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {accounts.length === 0 && <p className="text-sm text-muted-foreground">{t("coa.empty")}</p>}

      {canManage && (
        <div className="rounded-lg border border-border p-4">
          {showAddForm ? (
            <AddAccountForm onDone={() => setShowAddForm(false)} />
          ) : (
            <Button type="button" onClick={() => setShowAddForm(true)}>
              {t("coa.addAccount")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function CoaAccountRow({
  account,
  isFirst,
  isLast,
  canManage,
}: {
  account: CoaManagementRow;
  isFirst: boolean;
  isLast: boolean;
  canManage: boolean;
}) {
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [toggleState, toggleAction, togglePending] = useActionState<CompanyBudgetLineFormState, FormData>(
    toggleCoaAccountActiveAction,
    undefined,
  );
  const [, moveAction, movePending] = useActionState<CompanyBudgetLineFormState, FormData>(
    moveCoaAccountAction,
    undefined,
  );

  if (editing) {
    return (
      <tr className="border-b border-border last:border-none">
        <td colSpan={6} className="px-3 py-3">
          <EditAccountForm account={account} onDone={() => setEditing(false)} />
        </td>
      </tr>
    );
  }

  return (
    <Fragment>
      <tr className="border-b border-border last:border-none">
        <td className="px-3 py-2 text-muted-foreground">{account.code}</td>
        <td className="px-3 py-2">{account.nameEn}</td>
        <td className="px-3 py-2">{account.nameId}</td>
        <td className="px-3 py-2 text-muted-foreground">{account.category}</td>
        <td className="px-3 py-2">
          <Badge
            className={account.isActive ? "bg-status-positive-bg text-status-positive-fg" : "bg-muted text-muted-foreground"}
          >
            {account.isActive ? t("coa.active") : t("coa.inactive")}
          </Badge>
        </td>
        {canManage && (
          <td className="px-3 py-2">
            <div className="flex items-center justify-end gap-1">
              <form action={moveAction}>
                <input type="hidden" name="accountId" value={account.id} />
                <input type="hidden" name="direction" value="up" />
                <Button type="submit" size="sm" variant="ghost" disabled={isFirst || movePending} title={t("coa.moveUp")}>
                  ↑
                </Button>
              </form>
              <form action={moveAction}>
                <input type="hidden" name="accountId" value={account.id} />
                <input type="hidden" name="direction" value="down" />
                <Button type="submit" size="sm" variant="ghost" disabled={isLast || movePending} title={t("coa.moveDown")}>
                  ↓
                </Button>
              </form>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
                {t("coa.editAccount")}
              </Button>
              <form action={toggleAction}>
                <input type="hidden" name="accountId" value={account.id} />
                <Button type="submit" size="sm" variant="ghost" disabled={togglePending} className={account.isActive ? "text-destructive" : undefined}>
                  {account.isActive ? t("coa.deactivate") : t("coa.reactivate")}
                </Button>
              </form>
            </div>
          </td>
        )}
      </tr>
      {toggleState?.error && (
        <tr>
          <td colSpan={6} className="px-3 pb-2 text-sm text-destructive">
            {toggleState.error}
          </td>
        </tr>
      )}
    </Fragment>
  );
}

const CATEGORY_SUGGESTIONS = [
  "Current Asset",
  "Non-Current Asset",
  "Current Liability",
  "Non-Current Liability",
  "Tax",
  "Equity",
  "Operating Revenue",
  "Other Revenue",
  "Cost of Goods Sold",
  "Operating Expense",
  "Non-Operating Expense",
];

function EditAccountForm({ account, onDone }: { account: CoaManagementRow; onDone: () => void }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<CompanyBudgetLineFormState, FormData>(
    updateCoaAccountAction,
    undefined,
  );

  return (
    <form
      action={(formData) => {
        formAction(formData);
        onDone();
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="accountId" value={account.id} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`code-${account.id}`}>{t("coa.code")}</Label>
          <Input id={`code-${account.id}`} name="code" defaultValue={account.code} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`nameEn-${account.id}`}>{t("coa.nameEnLabel")}</Label>
          <Input id={`nameEn-${account.id}`} name="nameEn" defaultValue={account.nameEn} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`nameId-${account.id}`}>{t("coa.nameIdLabel")}</Label>
          <Input id={`nameId-${account.id}`} name="nameId" defaultValue={account.nameId} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`accountType-${account.id}`}>{t("coa.accountType")}</Label>
          <Select id={`accountType-${account.id}`} name="accountType" defaultValue={account.accountType}>
            {ACCOUNT_TYPE_ORDER.map((type) => (
              <option key={type} value={type}>
                {t(`accountType.${type}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`category-${account.id}`}>{t("coa.category")}</Label>
          <Input id={`category-${account.id}`} name="category" defaultValue={account.category} list="coa-categories" required />
        </div>
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {t("coa.save")}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onDone}>
          {t("coa.cancel")}
        </Button>
      </div>
    </form>
  );
}

function AddAccountForm({ onDone }: { onDone: () => void }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<CompanyBudgetLineFormState, FormData>(
    createCoaAccountAction,
    undefined,
  );

  return (
    <form
      action={(formData) => {
        formAction(formData);
      }}
      className="flex flex-col gap-3"
    >
      <h3 className="font-heading font-semibold">{t("coa.addAccount")}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-code">{t("coa.code")}</Label>
          <Input id="new-code" name="code" placeholder="6114" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-nameEn">{t("coa.nameEnLabel")}</Label>
          <Input id="new-nameEn" name="nameEn" placeholder={t("budgetOps.coa.nameEnPlaceholder")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-nameId">{t("coa.nameIdLabel")}</Label>
          <Input id="new-nameId" name="nameId" placeholder={t("budgetOps.coa.nameIdPlaceholder")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-accountType">{t("coa.accountType")}</Label>
          <Select id="new-accountType" name="accountType" defaultValue="Expense">
            {ACCOUNT_TYPE_ORDER.map((type) => (
              <option key={type} value={type}>
                {t(`accountType.${type}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-category">{t("coa.category")}</Label>
          <Input
            id="new-category"
            name="category"
            placeholder={t("budgetOps.coa.categoryPlaceholder")}
            list="coa-categories"
            required
          />
        </div>
      </div>
      <datalist id="coa-categories">
        {CATEGORY_SUGGESTIONS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="w-fit">
          {pending ? "…" : t("coa.addAccount")}
        </Button>
        <Button type="button" variant="outline" onClick={onDone} className="w-fit">
          {t("coa.cancel")}
        </Button>
      </div>
    </form>
  );
}
