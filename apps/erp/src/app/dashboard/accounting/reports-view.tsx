"use client";

import { useMemo, useState } from "react";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { StatTile } from "@/components/budgeting/charts";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import type { InvoiceRow } from "./invoices-table";
import type { BillRow } from "./bills-table";
import { SakEmkmSection } from "./sak-emkm-section";

export type ReportAccountRow = {
  code: string;
  nameEn: string;
  nameId: string;
  amountCents: number;
};

export type TrialBalanceRow = { code: string; nameEn: string; nameId: string; debitCents: number; creditCents: number };

// ---------- Tier 3: Reporting depth ----------
export type BudgetVsActualRow = {
  code: string;
  nameEn: string;
  nameId: string;
  budgetCents: number;
  actualCents: number;
};

/**
 * Trial Balance, Profit & Loss, and Balance Sheet — the three standard
 * financial statements, all derived from the same accountBalances() call
 * as the General Ledger and Company Budget Level's "actual" figures (see
 * src/app/dashboard/accounting/page.tsx), so all four always agree. Aged
 * AR/AP and the PPN Masukan/Keluaran export (Tier 3) are computed
 * client-side straight from the same invoices/bills rows the Sales/
 * Purchases pages already use — no extra queries. Budget vs Actual
 * (Tier 3) reads the existing Annual Company Budget lines (see
 * src/app/dashboard/annual-budget) against the same FY-scoped balances
 * used above.
 */
export function ReportsView({
  fiscalYear,
  trialBalance,
  revenueRows,
  expenseRows,
  netIncomeCents,
  assetRows,
  liabilityRows,
  equityRows,
  budgetVsActual,
  invoices,
  bills,
  sakEmkmNotesText,
}: {
  fiscalYear: string;
  trialBalance: TrialBalanceRow[];
  revenueRows: ReportAccountRow[];
  expenseRows: ReportAccountRow[];
  netIncomeCents: number;
  assetRows: ReportAccountRow[];
  liabilityRows: ReportAccountRow[];
  equityRows: ReportAccountRow[];
  budgetVsActual: BudgetVsActualRow[];
  invoices: InvoiceRow[];
  bills: BillRow[];
  sakEmkmNotesText: string;
}) {
  const { lang, t } = useLanguage();
  const name = (r: { nameEn: string; nameId: string }) => (lang === "id" ? r.nameId : r.nameEn);

  const totalDebit = trialBalance.reduce((sum, r) => sum + r.debitCents, 0);
  const totalCredit = trialBalance.reduce((sum, r) => sum + r.creditCents, 0);

  const totalRevenue = revenueRows.reduce((sum, r) => sum + r.amountCents, 0);
  const totalExpense = expenseRows.reduce((sum, r) => sum + r.amountCents, 0);

  const totalAssets = assetRows.reduce((sum, r) => sum + r.amountCents, 0);
  const totalLiabilities = liabilityRows.reduce((sum, r) => sum + r.amountCents, 0);
  const totalEquity = equityRows.reduce((sum, r) => sum + r.amountCents, 0) + netIncomeCents;
  const balanceSheetChecks = totalAssets === totalLiabilities + totalEquity;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h3 className="font-heading font-semibold">
          {t("acctCore.reports.trialBalanceTitle", { year: fiscalYear })}
        </h3>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2">{t("coa.account")}</th>
                <th className="px-3 py-2 text-right">{t("je.debit")}</th>
                <th className="px-3 py-2 text-right">{t("je.credit")}</th>
              </tr>
            </thead>
            <tbody>
              {trialBalance.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-4 text-center text-muted-foreground">
                    {t("acctCore.reports.noPostedActivity")}
                  </td>
                </tr>
              ) : (
                trialBalance.map((row) => (
                  <tr key={row.code} className="border-b border-border last:border-none">
                    <td className="px-3 py-2">
                      {row.code} {name(row)}
                    </td>
                    <td className="px-3 py-2 text-right">{row.debitCents > 0 ? formatCents(row.debitCents) : ""}</td>
                    <td className="px-3 py-2 text-right">{row.creditCents > 0 ? formatCents(row.creditCents) : ""}</td>
                  </tr>
                ))
              )}
            </tbody>
            {trialBalance.length > 0 && (
              <tfoot>
                <tr className="border-t border-border font-medium">
                  <td className="px-3 py-2">{t("acctCore.common.total")}</td>
                  <td className="px-3 py-2 text-right">{formatCents(totalDebit)}</td>
                  <td className="px-3 py-2 text-right">{formatCents(totalCredit)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {trialBalance.length > 0 && (
          <p className={`text-xs ${totalDebit === totalCredit ? "text-status-positive-fg" : "text-destructive"}`}>
            {totalDebit === totalCredit ? t("je.balanced") : t("acctCore.reports.outOfBalance")}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-heading font-semibold">
          {t("acctCore.reports.profitLossTitle", { year: fiscalYear })}
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatTile label={t("acctCore.reports.revenue")} value={formatCents(totalRevenue)} />
          <StatTile label={t("acctCore.reports.expenses")} value={formatCents(totalExpense)} />
          <StatTile
            variant="brand"
            label={t("acctCore.reports.netIncome")}
            value={formatCents(netIncomeCents)}
            tone={netIncomeCents < 0 ? "var(--destructive)" : undefined}
          />
        </div>
        <ReportBreakdown title={t("acctCore.reports.revenue")} rows={revenueRows} name={name} />
        <ReportBreakdown title={t("acctCore.reports.expenses")} rows={expenseRows} name={name} />
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-heading font-semibold">
          {t("acctCore.reports.balanceSheetTitle", { year: fiscalYear })}
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatTile label={t("acctCore.reports.assets")} value={formatCents(totalAssets)} />
          <StatTile label={t("acctCore.reports.liabilities")} value={formatCents(totalLiabilities)} />
          <StatTile
            label={t("acctCore.reports.equityInclNetIncome")}
            value={formatCents(totalEquity)}
          />
        </div>
        <ReportBreakdown title={t("acctCore.reports.assets")} rows={assetRows} name={name} />
        <ReportBreakdown title={t("acctCore.reports.liabilities")} rows={liabilityRows} name={name} />
        <ReportBreakdown
          title={t("acctCore.reports.equity")}
          rows={[
            ...equityRows,
            {
              code: "",
              nameEn: t("acctCore.reports.netIncomeCurrentPeriod"),
              nameId: t("acctCore.reports.netIncomeCurrentPeriod"),
              amountCents: netIncomeCents,
            },
          ]}
          name={name}
        />
        <p className={`text-xs ${balanceSheetChecks ? "text-status-positive-fg" : "text-destructive"}`}>
          {balanceSheetChecks
            ? t("acctCore.reports.balanceSheetOk")
            : t("acctCore.reports.balanceSheetMismatch")}
        </p>
      </section>

      <SakEmkmSection fiscalYear={fiscalYear} initialNotesText={sakEmkmNotesText} />

      <BudgetVsActualSection fiscalYear={fiscalYear} rows={budgetVsActual} name={name} />
      <AgingSection invoices={invoices} bills={bills} />
      <PpnExportSection invoices={invoices} bills={bills} />
    </div>
  );
}

function BudgetVsActualSection({
  fiscalYear,
  rows,
  name,
}: {
  fiscalYear: string;
  rows: BudgetVsActualRow[];
  name: (r: { nameEn: string; nameId: string }) => string;
}) {
  const { t } = useLanguage();
  if (rows.length === 0) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="font-heading font-semibold">
          {t("acctCore.bva.title", { year: fiscalYear })}
        </h3>
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
          {t("acctCore.bva.emptyPrefix", { year: fiscalYear })}
          <a href="/dashboard/annual-budget" className="text-primary underline">
            {t("acctCore.companyBudgetLevel")}
          </a>
          {t("acctCore.bva.emptySuffix")}
        </p>
      </section>
    );
  }
  const totalBudget = rows.reduce((sum, r) => sum + r.budgetCents, 0);
  const totalActual = rows.reduce((sum, r) => sum + r.actualCents, 0);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-heading font-semibold">
        {t("acctCore.bva.title", { year: fiscalYear })}
      </h3>
      <p className="text-xs text-muted-foreground">{t("acctCore.bva.hint")}</p>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
              <th className="px-3 py-2">{t("coa.account")}</th>
              <th className="px-3 py-2 text-right">{t("coa.budget")}</th>
              <th className="px-3 py-2 text-right">{t("coa.actual")}</th>
              <th className="px-3 py-2 text-right">{t("rep.variance")}</th>
              <th className="px-3 py-2 text-right">{t("acctCore.bva.percentUsed")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const variance = row.budgetCents - row.actualCents;
              const pctUsed = row.budgetCents !== 0 ? (row.actualCents / row.budgetCents) * 100 : row.actualCents === 0 ? 0 : Infinity;
              return (
                <tr key={row.code} className="border-b border-border last:border-none">
                  <td className="px-3 py-2">
                    {row.code} {name(row)}
                  </td>
                  <td className="px-3 py-2 text-right">{formatCents(row.budgetCents)}</td>
                  <td className="px-3 py-2 text-right">{formatCents(row.actualCents)}</td>
                  <td className={`px-3 py-2 text-right ${variance < 0 ? "text-destructive" : ""}`}>{formatCents(variance)}</td>
                  <td className={`px-3 py-2 text-right ${pctUsed > 100 ? "text-destructive" : ""}`}>
                    {Number.isFinite(pctUsed) ? `${pctUsed.toFixed(0)}%` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-border font-medium">
              <td className="px-3 py-2">{t("acctCore.common.total")}</td>
              <td className="px-3 py-2 text-right">{formatCents(totalBudget)}</td>
              <td className="px-3 py-2 text-right">{formatCents(totalActual)}</td>
              <td className={`px-3 py-2 text-right ${totalBudget - totalActual < 0 ? "text-destructive" : ""}`}>
                {formatCents(totalBudget - totalActual)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

const AGING_BUCKET_KEYS = [
  "acctCore.aging.notYetDue",
  "acctCore.aging.days1to30",
  "acctCore.aging.days31to60",
  "acctCore.aging.days61to90",
  "acctCore.aging.days90plus",
] as const;
type AgingBucketRow = { name: string; buckets: number[]; total: number };

function bucketIndexForDueDate(dueDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  const daysOverdue = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  if (daysOverdue <= 0) return 0;
  if (daysOverdue <= 30) return 1;
  if (daysOverdue <= 60) return 2;
  if (daysOverdue <= 90) return 3;
  return 4;
}

function AgingTable({ title, rows }: { title: string; rows: AgingBucketRow[] }) {
  const { t } = useLanguage();
  const grandTotals = AGING_BUCKET_KEYS.map((_, i) => rows.reduce((sum, r) => sum + r.buckets[i], 0));
  const grandTotal = rows.reduce((sum, r) => sum + r.total, 0);
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-medium">{title}</h4>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">
          {t("acctCore.aging.nothingOutstanding")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2">{t("acctCore.common.name")}</th>
                {AGING_BUCKET_KEYS.map((b) => (
                  <th key={b} className="px-3 py-2 text-right">
                    {t(b)}
                  </th>
                ))}
                <th className="px-3 py-2 text-right">{t("acctCore.common.total")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="border-b border-border last:border-none">
                  <td className="px-3 py-2">{row.name}</td>
                  {row.buckets.map((b, i) => (
                    <td key={i} className="px-3 py-2 text-right">
                      {b > 0 ? formatCents(b) : ""}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-medium">{formatCents(row.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border font-medium">
                <td className="px-3 py-2">{t("acctCore.common.total")}</td>
                {grandTotals.map((amount, i) => (
                  <td key={i} className="px-3 py-2 text-right">
                    {formatCents(amount)}
                  </td>
                ))}
                <td className="px-3 py-2 text-right">{formatCents(grandTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

function AgingSection({ invoices, bills }: { invoices: InvoiceRow[]; bills: BillRow[] }) {
  const { t } = useLanguage();
  const agedReceivables = useMemo(() => {
    const byCustomer = new Map<string, number[]>();
    for (const inv of invoices) {
      if (inv.status === "Voided" || inv.status === "Paid") continue;
      const paid = inv.payments.reduce((sum, p) => sum + p.amountCents, 0) + inv.creditedCents;
      const remaining = inv.totalCents - paid;
      if (remaining <= 0) continue;
      const idx = bucketIndexForDueDate(inv.dueDate);
      const arr = byCustomer.get(inv.customerName) ?? [0, 0, 0, 0, 0];
      arr[idx] += remaining;
      byCustomer.set(inv.customerName, arr);
    }
    return [...byCustomer.entries()]
      .map(([name, buckets]) => ({ name, buckets, total: buckets.reduce((s, b) => s + b, 0) }))
      .sort((a, b) => b.total - a.total);
  }, [invoices]);

  const agedPayables = useMemo(() => {
    const byVendor = new Map<string, number[]>();
    for (const bill of bills) {
      if (bill.status === "Voided" || bill.status === "Paid") continue;
      const paid = bill.payments.reduce((sum, p) => sum + p.amountCents, 0);
      const remaining = bill.netPayableCents - paid;
      if (remaining <= 0) continue;
      const idx = bucketIndexForDueDate(bill.dueDate);
      const arr = byVendor.get(bill.vendorName) ?? [0, 0, 0, 0, 0];
      arr[idx] += remaining;
      byVendor.set(bill.vendorName, arr);
    }
    return [...byVendor.entries()]
      .map(([name, buckets]) => ({ name, buckets, total: buckets.reduce((s, b) => s + b, 0) }))
      .sort((a, b) => b.total - a.total);
  }, [bills]);

  return (
    <section className="flex flex-col gap-4">
      <h3 className="font-heading font-semibold">{t("acctCore.aging.title")}</h3>
      <AgingTable title={t("acctCore.aging.receivablesTitle")} rows={agedReceivables} />
      <AgingTable title={t("acctCore.aging.payablesTitle")} rows={agedPayables} />
    </section>
  );
}

function csvEscape(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function downloadCsv(fileName: string, rows: string[][]) {
  const csv = rows.map((r) => r.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * PPN Masukan (input, from bills — creditable) / Keluaran (output, from
 * invoices — collected) for one month, formatted as backup detail for
 * the monthly SPT Masa PPN filing. Computed client-side from the same
 * invoices/bills rows the Sales/Purchases pages already have — DPP
 * (dasar pengenaan pajak) is each document's subtotal, PPN is its ppn
 * amount, exactly as posted to VAT Output (2103) / VAT Input (1107).
 */
function PpnExportSection({ invoices, bills }: { invoices: InvoiceRow[]; bills: BillRow[] }) {
  const { t } = useLanguage();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  const keluaran = useMemo(
    () => invoices.filter((inv) => inv.status !== "Voided" && inv.ppnCents > 0 && inv.issueDate.slice(0, 7) === month),
    [invoices, month],
  );
  const masukan = useMemo(
    () => bills.filter((bill) => bill.status !== "Voided" && bill.ppnCents > 0 && bill.billDate.slice(0, 7) === month),
    [bills, month],
  );

  const totalKeluaran = keluaran.reduce((sum, i) => sum + i.ppnCents, 0);
  const totalMasukan = masukan.reduce((sum, b) => sum + b.ppnCents, 0);
  const netPayable = totalKeluaran - totalMasukan;

  function exportCsv() {
    const rows: string[][] = [
      [
        t("acctCore.ppn.type"),
        t("acctCore.ppn.date"),
        t("acctCore.ppn.document"),
        t("acctCore.ppn.counterparty"),
        t("acctCore.ppn.csv.dpp"),
        t("acctCore.ppn.ppn"),
      ],
      ...keluaran.map((inv) => [
        t("acctCore.ppn.rowKeluaran"),
        inv.issueDate,
        inv.invoiceNumber,
        inv.customerName,
        String(inv.subtotalCents / 100),
        String(inv.ppnCents / 100),
      ]),
      ...masukan.map((bill) => [
        t("acctCore.ppn.rowMasukan"),
        bill.billDate,
        bill.billNumber,
        bill.vendorName,
        String(bill.subtotalCents / 100),
        String(bill.ppnCents / 100),
      ]),
      [],
      [t("acctCore.ppn.csv.totalOutput"), "", "", "", "", String(totalKeluaran / 100)],
      [t("acctCore.ppn.csv.totalInput"), "", "", "", "", String(totalMasukan / 100)],
      [t("acctCore.ppn.csv.netPayable"), "", "", "", "", String(netPayable / 100)],
    ];
    downloadCsv(`ppn-masukan-keluaran-${month}.csv`, rows);
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-heading font-semibold">{t("acctCore.ppn.title")}</h3>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ppnMonth" className="text-xs text-muted-foreground">
            {t("acctCore.ppn.month")}
          </label>
          <Input id="ppnMonth" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-40" />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={exportCsv} disabled={keluaran.length === 0 && masukan.length === 0}>
          {t("acctCore.ppn.downloadCsv")}
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label={t("acctCore.ppn.outputVat")} value={formatCents(totalKeluaran)} />
        <StatTile label={t("acctCore.ppn.inputVat")} value={formatCents(totalMasukan)} />
        <StatTile
          variant="brand"
          label={t("acctCore.ppn.netPayable")}
          value={formatCents(netPayable)}
          tone={netPayable < 0 ? "var(--destructive)" : undefined}
        />
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
              <th className="px-3 py-2">{t("acctCore.ppn.type")}</th>
              <th className="px-3 py-2">{t("acctCore.ppn.date")}</th>
              <th className="px-3 py-2">{t("acctCore.ppn.document")}</th>
              <th className="px-3 py-2">{t("acctCore.ppn.counterparty")}</th>
              <th className="px-3 py-2 text-right">{t("acctCore.ppn.dpp")}</th>
              <th className="px-3 py-2 text-right">{t("acctCore.ppn.ppn")}</th>
            </tr>
          </thead>
          <tbody>
            {keluaran.length === 0 && masukan.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-4 text-center text-muted-foreground">
                  {t("acctCore.ppn.noActivity", { month })}
                </td>
              </tr>
            ) : (
              <>
                {keluaran.map((inv) => (
                  <tr key={`k-${inv.id}`} className="border-b border-border last:border-none">
                    <td className="px-3 py-2">{t("acctCore.ppn.rowKeluaran")}</td>
                    <td className="px-3 py-2">{inv.issueDate}</td>
                    <td className="px-3 py-2">{inv.invoiceNumber}</td>
                    <td className="px-3 py-2">{inv.customerName}</td>
                    <td className="px-3 py-2 text-right">{formatCents(inv.subtotalCents)}</td>
                    <td className="px-3 py-2 text-right">{formatCents(inv.ppnCents)}</td>
                  </tr>
                ))}
                {masukan.map((bill) => (
                  <tr key={`m-${bill.id}`} className="border-b border-border last:border-none">
                    <td className="px-3 py-2">{t("acctCore.ppn.rowMasukan")}</td>
                    <td className="px-3 py-2">{bill.billDate}</td>
                    <td className="px-3 py-2">{bill.billNumber}</td>
                    <td className="px-3 py-2">{bill.vendorName}</td>
                    <td className="px-3 py-2 text-right">{formatCents(bill.subtotalCents)}</td>
                    <td className="px-3 py-2 text-right">{formatCents(bill.ppnCents)}</td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{t("acctCore.ppn.note")}</p>
    </section>
  );
}

function ReportBreakdown({
  title,
  rows,
  name,
}: {
  title: string;
  rows: ReportAccountRow[];
  name: (r: { nameEn: string; nameId: string }) => string;
}) {
  const { t } = useLanguage();
  if (rows.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
            <th className="px-3 py-2">{title}</th>
            <th className="px-3 py-2 text-right">{t("je.amount")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.code || i} className="border-b border-border last:border-none">
              <td className="px-3 py-2">
                {row.code} {name(row)}
              </td>
              <td className="px-3 py-2 text-right">{formatCents(row.amountCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
