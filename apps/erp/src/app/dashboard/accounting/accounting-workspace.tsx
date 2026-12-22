"use client";

import {
  ArrowLeftRight,
  Banknote,
  BookOpen,
  BookText,
  Bike,
  Building2,
  ChartColumn,
  ClipboardList,
  FileText,
  FilePenLine,
  History,
  Landmark,
  Package,
  Receipt,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Store,
  TrendingUp,
  Undo2,
  Users,
  Wallet,
} from "lucide-react";
import { useLanguage } from "@nalara/i18n";
import { AccountingSidebarNav, type NavEntry } from "./accounting-sidebar-nav";
// "use client" file — points at the dependency-free "./accounting-access"
// subpath export rather than the "@nalara/auth" barrel, same reasoning as
// dashboard/role-options.ts: the barrel also re-exports ./auth.ts, which
// pulls in next-auth/@nalara/db and breaks the client bundle.
import { canApproveAccounting, canWriteAccounting } from "@nalara/auth/accounting-access";
import { JournalEntryForm, type AccountOption } from "./journal-entry-form";
import { JournalEntriesTable, type JournalEntryRow } from "./journal-entries-table";
import { GeneralLedgerView, type LedgerLineRow } from "./general-ledger-view";
import { ReportsView, type ReportAccountRow, type TrialBalanceRow, type BudgetVsActualRow } from "./reports-view";
import { InvoicesView } from "./invoices-view";
import { BillsView } from "./bills-view";
import { ReconciliationView, type ReconciliationHistoryRow, type UnclearedLineRow } from "./reconciliation-view";
import type { BankFeedConfigRow, BankFeedTransactionRow } from "./bank-feed-panel";
import { MarketplaceView, type MarketplaceConnectorConfigRow, type MarketplaceSettlementRow } from "./marketplace-view";
import { DeliveryView, type DeliveryProviderConfigRow, type DeliverySettlementRow } from "./delivery-view";
import { InventoryView, type WarehouseRow, type ItemRow, type StockRow, type MovementRow } from "./inventory-view";
import { FixedAssetsView, type AssetRow } from "./fixed-assets-view";
import { PayrollView, type EmployeeRow, type PayRunRow } from "./payroll-view";
import { ExchangeRatesView, type ExchangeRateRow } from "./exchange-rates-view";
import { CashflowView, type CashflowBucketRow } from "./cashflow-view";
import { QuotesView } from "./quotes-view";
import type { QuoteRow } from "./quotes-table";
import { RecurringView, type RecurringBillRow, type RecurringInvoiceRow } from "./recurring-view";
import { CreditNotesView, type CreditNoteRow, type OpenInvoiceOption } from "./credit-notes-view";
import { PurchaseOrdersView } from "./purchase-orders-view";
import type { PurchaseOrderRow } from "./purchase-orders-table";
import { ExpenseClaimsView, type ExpenseClaimRow } from "./expense-claims-view";
import { AuditTrailView, type AuditLogRow } from "./audit-trail-view";
import { TaxView, type TaxSettingsRow, type PphFinalUmkmRow } from "./tax-view";
import { CoretaxFilingView, type CoretaxFilingRow } from "./coretax-filing-view";
import type { PaymentProviderConfigRow } from "./payment-settings-panel";
import type { ContactRow } from "./contacts-panel";
import type { RevenueAccountOption } from "./invoice-form";
import type { InvoiceRow } from "./invoices-table";
import type { ExpenseAccountOption } from "./bill-form";
import type { BillRow } from "./bills-table";

function computeRecentJournalPairs(entries: JournalEntryRow[]) {
  const counts = new Map<
    string,
    { debitAccountId: number; creditAccountId: number; count: number; memo: string; lastDate: string }
  >();
  for (const entry of entries) {
    if (entry.status !== "Posted" || entry.source === "reversal" || entry.lines.length !== 2) continue;
    const debitLine = entry.lines.find((line) => line.debitCents > 0);
    const creditLine = entry.lines.find((line) => line.creditCents > 0);
    if (!debitLine || !creditLine || debitLine === creditLine) continue;
    const key = `${debitLine.coaAccountId}:${creditLine.coaAccountId}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
      if (entry.entryDate >= existing.lastDate) {
        existing.memo = entry.memo;
        existing.lastDate = entry.entryDate;
      }
    } else {
      counts.set(key, {
        debitAccountId: debitLine.coaAccountId,
        creditAccountId: creditLine.coaAccountId,
        count: 1,
        memo: entry.memo,
        lastDate: entry.entryDate,
      });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map((pair) => ({
      debitAccountId: pair.debitAccountId,
      creditAccountId: pair.creditAccountId,
      count: pair.count,
      memo: pair.memo,
    }));
}

export function AccountingWorkspace({
  fiscalYear,
  accounts,
  entries,
  ledgerLines,
  trialBalance,
  revenueRows,
  expenseRows,
  netIncomeCents,
  assetRows,
  liabilityRows,
  equityRows,
  customers,
  vendors,
  invoices,
  bills,
  revenueAccounts,
  expenseAccounts,
  bankAccounts,
  bankReconciliationHistory,
  unclearedLinesByAccount,
  warehouses,
  inventoryItems,
  stock,
  movements,
  fixedAssets,
  employees,
  payRuns,
  exchangeRates,
  currentCashCents,
  cashflowBuckets,
  quotes,
  recurringInvoices,
  recurringBills,
  creditNotes,
  customerInvoices,
  openInvoicesByCustomer,
  purchaseOrders,
  expenseClaims,
  auditLogRows,
  taxSettings,
  pphFinalUmkmRecords,
  coretaxFilings,
  paymentProviderConfig,
  bankFeedConfigs,
  bankFeedTransactionsByAccount,
  marketplaceConfigs,
  marketplaceSettlementsByMarketplace,
  deliveryConfigs,
  deliverySettlementsByPlatform,
  budgetVsActual,
  sakEmkmNotesText,
  currentUserRole,
  canUsePayroll,
  canUseIntegrations,
}: {
  fiscalYear: string;
  accounts: AccountOption[];
  entries: JournalEntryRow[];
  ledgerLines: LedgerLineRow[];
  trialBalance: TrialBalanceRow[];
  revenueRows: ReportAccountRow[];
  expenseRows: ReportAccountRow[];
  netIncomeCents: number;
  assetRows: ReportAccountRow[];
  liabilityRows: ReportAccountRow[];
  equityRows: ReportAccountRow[];
  customers: ContactRow[];
  vendors: ContactRow[];
  invoices: InvoiceRow[];
  bills: BillRow[];
  revenueAccounts: RevenueAccountOption[];
  expenseAccounts: ExpenseAccountOption[];
  bankAccounts: AccountOption[];
  bankReconciliationHistory: ReconciliationHistoryRow[];
  unclearedLinesByAccount: Record<number, UnclearedLineRow[]>;
  warehouses: WarehouseRow[];
  inventoryItems: ItemRow[];
  stock: StockRow[];
  movements: MovementRow[];
  fixedAssets: AssetRow[];
  employees: EmployeeRow[];
  payRuns: PayRunRow[];
  exchangeRates: ExchangeRateRow[];
  currentCashCents: number;
  cashflowBuckets: CashflowBucketRow[];
  quotes: QuoteRow[];
  recurringInvoices: RecurringInvoiceRow[];
  recurringBills: RecurringBillRow[];
  creditNotes: CreditNoteRow[];
  customerInvoices: Record<number, { id: number; invoiceNumber: string }[]>;
  openInvoicesByCustomer: Record<number, OpenInvoiceOption[]>;
  purchaseOrders: PurchaseOrderRow[];
  expenseClaims: ExpenseClaimRow[];
  auditLogRows: AuditLogRow[];
  taxSettings: TaxSettingsRow;
  pphFinalUmkmRecords: PphFinalUmkmRow[];
  coretaxFilings: CoretaxFilingRow[];
  paymentProviderConfig: PaymentProviderConfigRow;
  bankFeedConfigs: BankFeedConfigRow[];
  bankFeedTransactionsByAccount: Record<number, BankFeedTransactionRow[]>;
  marketplaceConfigs: MarketplaceConnectorConfigRow[];
  marketplaceSettlementsByMarketplace: Record<string, MarketplaceSettlementRow[]>;
  deliveryConfigs: DeliveryProviderConfigRow[];
  deliverySettlementsByPlatform: Record<string, DeliverySettlementRow[]>;
  budgetVsActual: BudgetVsActualRow[];
  sakEmkmNotesText: string;
  currentUserRole: string;
  canUsePayroll: boolean;
  canUseIntegrations: boolean;
}) {
  const { t } = useLanguage();
  const canWrite = canWriteAccounting(currentUserRole);
  const canApprove = canApproveAccounting(currentUserRole);
  // Grouped Xero-style: Sales / Purchases / Accounting / Reports each
  // expand to their pages in the sidebar; Inventory and Payroll stand
  // alone since they don't belong under any of those groups. See
  // accounting-sidebar-nav.tsx for the sidebar itself (Phase 19).
  const navEntries: NavEntry[] = [
    {
      key: "sales",
      label: t("accounting.nav.sales"),
      icon: ShoppingCart,
      children: [
        {
          key: "invoices",
          label: t("accounting.nav.invoices"),
          icon: FileText,
          content: (
            <InvoicesView
              customers={customers}
              invoices={invoices}
              revenueAccounts={revenueAccounts}
              depositAccounts={bankAccounts}
              items={inventoryItems}
              warehouses={warehouses}
            />
          ),
        },
        {
          key: "quotes",
          label: t("accounting.nav.quotes"),
          icon: FilePenLine,
          content: (
            <QuotesView customers={customers} quotes={quotes} revenueAccounts={revenueAccounts} items={inventoryItems} warehouses={warehouses} />
          ),
        },
        {
          key: "credit-notes",
          label: t("accounting.nav.creditNotes"),
          icon: Undo2,
          content: (
            <CreditNotesView
              customers={customers}
              revenueAccounts={revenueAccounts}
              bankAccounts={bankAccounts}
              creditNotes={creditNotes}
              customerInvoices={customerInvoices}
              openInvoicesByCustomer={openInvoicesByCustomer}
            />
          ),
        },
        {
          key: "coretax-filing",
          label: t("accounting.nav.coretaxFiling"),
          icon: Landmark,
          content: <CoretaxFilingView rows={coretaxFilings} />,
        },
      ],
    },
    {
      key: "purchases",
      label: t("accounting.nav.purchases"),
      icon: ShoppingBag,
      children: [
        {
          key: "bills",
          label: t("accounting.nav.bills"),
          icon: Receipt,
          content: (
            <BillsView
              vendors={vendors}
              bills={bills}
              expenseAccounts={expenseAccounts}
              paidFromAccounts={bankAccounts}
              items={inventoryItems}
              warehouses={warehouses}
            />
          ),
        },
        {
          key: "purchase-orders",
          label: t("accounting.nav.purchaseOrders"),
          icon: ClipboardList,
          content: (
            <PurchaseOrdersView vendors={vendors} purchaseOrders={purchaseOrders} expenseAccounts={expenseAccounts} items={inventoryItems} warehouses={warehouses} />
          ),
        },
        {
          key: "expense-claims",
          label: t("accounting.nav.expenseClaims"),
          icon: Wallet,
          content: <ExpenseClaimsView employees={employees} expenseAccounts={expenseAccounts} paidFromAccounts={bankAccounts} claims={expenseClaims} />,
        },
      ],
    },
    {
      key: "accounting",
      label: t("accounting.nav.accounting"),
      icon: BookOpen,
      children: [
        {
          key: "entries",
          label: t("accounting.nav.journalEntries"),
          icon: BookText,
          content: (
            <div className="flex flex-col gap-6">
            <JournalEntryForm accounts={accounts} recentPairs={computeRecentJournalPairs(entries)} />
              <JournalEntriesTable entries={entries} />
            </div>
          ),
        },
        {
          key: "ledger",
          label: t("accounting.nav.generalLedger"),
          icon: BookOpen,
          content: <GeneralLedgerView accounts={accounts} lines={ledgerLines} />,
        },
        {
          key: "reconciliation",
          label: t("accounting.nav.bankReconciliation"),
          icon: Banknote,
          content: (
            <ReconciliationView
              bankAccounts={bankAccounts}
              allAccounts={accounts}
              unclearedLinesByAccount={unclearedLinesByAccount}
              history={bankReconciliationHistory}
              bankFeedConfigs={bankFeedConfigs}
              bankFeedTransactionsByAccount={bankFeedTransactionsByAccount}
            />
          ),
        },
        {
          key: "recurring",
          label: t("accounting.nav.recurring"),
          icon: RefreshCw,
          content: (
            <RecurringView
              customers={customers}
              vendors={vendors}
              revenueAccounts={revenueAccounts}
              expenseAccounts={expenseAccounts}
              recurringInvoices={recurringInvoices}
              recurringBills={recurringBills}
            />
          ),
        },
        {
          key: "fixed-assets",
          label: t("accounting.nav.fixedAssets"),
          icon: Building2,
          content: <FixedAssetsView accounts={accounts} assets={fixedAssets} />,
        },
        {
          key: "exchange-rates",
          label: t("accounting.nav.exchangeRates"),
          icon: ArrowLeftRight,
          content: <ExchangeRatesView rates={exchangeRates} />,
        },
        {
          key: "audit-trail",
          label: t("accounting.nav.auditTrail"),
          icon: History,
          content: <AuditTrailView rows={auditLogRows} />,
        },
      ],
    },
    {
      key: "reports",
      label: t("accounting.nav.reports"),
      icon: ChartColumn,
      children: [
        {
          key: "reports",
          label: t("accounting.nav.financialReports"),
          icon: ChartColumn,
          content: (
            <ReportsView
              fiscalYear={fiscalYear}
              trialBalance={trialBalance}
              revenueRows={revenueRows}
              expenseRows={expenseRows}
              netIncomeCents={netIncomeCents}
              assetRows={assetRows}
              liabilityRows={liabilityRows}
              equityRows={equityRows}
              budgetVsActual={budgetVsActual}
              invoices={invoices}
              bills={bills}
              sakEmkmNotesText={sakEmkmNotesText}
            />
          ),
        },
        {
          key: "cashflow",
          label: t("accounting.nav.cashFlow"),
          icon: TrendingUp,
          content: <CashflowView currentCashCents={currentCashCents} buckets={cashflowBuckets} />,
        },
      ],
    },
    {
      key: "inventory",
      label: t("accounting.nav.inventory"),
      icon: Package,
      content: (
        <InventoryView warehouses={warehouses} items={inventoryItems} stock={stock} movements={movements} accounts={accounts} />
      ),
    },
    {
      key: "payroll",
      label: t("accounting.nav.payroll"),
      icon: Users,
      content: <PayrollView employees={employees} payRuns={payRuns} deductionsAccounts={accounts} paidFromAccounts={bankAccounts} />,
    },
    {
      key: "tax",
      label: t("accounting.nav.taxPayments"),
      icon: Landmark,
      content: (
        <TaxView
          settings={taxSettings}
          pphFinalUmkmRecords={pphFinalUmkmRecords}
          paidFromAccounts={bankAccounts}
          paymentProviderConfig={paymentProviderConfig}
        />
      ),
    },
    {
      key: "marketplace",
      label: t("accounting.nav.marketplaceSync"),
      icon: Store,
      content: (
        <MarketplaceView
          accounts={accounts}
          bankAccounts={bankAccounts}
          configs={marketplaceConfigs}
          settlementsByMarketplace={marketplaceSettlementsByMarketplace}
        />
      ),
    },
    {
      key: "delivery",
      label: t("accounting.nav.deliverySync"),
      icon: Bike,
      content: (
        <DeliveryView
          accounts={accounts}
          bankAccounts={bankAccounts}
          configs={deliveryConfigs}
          settlementsByPlatform={deliverySettlementsByPlatform}
        />
      ),
    },
  ];

  const availableNavEntries = navEntries.filter((entry) => {
    if (entry.key === "payroll") return canUsePayroll;
    if (entry.key === "marketplace" || entry.key === "delivery") return canUseIntegrations;
    return true;
  });

  return <AccountingSidebarNav entries={availableNavEntries} defaultActiveKey="entries" canWrite={canWrite} canApprove={canApprove} />;
}
