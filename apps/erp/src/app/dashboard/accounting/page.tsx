import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { db } from "@nalara/db";
import {
  auditLog,
  bankFeedProviderConfigs,
  bankFeedTransactions,
  bankReconciliations,
  billLines,
  companyBudgetLines,
  billPayments,
  bills,
  chartOfAccounts,
  creditNoteApplications,
  creditNoteLines,
  creditNoteRefunds,
  creditNotes,
  customers,
  depreciationEntries,
  efakturDocuments,
  employees,
  exchangeRates,
  expenseClaimLines,
  expenseClaimReimbursements,
  expenseClaims,
  fixedAssets,
  invoiceLines,
  invoicePayments,
  invoices,
  inventoryItems,
  inventoryMovements,
  inventoryStock,
  journalEntries,
  journalEntryLines,
  marketplaceConnectorConfigs,
  marketplaceSettlements,
  deliveryProviderConfigs,
  deliverySettlements,
  payRunPayments,
  payRuns,
  payslips,
  companyTaxSettings,
  paymentProviderConfigs,
  paymentRequests,
  pphFinalUmkmPayments,
  pphFinalUmkmRecords,
  purchaseOrderLines,
  purchaseOrders,
  quoteLines,
  quotes,
  recurringBillLines,
  recurringBillRuns,
  recurringBills,
  recurringInvoiceLines,
  recurringInvoiceRuns,
  recurringInvoices,
  vendors,
  warehouses,
} from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { translate } from "@nalara/i18n/messages";
import type { AccountType } from "@nalara/accounting-core";
import { accountBalances, signedBalanceCents } from "@nalara/accounting-core";
import { loadFinancialStatements } from "@/lib/financial-statements";
import { loadSakEmkmNotesText } from "@/lib/sak-emkm-pdf-data";
import { getServerI18n } from "@/lib/lang-server";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { FiscalYearFilter } from "@/components/fiscal-year-filter";
import { AccountingWorkspace } from "./accounting-workspace";
import type { AccountOption } from "./journal-entry-form";
import type { JournalEntryRow } from "./journal-entries-table";
import type { LedgerLineRow } from "./general-ledger-view";
import type { BudgetVsActualRow } from "./reports-view";
import type { ContactRow } from "./contacts-panel";
import type { InvoiceRow } from "./invoices-table";
import type { BillRow } from "./bills-table";
import type { ReconciliationHistoryRow, UnclearedLineRow } from "./reconciliation-view";
import type { WarehouseRow, ItemRow, StockRow, MovementRow } from "./inventory-view";
import type { AssetRow } from "./fixed-assets-view";
import type { EmployeeRow, PayRunRow } from "./payroll-view";
import type { ExchangeRateRow } from "./exchange-rates-view";
import type { CashflowBucketRow } from "./cashflow-view";
import type { QuoteRow } from "./quotes-table";
import type { RecurringBillRow, RecurringInvoiceRow } from "./recurring-view";
import type { CreditNoteRow, OpenInvoiceOption } from "./credit-notes-view";
import type { PurchaseOrderRow } from "./purchase-orders-table";
import type { ExpenseClaimRow } from "./expense-claims-view";
import type { AuditLogRow } from "./audit-trail-view";
import type { TaxSettingsRow, PphFinalUmkmRow } from "./tax-view";
import type { CoretaxFilingRow } from "./coretax-filing-view";
import type { BankFeedConfigRow, BankFeedTransactionRow } from "./bank-feed-panel";
import type { MarketplaceConnectorConfigRow, MarketplaceSettlementRow } from "./marketplace-view";
import type { DeliveryProviderConfigRow, DeliverySettlementRow } from "./delivery-view";
import type { PaymentProviderConfigRow } from "./payment-settings-panel";
import { getCompanyEntitlements } from "@/lib/billing/server";
import { hasFeature } from "@/lib/billing/entitlements";

/**
 * "Accounting" — the full double-entry bookkeeping feature (Phase 10,
 * "add the accounting feature, like Accurate/Jurnal.id/Xero"): manual
 * Journal Entries, a General Ledger, and the three standard financial
 * statements (Trial Balance, Profit & Loss, Balance Sheet). Every posting
 * everywhere else in the app (Company Budget Level's "log spend", CSV
 * imports) funnels through the same postJournalEntry() ledger, so this
 * page is simply the direct, general-purpose view onto that same data —
 * see src/lib/ledger.ts.
 */
export default async function AccountingPage({
  searchParams,
}: {
  searchParams: Promise<{ fy?: string }>;
}) {
  const { fy } = await searchParams;
  const session = await requireSession();
  const { companyId } = session.user;
  const { lang, t } = await getServerI18n();
  const fiscalYear = fy && /^\d{4}$/.test(fy) ? fy : String(new Date().getFullYear());
  const entitlements = companyId ? await getCompanyEntitlements(companyId) : null;
  const canUsePayroll = Boolean(entitlements && hasFeature(entitlements, "payroll"));
  const canUseIntegrations = Boolean(entitlements && hasFeature(entitlements, "integrations"));

  const allAccounts = companyId
    ? await db
        .select()
        .from(chartOfAccounts)
        .where(eq(chartOfAccounts.companyId, companyId))
        .orderBy(chartOfAccounts.sortOrder, chartOfAccounts.code)
    : [];
  const accounts = allAccounts.filter((a) => a.isActive);
  const accountById = new Map(allAccounts.map((a) => [a.id, a]));
  const localizedAccountName = (account: { nameEn: string; nameId: string }) =>
    lang === "id" ? account.nameId : account.nameEn;

  const accountOptions: AccountOption[] = accounts.map((a) => ({
    id: a.id,
    code: a.code,
    nameEn: a.nameEn,
    nameId: a.nameId,
    accountType: a.accountType as AccountOption["accountType"],
  }));

  // ---------- Journal Entries (most recent first) ----------
  const entriesRaw = companyId
    ? await db
        .select()
        .from(journalEntries)
        .where(eq(journalEntries.companyId, companyId))
        .orderBy(desc(journalEntries.entryDate), desc(journalEntries.id))
        .limit(300)
    : [];

  const entryIds = entriesRaw.map((e) => e.id);
  const linesRaw = entryIds.length
    ? await db
        .select()
        .from(journalEntryLines)
        .where(inArray(journalEntryLines.journalEntryId, entryIds))
        .orderBy(journalEntryLines.sortOrder)
    : [];

  const linesByEntry = new Map<number, typeof linesRaw>();
  for (const line of linesRaw) {
    const arr = linesByEntry.get(line.journalEntryId) ?? [];
    arr.push(line);
    linesByEntry.set(line.journalEntryId, arr);
  }

  const entries: JournalEntryRow[] = entriesRaw.map((e) => {
    const lines = (linesByEntry.get(e.id) ?? []).map((l) => {
      const account = accountById.get(l.coaAccountId);
      return {
        coaAccountId: l.coaAccountId,
        code: account?.code ?? "?",
        nameEn: account?.nameEn ?? translate("en", "acctCore.fallback.unknownAccount"),
        nameId: account?.nameId ?? translate("id", "acctCore.fallback.unknownAccount"),
        debitCents: l.debitCents,
        creditCents: l.creditCents,
        memo: l.memo,
      };
    });
    return {
      id: e.id,
      entryDate: e.entryDate,
      memo: e.memo,
      source: e.source,
      status: e.status,
      lines,
      totalCents: lines.reduce((sum, l) => sum + l.debitCents, 0),
    };
  });

  // ---------- General Ledger: only lines from Posted entries ----------
  const ledgerLines: LedgerLineRow[] = entries
    .filter((e) => e.status === "Posted")
    .flatMap((e) =>
      e.lines.map((l) => ({
        entryId: e.id,
        entryDate: e.entryDate,
        entryMemo: e.memo,
        coaAccountId: l.coaAccountId,
        debitCents: l.debitCents,
        creditCents: l.creditCents,
        memo: l.memo,
      })),
    );

  // ---------- Reports: Trial Balance / Profit & Loss / Balance Sheet ----------
  // Computed by the shared loadFinancialStatements() (src/lib/financial-
  // statements.ts, extracted for task #131's SAK EMKM export to reuse
  // verbatim), restricted to this fiscal year, so every view of
  // "actuals" in the app always agrees with the others by construction.
  const { trialBalance, revenueRows, expenseRows, netIncomeCents, assetRows, liabilityRows, equityRows } = companyId
    ? await loadFinancialStatements(companyId, fiscalYear)
    : { trialBalance: [], revenueRows: [], expenseRows: [], netIncomeCents: 0, assetRows: [], liabilityRows: [], equityRows: [] };

  // accountBalances() below is still needed directly for Budget vs
  // Actual, which reads the same FY-scoped map by coaAccountId.
  const accountIds = accounts.map((a) => a.id);
  const balances =
    companyId && accountIds.length
      ? await accountBalances(db, {
          companyId,
          accountIds,
          fromDate: `${fiscalYear}-01-01`,
          toDate: `${fiscalYear}-12-31`,
        })
      : new Map<number, { debitCents: number; creditCents: number }>();

  // ---------- Tier 3: Budget vs Actual (reads the existing Annual
  // Company Budget lines against the same FY-scoped `balances` map
  // Trial Balance/P&L/Balance Sheet above already computed) ----------
  const companyBudgetLinesRaw = companyId
    ? await db
        .select()
        .from(companyBudgetLines)
        .where(and(eq(companyBudgetLines.companyId, companyId), eq(companyBudgetLines.fiscalYear, fiscalYear)))
    : [];
  const budgetVsActual: BudgetVsActualRow[] = companyBudgetLinesRaw
    .map((line) => {
      const account = accountById.get(line.coaAccountId);
      if (!account) return null;
      const bal = balances.get(line.coaAccountId) ?? { debitCents: 0, creditCents: 0 };
      const actualCents = signedBalanceCents(account.accountType as AccountType, bal.debitCents, bal.creditCents);
      return { code: account.code, nameEn: account.nameEn, nameId: account.nameId, budgetCents: line.budgetCents, actualCents };
    })
    .filter((row): row is BudgetVsActualRow => row !== null)
    .sort((a, b) => a.code.localeCompare(b.code));

  // ---------- Task #131: SAK EMKM statement notes (Catatan) ----------
  const sakEmkmNotesText = companyId ? await loadSakEmkmNotesText(companyId, fiscalYear) : "";

  // ---------- Phase 11: Customers, Vendors, Invoices, Bills, Bank Reconciliation ----------
  const revenueAccountOptions = accountOptions.filter((a) => a.accountType === "Revenue");
  const expenseAccountOptions = accountOptions.filter((a) => a.accountType === "Expense");
  const bankAccountOptions = accountOptions.filter((a) => a.accountType === "Asset");

  const customerRows: ContactRow[] = companyId
    ? await db.select().from(customers).where(eq(customers.companyId, companyId)).orderBy(customers.name)
    : [];
  const vendorRows: ContactRow[] = companyId
    ? await db.select().from(vendors).where(eq(vendors.companyId, companyId)).orderBy(vendors.name)
    : [];
  const customerById = new Map(customerRows.map((c) => [c.id, c]));
  const vendorById = new Map(vendorRows.map((v) => [v.id, v]));

  // ---------- Phase 12: Inventory (warehouses, items, stock, movements) ----------
  const warehouseRowsRaw = companyId
    ? await db.select().from(warehouses).where(eq(warehouses.companyId, companyId)).orderBy(warehouses.name)
    : [];
  const warehouseRows: WarehouseRow[] = warehouseRowsRaw.map((w) => ({ id: w.id, name: w.name, isActive: w.isActive, address: w.address, phone: w.phone, kioskToken: w.kioskToken }));
  const warehouseById = new Map(warehouseRowsRaw.map((w) => [w.id, w]));

  const inventoryItemRowsRaw = companyId
    ? await db.select().from(inventoryItems).where(eq(inventoryItems.companyId, companyId)).orderBy(inventoryItems.sku)
    : [];
  const inventoryItemById = new Map(inventoryItemRowsRaw.map((i) => [i.id, i]));
  const inventoryItemRows: ItemRow[] = inventoryItemRowsRaw.map((i) => {
    const invAccount = accountById.get(i.inventoryAccountId);
    const cogsAccount = accountById.get(i.cogsAccountId);
    return {
      id: i.id,
      sku: i.sku,
      name: i.name,
      unit: i.unit,
      isActive: i.isActive,
      inventoryAccountCode: invAccount?.code ?? "?",
      inventoryAccountName: invAccount ? localizedAccountName(invAccount) : t("acctCore.fallback.unknownAccount"),
      cogsAccountCode: cogsAccount?.code ?? "?",
      cogsAccountName: cogsAccount ? localizedAccountName(cogsAccount) : t("acctCore.fallback.unknownAccount"),
    };
  });

  const itemIds = inventoryItemRowsRaw.map((i) => i.id);
  const stockRowsRaw = itemIds.length
    ? await db.select().from(inventoryStock).where(inArray(inventoryStock.itemId, itemIds))
    : [];
  const stockRows: StockRow[] = stockRowsRaw
    .filter((s) => s.quantityOnHand !== 0)
    .map((s) => {
      const item = inventoryItemById.get(s.itemId);
      const warehouse = warehouseById.get(s.warehouseId);
      return {
        itemId: s.itemId,
        itemSku: item?.sku ?? "?",
        itemName: item?.name ?? t("acctCore.fallback.unknownItem"),
        unit: item?.unit ?? "pcs",
        warehouseId: s.warehouseId,
        warehouseName: warehouse?.name ?? t("acctCore.fallback.unknownWarehouse"),
        quantityOnHand: s.quantityOnHand,
        averageCostCents: s.averageCostCents,
      };
    });

  const movementsRaw = companyId
    ? await db
        .select()
        .from(inventoryMovements)
        .where(eq(inventoryMovements.companyId, companyId))
        .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id))
        .limit(100)
    : [];
  const movementRows: MovementRow[] = movementsRaw.map((m) => {
    const item = inventoryItemById.get(m.itemId);
    const warehouse = warehouseById.get(m.warehouseId);
    return {
      id: m.id,
      createdAt: m.createdAt.toISOString(),
      itemSku: item?.sku ?? "?",
      warehouseName: warehouse?.name ?? t("acctCore.fallback.unknownWarehouse"),
      movementType: m.movementType,
      quantity: m.quantity,
      unitCostCents: m.unitCostCents,
      totalCostCents: m.totalCostCents,
      referenceType: m.referenceType,
      memo: m.memo,
    };
  });

  const invoicesRaw = companyId
    ? await db
        .select()
        .from(invoices)
        .where(eq(invoices.companyId, companyId))
        .orderBy(desc(invoices.issueDate), desc(invoices.id))
    : [];
  const invoiceIds = invoicesRaw.map((i) => i.id);
  const invoiceLinesRaw = invoiceIds.length
    ? await db.select().from(invoiceLines).where(inArray(invoiceLines.invoiceId, invoiceIds)).orderBy(invoiceLines.sortOrder)
    : [];
  const invoicePaymentsRaw = invoiceIds.length
    ? await db.select().from(invoicePayments).where(inArray(invoicePayments.invoiceId, invoiceIds)).orderBy(invoicePayments.paymentDate)
    : [];
  const invoiceLinesByInvoice = new Map<number, typeof invoiceLinesRaw>();
  for (const l of invoiceLinesRaw) {
    const arr = invoiceLinesByInvoice.get(l.invoiceId) ?? [];
    arr.push(l);
    invoiceLinesByInvoice.set(l.invoiceId, arr);
  }
  const invoicePaymentsByInvoice = new Map<number, typeof invoicePaymentsRaw>();
  for (const p of invoicePaymentsRaw) {
    const arr = invoicePaymentsByInvoice.get(p.invoiceId) ?? [];
    arr.push(p);
    invoicePaymentsByInvoice.set(p.invoiceId, arr);
  }

  // Phase 17 (Credit Notes): every invoice's "paid" figure includes any
  // credit note already allocated against it, not just cash payments —
  // see src/lib/ar.ts. Fetched here so it can feed both the Invoices tab
  // and the Cash Flow forecast below.
  const creditApplicationsRaw = invoiceIds.length
    ? await db
        .select({ invoiceId: creditNoteApplications.invoiceId, total: sql<string>`COALESCE(SUM(${creditNoteApplications.amountCents}), 0)` })
        .from(creditNoteApplications)
        .where(inArray(creditNoteApplications.invoiceId, invoiceIds))
        .groupBy(creditNoteApplications.invoiceId)
    : [];
  const creditedCentsByInvoice = new Map(creditApplicationsRaw.map((r) => [r.invoiceId, Number(r.total)]));

  // ---------- Phase 20: Coretax e-Faktur documents ----------
  const efakturRaw = invoiceIds.length
    ? await db.select().from(efakturDocuments).where(inArray(efakturDocuments.invoiceId, invoiceIds)).orderBy(efakturDocuments.id)
    : [];
  const efakturByInvoice = new Map<number, typeof efakturRaw>();
  for (const d of efakturRaw) {
    const arr = efakturByInvoice.get(d.invoiceId) ?? [];
    arr.push(d);
    efakturByInvoice.set(d.invoiceId, arr);
  }
  // ---------- Phase 20: QRIS payment requests ----------
  const paymentRequestsRaw = invoiceIds.length
    ? await db.select().from(paymentRequests).where(inArray(paymentRequests.invoiceId, invoiceIds)).orderBy(desc(paymentRequests.id))
    : [];
  const paymentRequestsByInvoice = new Map<number, typeof paymentRequestsRaw>();
  for (const pr of paymentRequestsRaw) {
    const arr = paymentRequestsByInvoice.get(pr.invoiceId) ?? [];
    arr.push(pr);
    paymentRequestsByInvoice.set(pr.invoiceId, arr);
  }

  const invoiceByIdForEfaktur = new Map(invoicesRaw.map((i) => [i.id, i]));
  const coretaxFilings: CoretaxFilingRow[] = efakturRaw
    .map((d) => {
      const invoice = invoiceByIdForEfaktur.get(d.invoiceId);
      return {
        id: d.id,
        invoiceNumber: invoice?.invoiceNumber ?? "?",
        customerName: invoice
          ? (customerById.get(invoice.customerId)?.name ?? t("acctCore.fallback.unknownCustomer"))
          : t("acctCore.fallback.unknownCustomer"),
        status: d.status,
        transactionCode: d.transactionCode,
        fakturNumber: d.fakturNumber,
        dppCents: d.dppCents,
        ppnCents: d.ppnCents,
        filedAt: d.filedAt ? d.filedAt.toISOString() : null,
      };
    })
    .sort((a, b) => b.id - a.id);

  const invoiceRows: InvoiceRow[] = invoicesRaw.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    customerName: customerById.get(inv.customerId)?.name ?? t("acctCore.fallback.unknownCustomer"),
    customerEmail: customerById.get(inv.customerId)?.email ?? null,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    memo: inv.memo,
    subtotalCents: inv.subtotalCents,
    ppnCents: inv.ppnCents,
    totalCents: inv.totalCents,
    status: inv.status,
    currency: inv.currency,
    foreignTotalCents: inv.foreignTotalCents,
    stampDutyStamped: inv.stampDutyStamped,
    stampDutyStampedAt: inv.stampDutyStampedAt ? inv.stampDutyStampedAt.toISOString() : null,
    creditedCents: creditedCentsByInvoice.get(inv.id) ?? 0,
    efaktur: (efakturByInvoice.get(inv.id) ?? []).map((d) => ({
      id: d.id,
      status: d.status,
      transactionCode: d.transactionCode,
      fakturNumber: d.fakturNumber,
      buyerNpwp: d.buyerNpwp,
      buyerNik: d.buyerNik,
      dppCents: d.dppCents,
      ppnCents: d.ppnCents,
      payloadJson: d.payloadJson,
      filedAt: d.filedAt ? d.filedAt.toISOString() : null,
      replacesEfakturId: d.replacesEfakturId,
    })),
    paymentRequests: (paymentRequestsByInvoice.get(inv.id) ?? []).map((pr) => ({
      id: pr.id,
      provider: pr.provider,
      amountCents: pr.amountCents,
      status: pr.status,
      qrImageDataUrl: pr.qrImageDataUrl,
      expiresAt: pr.expiresAt.toISOString(),
    })),
    lines: (invoiceLinesByInvoice.get(inv.id) ?? []).map((l) => {
      const account = accountById.get(l.revenueAccountId);
      const item = l.itemId ? inventoryItemById.get(l.itemId) : undefined;
      return {
        description: l.description,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
        amountCents: l.amountCents,
        revenueAccountId: l.revenueAccountId,
        itemId: l.itemId,
        warehouseId: l.warehouseId,
        accountCode: account?.code ?? "?",
        accountName: item
          ? t("acctCore.line.accountWithItem", {
              account: account ? localizedAccountName(account) : t("accountType.Revenue"),
              sku: item.sku,
            })
          : account
            ? localizedAccountName(account)
            : t("acctCore.fallback.unknownAccount"),
      };
    }),
    payments: (invoicePaymentsByInvoice.get(inv.id) ?? []).map((p) => {
      const account = accountById.get(p.depositToAccountId);
      return {
        id: p.id,
        paymentDate: p.paymentDate,
        amountCents: p.amountCents,
        accountCode: account?.code ?? "?",
        accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount"),
      };
    }),
  }));

  const billsRaw = companyId
    ? await db
        .select()
        .from(bills)
        .where(eq(bills.companyId, companyId))
        .orderBy(desc(bills.billDate), desc(bills.id))
    : [];
  const billIds = billsRaw.map((b) => b.id);
  const billLinesRaw = billIds.length
    ? await db.select().from(billLines).where(inArray(billLines.billId, billIds)).orderBy(billLines.sortOrder)
    : [];
  const billPaymentsRaw = billIds.length
    ? await db.select().from(billPayments).where(inArray(billPayments.billId, billIds)).orderBy(billPayments.paymentDate)
    : [];
  const billLinesByBill = new Map<number, typeof billLinesRaw>();
  for (const l of billLinesRaw) {
    const arr = billLinesByBill.get(l.billId) ?? [];
    arr.push(l);
    billLinesByBill.set(l.billId, arr);
  }
  const billPaymentsByBill = new Map<number, typeof billPaymentsRaw>();
  for (const p of billPaymentsRaw) {
    const arr = billPaymentsByBill.get(p.billId) ?? [];
    arr.push(p);
    billPaymentsByBill.set(p.billId, arr);
  }

  const billRows: BillRow[] = billsRaw.map((bill) => ({
    id: bill.id,
    billNumber: bill.billNumber,
    vendorName: vendorById.get(bill.vendorId)?.name ?? t("acctCore.fallback.unknownVendor"),
    vendorEmail: vendorById.get(bill.vendorId)?.email ?? null,
    billDate: bill.billDate,
    dueDate: bill.dueDate,
    memo: bill.memo,
    subtotalCents: bill.subtotalCents,
    ppnCents: bill.ppnCents,
    totalCents: bill.totalCents,
    status: bill.status,
    currency: bill.currency,
    foreignTotalCents: bill.foreignTotalCents,
    pph23Applicable: bill.pph23Applicable,
    pph23Cents: bill.pph23Cents,
    netPayableCents: bill.netPayableCents,
    stampDutyStamped: bill.stampDutyStamped,
    stampDutyStampedAt: bill.stampDutyStampedAt ? bill.stampDutyStampedAt.toISOString() : null,
    lines: (billLinesByBill.get(bill.id) ?? []).map((l) => {
      if (l.itemId) {
        const item = inventoryItemById.get(l.itemId);
        const invAccount = item ? accountById.get(item.inventoryAccountId) : undefined;
        return {
          description: l.description,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          amountCents: l.amountCents,
          accountCode: invAccount?.code ?? "?",
          accountName: item
            ? t("acctCore.line.accountWithItem", {
                account: invAccount ? localizedAccountName(invAccount) : t("acctCore.fallback.inventoryAccount"),
                sku: item.sku,
              })
            : t("acctCore.fallback.unknownItem"),
        };
      }
      const account = l.expenseAccountId ? accountById.get(l.expenseAccountId) : undefined;
      return {
        description: l.description,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
        amountCents: l.amountCents,
        accountCode: account?.code ?? "?",
        accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount"),
      };
    }),
    payments: (billPaymentsByBill.get(bill.id) ?? []).map((p) => {
      const account = accountById.get(p.paidFromAccountId);
      return {
        id: p.id,
        paymentDate: p.paymentDate,
        amountCents: p.amountCents,
        accountCode: account?.code ?? "?",
        accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount"),
      };
    }),
  }));

  // Uncleared lines on every Asset (bank/cash) account, for Bank
  // Reconciliation's client-side matching — amountCents is signed so it
  // lines up directly with a CSV statement row's sign convention (debit
  // to the bank account = money in = positive).
  const bankAccountIds = bankAccountOptions.map((a) => a.id);
  const unclearedLinesRaw =
    companyId && bankAccountIds.length
      ? await db
          .select({
            id: journalEntryLines.id,
            coaAccountId: journalEntryLines.coaAccountId,
            debitCents: journalEntryLines.debitCents,
            creditCents: journalEntryLines.creditCents,
            lineMemo: journalEntryLines.memo,
            entryDate: journalEntries.entryDate,
            entryMemo: journalEntries.memo,
          })
          .from(journalEntryLines)
          .innerJoin(journalEntries, eq(journalEntryLines.journalEntryId, journalEntries.id))
          .where(
            and(
              eq(journalEntries.companyId, companyId),
              eq(journalEntries.status, "Posted"),
              inArray(journalEntryLines.coaAccountId, bankAccountIds),
              isNull(journalEntryLines.clearedAt),
            ),
          )
          .orderBy(journalEntries.entryDate)
      : [];

  const unclearedLinesByAccount: Record<number, UnclearedLineRow[]> = {};
  for (const line of unclearedLinesRaw) {
    const arr = unclearedLinesByAccount[line.coaAccountId] ?? [];
    arr.push({
      id: line.id,
      entryDate: line.entryDate,
      memo: line.lineMemo || line.entryMemo,
      amountCents: line.debitCents > 0 ? line.debitCents : -line.creditCents,
    });
    unclearedLinesByAccount[line.coaAccountId] = arr;
  }

  const reconciliationHistoryRaw = companyId
    ? await db
        .select()
        .from(bankReconciliations)
        .where(eq(bankReconciliations.companyId, companyId))
        .orderBy(desc(bankReconciliations.statementDate), desc(bankReconciliations.id))
        .limit(50)
    : [];
  const bankReconciliationHistory: ReconciliationHistoryRow[] = reconciliationHistoryRaw.map((h) => {
    const account = accountById.get(h.coaAccountId);
    return {
      id: h.id,
      accountCode: account?.code ?? "?",
      accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount"),
      statementDate: h.statementDate,
      statementEndingBalanceCents: h.statementEndingBalanceCents,
      clearedCount: h.clearedCount,
    };
  });

  // ---------- Tier 2: Live bank feeds ----------
  const bankFeedConfigsRaw = companyId
    ? await db.select().from(bankFeedProviderConfigs).where(eq(bankFeedProviderConfigs.companyId, companyId))
    : [];
  const bankFeedConfigs: BankFeedConfigRow[] = bankFeedConfigsRaw.map((c) => ({
    coaAccountId: c.coaAccountId,
    provider: c.provider,
    bankName: c.bankName,
    accountNumberMasked: c.accountNumberMasked,
    isActive: c.isActive,
    lastSyncedAt: c.lastSyncedAt ? c.lastSyncedAt.toISOString() : null,
  }));

  const bankFeedTransactionsRaw =
    companyId && bankAccountIds.length
      ? await db
          .select()
          .from(bankFeedTransactions)
          .where(
            and(
              eq(bankFeedTransactions.companyId, companyId),
              inArray(bankFeedTransactions.coaAccountId, bankAccountIds),
              eq(bankFeedTransactions.status, "Unmatched"),
            ),
          )
          .orderBy(bankFeedTransactions.transactionDate)
      : [];
  const bankFeedTransactionsByAccount: Record<number, BankFeedTransactionRow[]> = {};
  for (const t of bankFeedTransactionsRaw) {
    const arr = bankFeedTransactionsByAccount[t.coaAccountId] ?? [];
    arr.push({ id: t.id, transactionDate: t.transactionDate, description: t.description, amountCents: t.amountCents });
    bankFeedTransactionsByAccount[t.coaAccountId] = arr;
  }

  // ---------- Phase 13: Fixed Assets & Depreciation ----------
  const fixedAssetRowsRaw = companyId
    ? await db.select().from(fixedAssets).where(eq(fixedAssets.companyId, companyId)).orderBy(desc(fixedAssets.acquisitionDate), desc(fixedAssets.id))
    : [];
  const assetIds = fixedAssetRowsRaw.map((a) => a.id);
  const depreciationTotalsRaw = assetIds.length
    ? await db
        .select({ assetId: depreciationEntries.assetId, total: sql<string>`COALESCE(SUM(${depreciationEntries.amountCents}), 0)` })
        .from(depreciationEntries)
        .where(inArray(depreciationEntries.assetId, assetIds))
        .groupBy(depreciationEntries.assetId)
    : [];
  const depreciationTotalByAsset = new Map(depreciationTotalsRaw.map((r) => [r.assetId, Number(r.total)]));
  const fixedAssetRows: AssetRow[] = fixedAssetRowsRaw.map((a) => {
    const assetAccount = accountById.get(a.assetAccountId);
    const accumAccount = accountById.get(a.accumulatedDepreciationAccountId);
    const expenseAccount = accountById.get(a.depreciationExpenseAccountId);
    return {
      id: a.id,
      name: a.name,
      assetAccountCode: assetAccount?.code ?? "?",
      assetAccountName: assetAccount
        ? localizedAccountName(assetAccount)
        : t("acctCore.fallback.unknownAccount"),
      accumulatedDepreciationAccountCode: accumAccount?.code ?? "?",
      accumulatedDepreciationAccountName: accumAccount
        ? localizedAccountName(accumAccount)
        : t("acctCore.fallback.unknownAccount"),
      depreciationExpenseAccountCode: expenseAccount?.code ?? "?",
      depreciationExpenseAccountName: expenseAccount
        ? localizedAccountName(expenseAccount)
        : t("acctCore.fallback.unknownAccount"),
      acquisitionDate: a.acquisitionDate,
      acquisitionCostCents: a.acquisitionCostCents,
      usefulLifeMonths: a.usefulLifeMonths,
      salvageValueCents: a.salvageValueCents,
      status: a.status,
      accumulatedDepreciationCents: depreciationTotalByAsset.get(a.id) ?? 0,
    };
  });

  // ---------- Phase 14: Basic Payroll ----------
  const employeeRowsRaw = companyId
    ? await db.select().from(employees).where(eq(employees.companyId, companyId)).orderBy(employees.name)
    : [];
  const employeeRows: EmployeeRow[] = employeeRowsRaw.map((e) => ({
    id: e.id,
    name: e.name,
    email: e.email,
    position: e.position,
    baseSalaryCents: e.baseSalaryCents,
    isActive: e.isActive,
    npwp: e.npwp,
    ptkpStatus: e.ptkpStatus,
  }));
  const employeeById2 = new Map(employeeRowsRaw.map((e) => [e.id, e]));

  const payRunsRaw = companyId && canUsePayroll
    ? await db.select().from(payRuns).where(eq(payRuns.companyId, companyId)).orderBy(desc(payRuns.payDate), desc(payRuns.id))
    : [];
  const payRunIds = payRunsRaw.map((p) => p.id);
  const payslipsRaw = payRunIds.length
    ? await db.select().from(payslips).where(inArray(payslips.payRunId, payRunIds))
    : [];
  const payRunPaymentsRaw = payRunIds.length
    ? await db.select().from(payRunPayments).where(inArray(payRunPayments.payRunId, payRunIds)).orderBy(payRunPayments.paymentDate)
    : [];
  const payslipsByRun = new Map<number, typeof payslipsRaw>();
  for (const p of payslipsRaw) {
    const arr = payslipsByRun.get(p.payRunId) ?? [];
    arr.push(p);
    payslipsByRun.set(p.payRunId, arr);
  }
  const paymentsByRun = new Map<number, typeof payRunPaymentsRaw>();
  for (const p of payRunPaymentsRaw) {
    const arr = paymentsByRun.get(p.payRunId) ?? [];
    arr.push(p);
    paymentsByRun.set(p.payRunId, arr);
  }
  const payRunRows: PayRunRow[] = payRunsRaw.map((pr) => ({
    id: pr.id,
    periodLabel: pr.periodLabel,
    payDate: pr.payDate,
    totalGrossCents: pr.totalGrossCents,
    totalDeductionsCents: pr.totalDeductionsCents,
    totalPph21Cents: pr.totalPph21Cents,
    totalNetCents: pr.totalNetCents,
    status: pr.status,
    payslips: (payslipsByRun.get(pr.id) ?? []).map((p) => ({
      employeeName: employeeById2.get(p.employeeId)?.name ?? t("acctCore.fallback.unknownEmployee"),
      grossCents: p.grossCents,
      deductionsCents: p.deductionsCents,
      pph21Cents: p.pph21Cents,
      netCents: p.netCents,
      notes: p.notes,
    })),
    payments: (paymentsByRun.get(pr.id) ?? []).map((p) => {
      const account = accountById.get(p.paidFromAccountId);
      return {
        id: p.id,
        paymentDate: p.paymentDate,
        amountCents: p.amountCents,
        accountCode: account?.code ?? "?",
        accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount"),
      };
    }),
  }));

  // ---------- Phase 15: Multi-currency (exchange rate history) ----------
  const exchangeRateRowsRaw = companyId
    ? await db
        .select()
        .from(exchangeRates)
        .where(eq(exchangeRates.companyId, companyId))
        .orderBy(desc(exchangeRates.rateDate), exchangeRates.currency)
        .limit(200)
    : [];
  const exchangeRateRows: ExchangeRateRow[] = exchangeRateRowsRaw.map((r) => ({
    id: r.id,
    currency: r.currency,
    rateDate: r.rateDate,
    rateToIdrMicros: r.rateToIdrMicros,
    source: r.source,
  }));

  // ---------- Phase 16: Cash-flow forecasting (no new schema) ----------
  // Current combined bank/cash balance (all-time, no fiscal-year bound)
  // projected forward against unpaid invoice inflows and unpaid bill
  // outflows, bucketed by due date: Overdue, then the current + next 3
  // calendar months, then Beyond.
  const cashAccountIds = bankAccountOptions.map((a) => a.id);
  const cashBalances =
    companyId && cashAccountIds.length ? await accountBalances(db, { companyId, accountIds: cashAccountIds }) : new Map<number, { debitCents: number; creditCents: number }>();
  const currentCashCents = bankAccountOptions.reduce((sum, a) => {
    const bal = cashBalances.get(a.id) ?? { debitCents: 0, creditCents: 0 };
    return sum + signedBalanceCents("Asset", bal.debitCents, bal.creditCents);
  }, 0);

  const todayDate = new Date();
  const todayStr = todayDate.toISOString().slice(0, 10);
  function monthBounds(offset: number): { start: string; end: string; label: string } {
    const d = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + offset, 1));
    const start = d.toISOString().slice(0, 10);
    const endDate = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    const end = endDate.toISOString().slice(0, 10);
    const label = d.toLocaleDateString(lang === "id" ? "id-ID" : "en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    return { start, end, label };
  }
  const month0 = monthBounds(0);
  const month1 = monthBounds(1);
  const month2 = monthBounds(2);
  const month3 = monthBounds(3);

  const buckets: { key: string; label: string; inflowCents: number; outflowCents: number }[] = [
    { key: "overdue", label: t("acctCore.cashflow.overdue"), inflowCents: 0, outflowCents: 0 },
    { key: "month0", label: month0.label, inflowCents: 0, outflowCents: 0 },
    { key: "month1", label: month1.label, inflowCents: 0, outflowCents: 0 },
    { key: "month2", label: month2.label, inflowCents: 0, outflowCents: 0 },
    { key: "month3", label: month3.label, inflowCents: 0, outflowCents: 0 },
    { key: "beyond", label: t("acctCore.cashflow.beyond"), inflowCents: 0, outflowCents: 0 },
  ];
  function bucketForDate(dueDate: string) {
    if (dueDate < todayStr) return buckets[0];
    if (dueDate <= month0.end) return buckets[1];
    if (dueDate <= month1.end) return buckets[2];
    if (dueDate <= month2.end) return buckets[3];
    if (dueDate <= month3.end) return buckets[4];
    return buckets[5];
  }

  for (const inv of invoiceRows) {
    if (inv.status === "Paid" || inv.status === "Voided") continue;
    const paid = inv.payments.reduce((s, p) => s + p.amountCents, 0) + inv.creditedCents;
    const remaining = inv.totalCents - paid;
    if (remaining <= 0) continue;
    bucketForDate(inv.dueDate).inflowCents += remaining;
  }
  for (const bill of billRows) {
    if (bill.status === "Paid" || bill.status === "Voided") continue;
    const paid = bill.payments.reduce((s, p) => s + p.amountCents, 0);
    // netPayableCents (not totalCents) — a PPh 23 withholding never
    // leaves as cash, so it shouldn't show up as a forecast outflow.
    const remaining = bill.netPayableCents - paid;
    if (remaining <= 0) continue;
    bucketForDate(bill.dueDate).outflowCents += remaining;
  }

  let runningCashCents = currentCashCents;
  const cashflowBuckets: CashflowBucketRow[] = buckets.map((b) => {
    const netCents = b.inflowCents - b.outflowCents;
    runningCashCents += netCents;
    return {
      key: b.key,
      label: b.label,
      inflowCents: b.inflowCents,
      outflowCents: b.outflowCents,
      netCents,
      projectedBalanceCents: runningCashCents,
    };
  });

  const invoiceById = new Map(invoicesRaw.map((i) => [i.id, i]));
  const billById = new Map(billsRaw.map((b) => [b.id, b]));

  // ---------- Phase 17: Quotes ----------
  const quotesRaw = companyId
    ? await db.select().from(quotes).where(eq(quotes.companyId, companyId)).orderBy(desc(quotes.issueDate), desc(quotes.id))
    : [];
  const quoteIds = quotesRaw.map((q) => q.id);
  const quoteLinesRaw = quoteIds.length ? await db.select().from(quoteLines).where(inArray(quoteLines.quoteId, quoteIds)).orderBy(quoteLines.sortOrder) : [];
  const quoteLinesByQuote = new Map<number, typeof quoteLinesRaw>();
  for (const l of quoteLinesRaw) {
    const arr = quoteLinesByQuote.get(l.quoteId) ?? [];
    arr.push(l);
    quoteLinesByQuote.set(l.quoteId, arr);
  }
  const quoteRows: QuoteRow[] = quotesRaw.map((q) => ({
    id: q.id,
    quoteNumber: q.quoteNumber,
    customerName: customerById.get(q.customerId)?.name ?? t("acctCore.fallback.unknownCustomer"),
    issueDate: q.issueDate,
    expiryDate: q.expiryDate,
    memo: q.memo,
    subtotalCents: q.subtotalCents,
    ppnCents: q.ppnCents,
    totalCents: q.totalCents,
    status: q.status,
    currency: q.currency,
    foreignTotalCents: q.foreignTotalCents,
    convertedInvoiceNumber: q.convertedInvoiceId ? (invoiceById.get(q.convertedInvoiceId)?.invoiceNumber ?? null) : null,
    lines: (quoteLinesByQuote.get(q.id) ?? []).map((l) => {
      const account = accountById.get(l.revenueAccountId);
      const item = l.itemId ? inventoryItemById.get(l.itemId) : undefined;
      return {
        description: l.description,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
        amountCents: l.amountCents,
        accountCode: account?.code ?? "?",
        accountName: item
          ? t("acctCore.line.accountWithItem", {
              account: account ? localizedAccountName(account) : t("accountType.Revenue"),
              sku: item.sku,
            })
          : account
            ? localizedAccountName(account)
            : t("acctCore.fallback.unknownAccount"),
      };
    }),
  }));

  // ---------- Phase 17/18: Recurring Invoices & Recurring Bills ----------
  const recurringInvoicesRaw = companyId
    ? await db.select().from(recurringInvoices).where(eq(recurringInvoices.companyId, companyId)).orderBy(recurringInvoices.templateName)
    : [];
  const riIds = recurringInvoicesRaw.map((r) => r.id);
  const riLinesRaw = riIds.length ? await db.select().from(recurringInvoiceLines).where(inArray(recurringInvoiceLines.recurringInvoiceId, riIds)).orderBy(recurringInvoiceLines.sortOrder) : [];
  const riRunCountsRaw = riIds.length
    ? await db
        .select({ recurringInvoiceId: recurringInvoiceRuns.recurringInvoiceId, count: sql<string>`COUNT(*)` })
        .from(recurringInvoiceRuns)
        .where(inArray(recurringInvoiceRuns.recurringInvoiceId, riIds))
        .groupBy(recurringInvoiceRuns.recurringInvoiceId)
    : [];
  const riRunCountById = new Map(riRunCountsRaw.map((r) => [r.recurringInvoiceId, Number(r.count)]));
  const riLinesByTemplate = new Map<number, typeof riLinesRaw>();
  for (const l of riLinesRaw) {
    const arr = riLinesByTemplate.get(l.recurringInvoiceId) ?? [];
    arr.push(l);
    riLinesByTemplate.set(l.recurringInvoiceId, arr);
  }
  const recurringInvoiceRows: RecurringInvoiceRow[] = recurringInvoicesRaw.map((r) => ({
    id: r.id,
    templateName: r.templateName,
    customerName: customerById.get(r.customerId)?.name ?? t("acctCore.fallback.unknownCustomer"),
    frequency: r.frequency,
    nextRunDate: r.nextRunDate,
    endDate: r.endDate,
    status: r.status,
    includePpn: r.includePpn,
    runsCount: riRunCountById.get(r.id) ?? 0,
    lines: (riLinesByTemplate.get(r.id) ?? []).map((l) => {
      const account = accountById.get(l.revenueAccountId);
      return { description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, accountCode: account?.code ?? "?", accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount") };
    }),
  }));

  const recurringBillsRaw = companyId
    ? await db.select().from(recurringBills).where(eq(recurringBills.companyId, companyId)).orderBy(recurringBills.templateName)
    : [];
  const rbIds = recurringBillsRaw.map((r) => r.id);
  const rbLinesRaw = rbIds.length ? await db.select().from(recurringBillLines).where(inArray(recurringBillLines.recurringBillId, rbIds)).orderBy(recurringBillLines.sortOrder) : [];
  const rbRunCountsRaw = rbIds.length
    ? await db
        .select({ recurringBillId: recurringBillRuns.recurringBillId, count: sql<string>`COUNT(*)` })
        .from(recurringBillRuns)
        .where(inArray(recurringBillRuns.recurringBillId, rbIds))
        .groupBy(recurringBillRuns.recurringBillId)
    : [];
  const rbRunCountById = new Map(rbRunCountsRaw.map((r) => [r.recurringBillId, Number(r.count)]));
  const rbLinesByTemplate = new Map<number, typeof rbLinesRaw>();
  for (const l of rbLinesRaw) {
    const arr = rbLinesByTemplate.get(l.recurringBillId) ?? [];
    arr.push(l);
    rbLinesByTemplate.set(l.recurringBillId, arr);
  }
  const recurringBillRows: RecurringBillRow[] = recurringBillsRaw.map((r) => ({
    id: r.id,
    templateName: r.templateName,
    vendorName: vendorById.get(r.vendorId)?.name ?? t("acctCore.fallback.unknownVendor"),
    frequency: r.frequency,
    nextRunDate: r.nextRunDate,
    endDate: r.endDate,
    status: r.status,
    includePpn: r.includePpn,
    runsCount: rbRunCountById.get(r.id) ?? 0,
    lines: (rbLinesByTemplate.get(r.id) ?? []).map((l) => {
      const account = accountById.get(l.expenseAccountId);
      return { description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, accountCode: account?.code ?? "?", accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount") };
    }),
  }));

  // ---------- Phase 17: Credit Notes ----------
  const creditNotesRaw = companyId
    ? await db.select().from(creditNotes).where(eq(creditNotes.companyId, companyId)).orderBy(desc(creditNotes.issueDate), desc(creditNotes.id))
    : [];
  const cnIds = creditNotesRaw.map((c) => c.id);
  const cnLinesRaw = cnIds.length ? await db.select().from(creditNoteLines).where(inArray(creditNoteLines.creditNoteId, cnIds)).orderBy(creditNoteLines.sortOrder) : [];
  const cnApplicationsRaw = cnIds.length ? await db.select().from(creditNoteApplications).where(inArray(creditNoteApplications.creditNoteId, cnIds)).orderBy(creditNoteApplications.appliedDate) : [];
  const cnRefundsRaw = cnIds.length ? await db.select().from(creditNoteRefunds).where(inArray(creditNoteRefunds.creditNoteId, cnIds)).orderBy(creditNoteRefunds.refundDate) : [];
  const cnLinesByNote = new Map<number, typeof cnLinesRaw>();
  for (const l of cnLinesRaw) {
    const arr = cnLinesByNote.get(l.creditNoteId) ?? [];
    arr.push(l);
    cnLinesByNote.set(l.creditNoteId, arr);
  }
  const cnApplicationsByNote = new Map<number, typeof cnApplicationsRaw>();
  for (const a of cnApplicationsRaw) {
    const arr = cnApplicationsByNote.get(a.creditNoteId) ?? [];
    arr.push(a);
    cnApplicationsByNote.set(a.creditNoteId, arr);
  }
  const cnRefundsByNote = new Map<number, typeof cnRefundsRaw>();
  for (const r of cnRefundsRaw) {
    const arr = cnRefundsByNote.get(r.creditNoteId) ?? [];
    arr.push(r);
    cnRefundsByNote.set(r.creditNoteId, arr);
  }
  const creditNoteRows: CreditNoteRow[] = creditNotesRaw.map((cn) => ({
    id: cn.id,
    creditNoteNumber: cn.creditNoteNumber,
    customerId: cn.customerId,
    customerName: customerById.get(cn.customerId)?.name ?? t("acctCore.fallback.unknownCustomer"),
    issueDate: cn.issueDate,
    memo: cn.memo,
    relatedInvoiceNumber: cn.relatedInvoiceId ? (invoiceById.get(cn.relatedInvoiceId)?.invoiceNumber ?? null) : null,
    subtotalCents: cn.subtotalCents,
    ppnCents: cn.ppnCents,
    totalCents: cn.totalCents,
    status: cn.status,
    lines: (cnLinesByNote.get(cn.id) ?? []).map((l) => {
      const account = accountById.get(l.revenueAccountId);
      return { description: l.description, quantity: l.quantity, unitPriceCents: l.unitPriceCents, amountCents: l.amountCents, accountCode: account?.code ?? "?", accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount") };
    }),
    applications: (cnApplicationsByNote.get(cn.id) ?? []).map((a) => ({
      id: a.id,
      invoiceNumber: invoiceById.get(a.invoiceId)?.invoiceNumber ?? t("acctCore.fallback.unknownInvoice"),
      amountCents: a.amountCents,
      appliedDate: a.appliedDate,
    })),
    refunds: (cnRefundsByNote.get(cn.id) ?? []).map((r) => {
      const account = accountById.get(r.paidFromAccountId);
      return { id: r.id, amountCents: r.amountCents, refundDate: r.refundDate, accountCode: account?.code ?? "?", accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount") };
    }),
  }));

  const invoiceCustomerId = new Map(invoicesRaw.map((i) => [i.id, i.customerId]));
  const customerInvoices: Record<number, { id: number; invoiceNumber: string }[]> = {};
  const openInvoicesByCustomer: Record<number, OpenInvoiceOption[]> = {};
  for (const inv of invoiceRows) {
    const custId = invoiceCustomerId.get(inv.id);
    if (custId === undefined) continue;
    if (inv.status !== "Voided") {
      (customerInvoices[custId] ??= []).push({ id: inv.id, invoiceNumber: inv.invoiceNumber });
    }
    if (inv.status !== "Voided" && inv.status !== "Paid") {
      const paid = inv.payments.reduce((s, p) => s + p.amountCents, 0) + inv.creditedCents;
      const remainingCents = inv.totalCents - paid;
      if (remainingCents > 0) (openInvoicesByCustomer[custId] ??= []).push({ id: inv.id, invoiceNumber: inv.invoiceNumber, remainingCents });
    }
  }

  // ---------- Phase 18: Purchase Orders ----------
  const purchaseOrdersRaw = companyId
    ? await db.select().from(purchaseOrders).where(eq(purchaseOrders.companyId, companyId)).orderBy(desc(purchaseOrders.issueDate), desc(purchaseOrders.id))
    : [];
  const poIds = purchaseOrdersRaw.map((p) => p.id);
  const poLinesRaw = poIds.length ? await db.select().from(purchaseOrderLines).where(inArray(purchaseOrderLines.purchaseOrderId, poIds)).orderBy(purchaseOrderLines.sortOrder) : [];
  const poLinesByPo = new Map<number, typeof poLinesRaw>();
  for (const l of poLinesRaw) {
    const arr = poLinesByPo.get(l.purchaseOrderId) ?? [];
    arr.push(l);
    poLinesByPo.set(l.purchaseOrderId, arr);
  }
  const purchaseOrderRows: PurchaseOrderRow[] = purchaseOrdersRaw.map((po) => ({
    id: po.id,
    poNumber: po.poNumber,
    vendorName: vendorById.get(po.vendorId)?.name ?? t("acctCore.fallback.unknownVendor"),
    issueDate: po.issueDate,
    expectedDate: po.expectedDate,
    memo: po.memo,
    subtotalCents: po.subtotalCents,
    ppnCents: po.ppnCents,
    totalCents: po.totalCents,
    status: po.status,
    currency: po.currency,
    foreignTotalCents: po.foreignTotalCents,
    convertedBillNumber: po.convertedBillId ? (billById.get(po.convertedBillId)?.billNumber ?? null) : null,
    lines: (poLinesByPo.get(po.id) ?? []).map((l) => {
      if (l.itemId) {
        const item = inventoryItemById.get(l.itemId);
        const invAccount = item ? accountById.get(item.inventoryAccountId) : undefined;
        return {
          description: l.description,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          amountCents: l.amountCents,
          accountLabel: item
            ? t("acctCore.line.accountWithItem", {
                account: invAccount ? localizedAccountName(invAccount) : t("acctCore.fallback.inventoryAccount"),
                sku: item.sku,
              })
            : t("acctCore.fallback.unknownItem"),
        };
      }
      const account = l.expenseAccountId ? accountById.get(l.expenseAccountId) : undefined;
      return {
        description: l.description,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
        amountCents: l.amountCents,
        accountLabel: account
          ? `${account.code} ${localizedAccountName(account)}`
          : t("acctCore.fallback.unknownAccount"),
      };
    }),
  }));

  // ---------- Phase 18: Expense Claims ----------
  const expenseClaimsRaw = companyId
    ? await db.select().from(expenseClaims).where(eq(expenseClaims.companyId, companyId)).orderBy(desc(expenseClaims.claimDate), desc(expenseClaims.id))
    : [];
  const ecIds = expenseClaimsRaw.map((c) => c.id);
  const ecLinesRaw = ecIds.length ? await db.select().from(expenseClaimLines).where(inArray(expenseClaimLines.expenseClaimId, ecIds)).orderBy(expenseClaimLines.sortOrder) : [];
  const ecReimbursementsRaw = ecIds.length
    ? await db.select().from(expenseClaimReimbursements).where(inArray(expenseClaimReimbursements.expenseClaimId, ecIds)).orderBy(expenseClaimReimbursements.paymentDate)
    : [];
  const ecLinesByClaim = new Map<number, typeof ecLinesRaw>();
  for (const l of ecLinesRaw) {
    const arr = ecLinesByClaim.get(l.expenseClaimId) ?? [];
    arr.push(l);
    ecLinesByClaim.set(l.expenseClaimId, arr);
  }
  const ecReimbursementsByClaim = new Map<number, typeof ecReimbursementsRaw>();
  for (const r of ecReimbursementsRaw) {
    const arr = ecReimbursementsByClaim.get(r.expenseClaimId) ?? [];
    arr.push(r);
    ecReimbursementsByClaim.set(r.expenseClaimId, arr);
  }
  const expenseClaimRows: ExpenseClaimRow[] = expenseClaimsRaw.map((c) => ({
    id: c.id,
    claimNumber: c.claimNumber,
    employeeName: employeeById2.get(c.employeeId)?.name ?? t("acctCore.fallback.unknownEmployee"),
    employeeEmail: employeeById2.get(c.employeeId)?.email ?? null,
    claimDate: c.claimDate,
    memo: c.memo,
    totalCents: c.totalCents,
    status: c.status,
    lines: (ecLinesByClaim.get(c.id) ?? []).map((l) => {
      const account = accountById.get(l.expenseAccountId);
      return { description: l.description, amountCents: l.amountCents, accountCode: account?.code ?? "?", accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount") };
    }),
    reimbursements: (ecReimbursementsByClaim.get(c.id) ?? []).map((r) => {
      const account = accountById.get(r.paidFromAccountId);
      return { id: r.id, paymentDate: r.paymentDate, amountCents: r.amountCents, accountCode: account?.code ?? "?", accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount") };
    }),
  }));

  // ---------- Phase 19: Audit Trail viewer ----------
  // Every feature already calls logAudit() on every write, so this needs
  // no new data collection — just the most recent window onto the same
  // audit_log table other views (Company Budget Level, per-project) also
  // read from.
  const auditLogRaw = companyId
    ? await db
        .select({
          id: auditLog.id,
          userName: auditLog.userName,
          action: auditLog.action,
          detail: auditLog.detail,
          createdAt: auditLog.createdAt,
        })
        .from(auditLog)
        .where(eq(auditLog.companyId, companyId))
        .orderBy(desc(auditLog.createdAt))
        .limit(500)
    : [];
  const auditLogRows: AuditLogRow[] = auditLogRaw.map((a) => ({
    id: a.id,
    userName: a.userName,
    action: a.action,
    detail: a.detail,
    createdAt: a.createdAt.toISOString(),
  }));

  // ---------- Phase 20: Tax settings + PPh Final UMKM ----------
  const [taxSettingsRaw] = companyId
    ? await db.select().from(companyTaxSettings).where(eq(companyTaxSettings.companyId, companyId)).limit(1)
    : [];
  const taxSettings: TaxSettingsRow = {
    npwp: taxSettingsRaw?.npwp ?? null,
    isPkp: taxSettingsRaw?.isPkp ?? false,
    pphFinalUmkmEnabled: taxSettingsRaw?.pphFinalUmkmEnabled ?? false,
  };

  const [paymentProviderConfigRaw] = companyId
    ? await db.select().from(paymentProviderConfigs).where(eq(paymentProviderConfigs.companyId, companyId)).limit(1)
    : [];
  const paymentProviderConfig: PaymentProviderConfigRow = {
    provider: paymentProviderConfigRaw?.provider ?? "mock",
    merchantName: paymentProviderConfigRaw?.merchantName ?? null,
    depositAccountId: paymentProviderConfigRaw?.depositAccountId ?? null,
    isActive: paymentProviderConfigRaw?.isActive ?? true,
  };

  const pphFinalUmkmRecordsRaw = companyId
    ? await db
        .select()
        .from(pphFinalUmkmRecords)
        .where(eq(pphFinalUmkmRecords.companyId, companyId))
        .orderBy(desc(pphFinalUmkmRecords.periodMonth))
    : [];
  const pphFinalUmkmRecordIds = pphFinalUmkmRecordsRaw.map((r) => r.id);
  const pphFinalUmkmPaymentsRaw = pphFinalUmkmRecordIds.length
    ? await db.select().from(pphFinalUmkmPayments).where(inArray(pphFinalUmkmPayments.recordId, pphFinalUmkmRecordIds)).orderBy(pphFinalUmkmPayments.paymentDate)
    : [];
  const pphFinalUmkmPaymentsByRecord = new Map<number, typeof pphFinalUmkmPaymentsRaw>();
  for (const p of pphFinalUmkmPaymentsRaw) {
    const arr = pphFinalUmkmPaymentsByRecord.get(p.recordId) ?? [];
    arr.push(p);
    pphFinalUmkmPaymentsByRecord.set(p.recordId, arr);
  }
  const pphFinalUmkmRows: PphFinalUmkmRow[] = pphFinalUmkmRecordsRaw.map((r) => ({
    id: r.id,
    periodMonth: r.periodMonth,
    grossRevenueCents: r.grossRevenueCents,
    taxRateBps: r.taxRateBps,
    taxCents: r.taxCents,
    status: r.status,
    payments: (pphFinalUmkmPaymentsByRecord.get(r.id) ?? []).map((p) => {
      const account = accountById.get(p.paidFromAccountId);
      return {
        id: p.id,
        paymentDate: p.paymentDate,
        amountCents: p.amountCents,
        accountCode: account?.code ?? "?",
        accountName: account ? localizedAccountName(account) : t("acctCore.fallback.unknownAccount"),
      };
    }),
  }));

  // ---------- Tier 2: Marketplace settlement sync ----------
  const marketplaceConfigsRaw = companyId && canUseIntegrations
    ? await db.select().from(marketplaceConnectorConfigs).where(eq(marketplaceConnectorConfigs.companyId, companyId))
    : [];
  const marketplaceConfigs: MarketplaceConnectorConfigRow[] = marketplaceConfigsRaw.map((c) => ({
    marketplace: c.marketplace as MarketplaceConnectorConfigRow["marketplace"],
    storeName: c.storeName,
    revenueAccountId: c.revenueAccountId,
    feeExpenseAccountId: c.feeExpenseAccountId,
    depositAccountId: c.depositAccountId,
    isActive: c.isActive,
    lastSyncedAt: c.lastSyncedAt ? c.lastSyncedAt.toISOString() : null,
  }));

  const marketplaceSettlementsRaw = companyId && canUseIntegrations
    ? await db
        .select()
        .from(marketplaceSettlements)
        .where(eq(marketplaceSettlements.companyId, companyId))
        .orderBy(desc(marketplaceSettlements.settlementDate), desc(marketplaceSettlements.id))
        .limit(200)
    : [];
  const marketplaceSettlementsByMarketplace: Record<string, MarketplaceSettlementRow[]> = {};
  for (const s of marketplaceSettlementsRaw) {
    const arr = marketplaceSettlementsByMarketplace[s.marketplace] ?? [];
    arr.push({
      id: s.id,
      marketplace: s.marketplace as MarketplaceSettlementRow["marketplace"],
      orderReference: s.orderReference,
      settlementDate: s.settlementDate,
      grossSalesCents: s.grossSalesCents,
      commissionFeeCents: s.commissionFeeCents,
      otherFeeCents: s.otherFeeCents,
      netPayoutCents: s.netPayoutCents,
      status: s.status,
    });
    marketplaceSettlementsByMarketplace[s.marketplace] = arr;
  }

  // ---------- Delivery-platform settlement sync (Phase 28) ----------
  const deliveryConfigsRaw = companyId && canUseIntegrations
    ? await db.select().from(deliveryProviderConfigs).where(eq(deliveryProviderConfigs.companyId, companyId))
    : [];
  const deliveryConfigs: DeliveryProviderConfigRow[] = deliveryConfigsRaw.map((c) => ({
    platform: c.platform as DeliveryProviderConfigRow["platform"],
    storeName: c.storeName,
    revenueAccountId: c.revenueAccountId,
    feeExpenseAccountId: c.feeExpenseAccountId,
    depositAccountId: c.depositAccountId,
    isActive: c.isActive,
    lastSyncedAt: c.lastSyncedAt ? c.lastSyncedAt.toISOString() : null,
  }));

  const deliverySettlementsRaw = companyId && canUseIntegrations
    ? await db
        .select()
        .from(deliverySettlements)
        .where(eq(deliverySettlements.companyId, companyId))
        .orderBy(desc(deliverySettlements.settlementDate), desc(deliverySettlements.id))
        .limit(200)
    : [];
  const deliverySettlementsByPlatform: Record<string, DeliverySettlementRow[]> = {};
  for (const s of deliverySettlementsRaw) {
    const arr = deliverySettlementsByPlatform[s.platform] ?? [];
    arr.push({
      id: s.id,
      platform: s.platform as DeliverySettlementRow["platform"],
      orderReference: s.orderReference,
      settlementDate: s.settlementDate,
      grossSalesCents: s.grossSalesCents,
      commissionFeeCents: s.commissionFeeCents,
      otherFeeCents: s.otherFeeCents,
      netPayoutCents: s.netPayoutCents,
      status: s.status,
    });
    deliverySettlementsByPlatform[s.platform] = arr;
  }

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader
        titleKey="page.accounting.title"
        descriptionKey="page.accounting.description"
        values={{ year: fiscalYear }}
        actions={<FiscalYearFilter action="/dashboard/accounting" fiscalYear={fiscalYear} />}
      />

      {accounts.length === 0 ? (
        <p className="rounded-lg border border-border p-8 text-center text-sm text-muted-foreground">
          {t("acctCore.page.chartSetupPrefix")}
          <Link href="/dashboard/annual-budget" className="text-primary underline">
            {t("acctCore.companyBudgetLevel")}
          </Link>
          {t("acctCore.page.chartSetupSuffix")}
        </p>
      ) : (
        <AccountingWorkspace
          fiscalYear={fiscalYear}
          accounts={accountOptions}
          entries={entries}
          ledgerLines={ledgerLines}
          trialBalance={trialBalance}
          revenueRows={revenueRows}
          expenseRows={expenseRows}
          netIncomeCents={netIncomeCents}
          assetRows={assetRows}
          liabilityRows={liabilityRows}
          equityRows={equityRows}
          customers={customerRows}
          vendors={vendorRows}
          invoices={invoiceRows}
          bills={billRows}
          revenueAccounts={revenueAccountOptions}
          expenseAccounts={expenseAccountOptions}
          bankAccounts={bankAccountOptions}
          bankReconciliationHistory={bankReconciliationHistory}
          unclearedLinesByAccount={unclearedLinesByAccount}
          warehouses={warehouseRows}
          inventoryItems={inventoryItemRows}
          stock={stockRows}
          movements={movementRows}
          fixedAssets={fixedAssetRows}
          employees={employeeRows}
          payRuns={payRunRows}
          exchangeRates={exchangeRateRows}
          currentCashCents={currentCashCents}
          cashflowBuckets={cashflowBuckets}
          quotes={quoteRows}
          recurringInvoices={recurringInvoiceRows}
          recurringBills={recurringBillRows}
          creditNotes={creditNoteRows}
          customerInvoices={customerInvoices}
          openInvoicesByCustomer={openInvoicesByCustomer}
          purchaseOrders={purchaseOrderRows}
          expenseClaims={expenseClaimRows}
          auditLogRows={auditLogRows}
          taxSettings={taxSettings}
          pphFinalUmkmRecords={pphFinalUmkmRows}
          coretaxFilings={coretaxFilings}
          paymentProviderConfig={paymentProviderConfig}
          bankFeedConfigs={bankFeedConfigs}
          bankFeedTransactionsByAccount={bankFeedTransactionsByAccount}
          marketplaceConfigs={marketplaceConfigs}
          marketplaceSettlementsByMarketplace={marketplaceSettlementsByMarketplace}
          deliveryConfigs={deliveryConfigs}
          deliverySettlementsByPlatform={deliverySettlementsByPlatform}
          budgetVsActual={budgetVsActual}
          sakEmkmNotesText={sakEmkmNotesText}
          currentUserRole={session.user.role}
          canUsePayroll={canUsePayroll}
          canUseIntegrations={canUseIntegrations}
        />
      )}
    </main>
  );
}
