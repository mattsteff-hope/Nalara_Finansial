"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { accountDisplayName, useLanguage, type Lang } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { calculatePph21MonthlyCents, PTKP_STATUS_LABELS, type PtkpStatus } from "@/lib/pph21";
import {
  createEmployeeAction,
  createPayRunAction,
  recordPayRunPaymentAction,
  toggleEmployeeActiveAction,
  voidPayRunAction,
  type PayrollFormState,
} from "./payroll-actions";
import type { AccountOption } from "./journal-entry-form";
import { useCanApprove } from "./role-context";

export type EmployeeRow = {
  id: number;
  name: string;
  email: string | null;
  position: string | null;
  baseSalaryCents: number;
  isActive: boolean;
  npwp: string | null;
  ptkpStatus: string;
};

export type PayslipRow = {
  employeeName: string;
  grossCents: number;
  deductionsCents: number;
  pph21Cents: number;
  netCents: number;
  notes: string | null;
};

export type PayRunPaymentRow = {
  id: number;
  paymentDate: string;
  amountCents: number;
  accountCode: string;
  accountName: string;
};

export type PayRunRow = {
  id: number;
  periodLabel: string;
  payDate: string;
  totalGrossCents: number;
  totalDeductionsCents: number;
  totalPph21Cents: number;
  totalNetCents: number;
  status: string;
  payslips: PayslipRow[];
  payments: PayRunPaymentRow[];
};

const STATUS_STYLE: Record<string, string> = {
  Unpaid: "bg-muted text-muted-foreground",
  PartiallyPaid: "bg-status-warning-bg text-status-warning-fg",
  Paid: "bg-status-positive-bg text-status-positive-fg",
  Voided: "bg-destructive/10 text-destructive",
};

function EmployeesPanel({ employees }: { employees: EmployeeRow[] }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PayrollFormState, FormData>(createEmployeeAction, undefined);
  return (
    <details className="rounded-lg border border-border p-4" open={employees.length === 0}>
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">{t("acctOps.payroll.employeesTitle")}</summary>
      <div className="mt-4 flex flex-col gap-3">
        <form id="add-employee-form" action={formAction} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="employeeName">{t("acctOps.common.name")}</Label>
            <Input id="employeeName" name="name" placeholder={t("acctOps.payroll.employeeNamePlaceholder")} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="employeeEmail">{t("acctOps.payroll.email")}</Label>
            <Input id="employeeEmail" name="email" type="email" placeholder="budi@example.com" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="employeePosition">{t("acctOps.payroll.position")}</Label>
            <Input id="employeePosition" name="position" placeholder={t("acctOps.payroll.positionPlaceholder")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="baseSalary">{t("acctOps.payroll.baseSalary")}</Label>
            <Input id="baseSalary" name="baseSalary" placeholder="0" required />
          </div>
          <Button type="submit" size="sm" disabled={pending} className="w-fit">
            {pending ? "…" : t("acctOps.common.add")}
          </Button>
        </form>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="employeeNpwp" className="text-xs text-muted-foreground">
              {t("acctOps.payroll.npwp")}
            </Label>
            <Input id="employeeNpwp" name="npwp" form="add-employee-form" placeholder="99.999.999.9-999.999" className="h-8 text-xs" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="employeePtkp" className="text-xs text-muted-foreground">
              {t("acctOps.payroll.ptkpStatus")}
            </Label>
            <Select id="employeePtkp" name="ptkpStatus" form="add-employee-form" defaultValue="TK0" className="h-8 text-xs">
              {Object.keys(PTKP_STATUS_LABELS).map((value) => (
                <option key={value} value={value}>
                  {t(`acctOps.payroll.ptkp.${value}`)}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}

        {employees.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("acctOps.payroll.noEmployees")}</p>
        ) : (
          <div className="flex flex-col gap-1">
            {employees.map((e) => (
              <EmployeeRowItem key={e.id} employee={e} />
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function EmployeeRowItem({ employee }: { employee: EmployeeRow }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PayrollFormState, FormData>(toggleEmployeeActiveAction, undefined);
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 px-3 py-2 text-sm ${employee.isActive ? "" : "opacity-60"}`}>
      <div>
        <span className="font-medium">{employee.name}</span>
        {employee.position && <span className="ml-2 text-xs text-muted-foreground">{employee.position}</span>}
        <span className="ml-2 text-xs text-muted-foreground">{t("acctOps.payroll.perMonth", { amount: formatCents(employee.baseSalaryCents) })}</span>
        <span className="ml-2 text-xs text-muted-foreground">{employee.ptkpStatus}</span>
        {!employee.npwp && <span className="ml-2 text-xs text-status-warning-fg">{t("acctOps.payroll.noNpwp")}</span>}
        {!employee.isActive && (
          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">{t("coa.inactive")}</span>
        )}
      </div>
      <form action={formAction}>
        <input type="hidden" name="employeeId" value={employee.id} />
        <Button type="submit" variant="ghost" size="sm" disabled={pending}>
          {pending ? "…" : employee.isActive ? t("coa.deactivate") : t("coa.reactivate")}
        </Button>
      </form>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
    </div>
  );
}

type Row = { key: number; employeeId: string; gross: string; deductions: string; notes: string };
let rowKeySeq = 0;
function newRow(defaultGross?: string): Row {
  rowKeySeq += 1;
  return { key: rowKeySeq, employeeId: "", gross: defaultGross ?? "", deductions: "", notes: "" };
}

function NewPayRunForm({ employees, deductionsAccounts }: { employees: EmployeeRow[]; deductionsAccounts: AccountOption[] }) {
  const { lang, t } = useLanguage();
  const [state, formAction, pending] = useActionState<PayrollFormState, FormData>(createPayRunAction, undefined);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const activeEmployees = employees.filter((e) => e.isActive);
  const employeeById = new Map(activeEmployees.map((e) => [String(e.id), e]));

  const lastHandledState = useRef<PayrollFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      setRows([newRow()]);
    }
  }, [state]);

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function addRow() {
    setRows((prev) => [...prev, newRow()]);
  }
  function removeRow(key: number) {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.key !== key)));
  }

  const totalDeductions = rows.reduce((sum, r) => sum + (Number(r.deductions) || 0), 0);
  const [autoPph21, setAutoPph21] = useState(true);

  function estimatedPph21Cents(row: Row): number {
    const emp = employeeById.get(row.employeeId);
    const grossCents = Math.round((Number(row.gross) || 0) * 100);
    if (!emp || grossCents <= 0) return 0;
    return calculatePph21MonthlyCents(grossCents, emp.ptkpStatus as PtkpStatus, Boolean(emp.npwp));
  }
  const totalEstimatedPph21 = autoPph21 ? rows.reduce((sum, r) => sum + estimatedPph21Cents(r), 0) : 0;

  if (!useCanApprove()) return null;

  if (activeEmployees.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("acctOps.payroll.addEmployeeFirst")}</p>;
  }

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-heading font-semibold">{t("acctOps.payroll.newPayRun")}</h3>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="periodLabel">{t("acctOps.payroll.period")}</Label>
          <Input id="periodLabel" name="periodLabel" placeholder={t("acctOps.payroll.periodPlaceholder")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="payDate">{t("acctOps.payroll.payDate")}</Label>
          <Input id="payDate" name="payDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          id="autoCalculatePph21"
          name="autoCalculatePph21"
          type="checkbox"
          checked={autoPph21}
          onChange={(e) => setAutoPph21(e.target.checked)}
          className="h-4 w-4"
        />
        <Label htmlFor="autoCalculatePph21" className="cursor-pointer text-sm font-normal">
          {t("acctOps.payroll.autoPph21")}
        </Label>
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_32px] gap-2 px-1 text-xs font-medium text-muted-foreground">
          <span>{t("acctOps.payroll.employee")}</span>
          <span>{t("acctOps.payroll.grossPay")}</span>
          <span>{t("acctOps.payroll.deductions")}</span>
          <span>{t("acctOps.payroll.estPph21")}</span>
          <span>{t("acctOps.payroll.notes")}</span>
          <span />
        </div>
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_32px] gap-2">
            <Select
              name="rowEmployeeId"
              value={row.employeeId}
              onChange={(e) => {
                const emp = employeeById.get(e.target.value);
                updateRow(row.key, { employeeId: e.target.value, gross: row.gross || (emp ? String(emp.baseSalaryCents / 100) : row.gross) });
              }}
            >
              <option value="">{t("acctOps.common.choose")}</option>
              {activeEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </Select>
            <Input name="rowGross" placeholder="0" value={row.gross} onChange={(e) => updateRow(row.key, { gross: e.target.value })} />
            <Input name="rowDeductions" placeholder="0" value={row.deductions} onChange={(e) => updateRow(row.key, { deductions: e.target.value })} />
            <div className="flex h-9 items-center text-xs text-muted-foreground">
              {autoPph21 ? formatCents(estimatedPph21Cents(row)) : "—"}
            </div>
            <Input name="rowNotes" placeholder={t("acctOps.common.optional")} value={row.notes} onChange={(e) => updateRow(row.key, { notes: e.target.value })} />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground"
              disabled={rows.length <= 1}
              onClick={() => removeRow(row.key)}
              aria-label={t("acctOps.payroll.removeRow")}
            >
              ×
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={addRow}>
          {t("acctOps.payroll.addEmployee")}
        </Button>
        {totalEstimatedPph21 > 0 && (
          <p className="px-1 text-xs text-muted-foreground">{t("acctOps.payroll.pph21EstimateNote", { amount: formatCents(totalEstimatedPph21) })}</p>
        )}
      </div>

      {totalDeductions > 0 && (
        <div className="flex flex-col gap-1.5 rounded-md border border-border/60 bg-muted/20 p-3 sm:max-w-[320px]">
          <Label htmlFor="deductionsAccountId">{t("acctOps.payroll.deductionsAccount")}</Label>
          <Select id="deductionsAccountId" name="deductionsAccountId" required defaultValue="">
            <option value="" disabled>
              {t("acctOps.common.choose")}
            </option>
            {deductionsAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} — {accountDisplayName(a, lang)}
              </option>
            ))}
          </Select>
        </div>
      )}

      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p className="text-sm text-status-positive-fg">{state.success}</p>}

      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "…" : t("acctOps.payroll.createPayRun")}
      </Button>
    </form>
  );
}

function PayRunPaymentForm({ payRunId, remainingCents, paidFromAccounts, lang }: { payRunId: number; remainingCents: number; paidFromAccounts: AccountOption[]; lang: Lang }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PayrollFormState, FormData>(recordPayRunPaymentAction, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <input type="hidden" name="payRunId" value={payRunId} />
      <div className="flex flex-col gap-1">
        <Label htmlFor={`pr-pay-date-${payRunId}`} className="text-xs">
          {t("je.date")}
        </Label>
        <Input id={`pr-pay-date-${payRunId}`} name="paymentDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`pr-pay-amount-${payRunId}`} className="text-xs">
          {t("acctOps.common.amountUpTo", { amount: formatCents(remainingCents) })}
        </Label>
        <Input id={`pr-pay-amount-${payRunId}`} name="amount" placeholder="0" required className="h-8 w-36" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`pr-pay-account-${payRunId}`} className="text-xs">
          {t("acctOps.common.paidFrom")}
        </Label>
        <Select id={`pr-pay-account-${payRunId}`} name="paidFromAccountId" required className="h-8 w-48">
          {paidFromAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.code} — {accountDisplayName(a, lang)}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : t("acctOps.common.recordPayment")}
      </Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function VoidPayRunButton({ payRunId }: { payRunId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PayrollFormState, FormData>(voidPayRunAction, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="payRunId" value={payRunId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : t("je.table.void")}
      </Button>
      {state?.error && <p className="max-w-[220px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function PayRunCard({ payRun, paidFromAccounts }: { payRun: PayRunRow; paidFromAccounts: AccountOption[] }) {
  const { lang, t, tCount } = useLanguage();
  const [open, setOpen] = useState(false);
  const paidCents = payRun.payments.reduce((sum, p) => sum + p.amountCents, 0);
  const remainingCents = payRun.totalNetCents - paidCents;
  const canApprove = useCanApprove();
  const canPay = canApprove && payRun.status !== "Voided" && payRun.status !== "Paid";
  const canVoid = canApprove && payRun.status !== "Voided" && payRun.payments.length === 0;

  return (
    <div className={`rounded-lg border p-3 ${payRun.status === "Voided" ? "border-border/60 bg-muted/20 opacity-70" : "border-border"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen((o) => !o);
            }
          }}
          className="cursor-pointer rounded text-left transition-opacity hover:opacity-70 active:opacity-50"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{payRun.periodLabel}</span>
            <span className="text-sm text-muted-foreground">{tCount("acctOps.payroll.employeeCount", payRun.payslips.length)}</span>
            <Badge className={STATUS_STYLE[payRun.status] ?? ""}>{t(`acctOps.status.${payRun.status}`)}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("acctOps.payroll.payDate")} {payRun.payDate} · {t("acctOps.payroll.gross")} {formatCents(payRun.totalGrossCents)}
            {payRun.totalPph21Cents > 0 && ` · ${t("acctOps.payroll.pph21")} ${formatCents(payRun.totalPph21Cents)}`} · {t("acctOps.payroll.net")} {formatCents(payRun.totalNetCents)}
            {paidCents > 0 && payRun.status !== "Voided" && ` · ${t("acctOps.common.remainingAmount", { amount: formatCents(remainingCents) })}`}
          </p>
        </div>
        {canVoid && <VoidPayRunButton payRunId={payRun.id} />}
      </div>

      {open && (
        <div className="mt-2 flex flex-col gap-3">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1 pr-2 font-medium">{t("acctOps.payroll.employee")}</th>
                  <th className="py-1 pr-2 text-right font-medium">{t("acctOps.payroll.gross")}</th>
                  <th className="py-1 pr-2 text-right font-medium">{t("acctOps.payroll.deductions")}</th>
                  <th className="py-1 pr-2 text-right font-medium">{t("acctOps.payroll.pph21")}</th>
                  <th className="py-1 text-right font-medium">{t("acctOps.payroll.net")}</th>
                </tr>
              </thead>
              <tbody>
                {payRun.payslips.map((p, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className="py-1 pr-2 text-muted-foreground">
                      {p.employeeName}
                      {p.notes && <span className="italic"> — {p.notes}</span>}
                    </td>
                    <td className="py-1 pr-2 text-right">{formatCents(p.grossCents)}</td>
                    <td className="py-1 pr-2 text-right">{p.deductionsCents > 0 ? formatCents(p.deductionsCents) : "—"}</td>
                    <td className="py-1 pr-2 text-right">{p.pph21Cents > 0 ? formatCents(p.pph21Cents) : "—"}</td>
                    <td className="py-1 text-right font-medium">{formatCents(p.netCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {payRun.payments.length > 0 && (
            <div className="rounded-md border border-border/60 p-2">
              <p className="mb-1 text-xs font-medium text-muted-foreground">{t("acctOps.common.paymentsMade")}</p>
              {payRun.payments.map((p) => (
                <p key={p.id} className="text-xs text-muted-foreground">
                  {p.paymentDate} · {formatCents(p.amountCents)} {t("acctOps.common.from")} {p.accountCode} {p.accountName}
                </p>
              ))}
            </div>
          )}

          {canPay && paidFromAccounts.length > 0 && (
            <PayRunPaymentForm payRunId={payRun.id} remainingCents={remainingCents} paidFromAccounts={paidFromAccounts} lang={lang} />
          )}
        </div>
      )}
    </div>
  );
}

export function PayrollView({
  employees,
  payRuns,
  deductionsAccounts,
  paidFromAccounts,
}: {
  employees: EmployeeRow[];
  payRuns: PayRunRow[];
  deductionsAccounts: AccountOption[];
  paidFromAccounts: AccountOption[];
}) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-6">
      <EmployeesPanel employees={employees} />
      <NewPayRunForm employees={employees} deductionsAccounts={deductionsAccounts} />
      {payRuns.length === 0 ? (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">{t("acctOps.payroll.noPayRuns")}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {payRuns.map((pr) => (
            <PayRunCard key={pr.id} payRun={pr} paidFromAccounts={paidFromAccounts} />
          ))}
        </div>
      )}
    </div>
  );
}
