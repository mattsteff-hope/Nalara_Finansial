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
}) {
  const canWrite = canWriteAccounting(currentUserRole);
  const canApprove = canApproveAccounting(currentUserRole);
  // Grouped Xero-style: Sales / Purchases / Accounting / Reports each
  // expand to their pages in the sidebar; Inventory and Payroll stand
  // alone since they don't belong under any of those groups. See
  // accounting-sidebar-nav.tsx for the sidebar itself (Phase 19).
  const navEntries: NavEntry[] = [
    {
      key: "sales",
      label: "Sales",
      icon: ShoppingCart,
      children: [
        {
          key: "invoices",
          label: "Invoices",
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
          label: "Quotes",
          icon: FilePenLine,
          content: (
            <QuotesView customers={customers} quotes={quotes} revenueAccounts={revenueAccounts} items={inventoryItems} warehouses={warehouses} />
          ),
        },
        {
          key: "credit-notes",
          label: "Credit Notes",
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
          label: "Coretax Filing",
          icon: Landmark,
          content: <CoretaxFilingView rows={coretaxFilings} />,
        },
      ],
    },
    {
      key: "purchases",
      label: "Purchases",
      icon: ShoppingBag,
      children: [
        {
          key: "bills",
          label: "Bills",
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
          label: "Purchase Orders",
          icon: ClipboardList,
          content: (
            <PurchaseOrdersView vendors={vendors} purchaseOrders={purchaseOrders} expenseAccounts={expenseAccounts} items={inventoryItems} warehouses={warehouses} />
          ),
        },
        {
          key: "expense-claims",
          label: "Expense Claims",
          icon: Wallet,
          content: <ExpenseClaimsView employees={employees} expenseAccounts={expenseAccounts} paidFromAccounts={bankAccounts} claims={expenseClaims} />,
        },
      ],
    },
    {
      key: "accounting",
      label: "Accounting",
      icon: BookOpen,
      children: [
        {
          key: "entries",
          label: "Journal Entries",
          icon: BookText,
          content: (
            <div className="flex flex-col gap-6">
              <JournalEntryForm accounts={accounts} />
              <JournalEntriesTable entries={entries} />
            </div>
          ),
        },
        {
          key: "ledger",
          label: "General Ledger",
          icon: BookOpen,
          content: <GeneralLedgerView accounts={accounts} lines={ledgerLines} />,
        },
        {
          key: "reconciliation",
          label: "Bank Reconciliation",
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
          label: "Recurring",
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
          label: "Fixed Assets",
          icon: Building2,
          content: <FixedAssetsView accounts={accounts} assets={fixedAssets} />,
        },
        {
          key: "exchange-rates",
          label: "Exchange Rates",
          icon: ArrowLeftRight,
          content: <ExchangeRatesView rates={exchangeRates} />,
        },
        {
          key: "audit-trail",
          label: "Audit Trail",
          icon: History,
          content: <AuditTrailView rows={auditLogRows} />,
        },
      ],
    },
    {
      key: "reports",
      label: "Reports",
      icon: ChartColumn,
      children: [
        {
          key: "reports",
          label: "Financial Reports",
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
          label: "Cash Flow",
          icon: TrendingUp,
          content: <CashflowView currentCashCents={currentCashCents} buckets={cashflowBuckets} />,
        },
      ],
    },
    {
      key: "inventory",
      label: "Inventory",
      icon: Package,
      content: (
        <InventoryView warehouses={warehouses} items={inventoryItems} stock={stock} movements={movements} accounts={accounts} />
      ),
    },
    {
      key: "payroll",
      label: "Payroll",
      icon: Users,
      content: <PayrollView employees={employees} payRuns={payRuns} deductionsAccounts={accounts} paidFromAccounts={bankAccounts} />,
    },
    {
      key: "tax",
      label: "Tax & Payments",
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
      label: "Marketplace Sync",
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
      label: "Delivery Sync",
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

  return <AccountingSidebarNav entries={navEntries} defaultActiveKey="entries" canWrite={canWrite} canApprove={canApprove} />;
}
