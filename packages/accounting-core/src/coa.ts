import { eq } from "drizzle-orm";
import { chartOfAccounts } from "@nalara/db/schema";
import type { Tx } from "./budgeting";
import { COA_TEMPLATE_OPTIONS, type CoaTemplateKey } from "./coa-template-options";
export { COA_TEMPLATE_OPTIONS, type CoaTemplateKey } from "./coa-template-options";

export type AccountType = "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";

export type DefaultAccount = {
  code: string;
  nameEn: string;
  nameId: string;
  accountType: AccountType;
  category: string;
};

/**
 * Default Chart of Accounts for a new Nalara Finansial company, structured
 * per Indonesian financial accounting standards (PSAK — Pernyataan Standar
 * Akuntansi Keuangan) and current Indonesian tax regulation (UU HPP /
 * PMK — PPN, PPh 21/23/25/29 & Final, and the PP 23/2018 0.5% UMKM final
 * tax that most of this app's client businesses actually use).
 *
 * Base language is English (nameEn), per the project's language toggle
 * (src/lib/i18n.tsx) — nameId is the Indonesian label shown when a user
 * switches to ID, not a separate account.
 *
 * This is a starting template, not a fixed law: seedDefaultChartOfAccounts
 * below only inserts it for a company with zero existing accounts, and
 * every account can be edited, deactivated, or added to afterwards from
 * the Annual Budget Detail page. It is intentionally UMKM-scaled (54
 * accounts) rather than a full corporate CoA — PSAK's five statement
 * elements (Aset/Liabilitas/Ekuitas/Pendapatan/Beban) are all represented,
 * plus the Indonesian-specific tax accounts a compliant UMKM ledger needs.
 */
export const DEFAULT_CHART_OF_ACCOUNTS: DefaultAccount[] = [
  // ---------- ASET (Assets) ----------
  // Aset Lancar / Current Assets
  { code: "1101", nameEn: "Cash", nameId: "Kas", accountType: "Asset", category: "Current Asset" },
  { code: "1102", nameEn: "Bank Accounts", nameId: "Bank", accountType: "Asset", category: "Current Asset" },
  { code: "1103", nameEn: "Accounts Receivable", nameId: "Piutang Usaha", accountType: "Asset", category: "Current Asset" },
  { code: "1104", nameEn: "Other Receivables", nameId: "Piutang Lain-lain", accountType: "Asset", category: "Current Asset" },
  { code: "1105", nameEn: "Inventory", nameId: "Persediaan", accountType: "Asset", category: "Current Asset" },
  { code: "1106", nameEn: "Prepaid Expenses", nameId: "Biaya Dibayar di Muka", accountType: "Asset", category: "Current Asset" },
  { code: "1107", nameEn: "VAT Input (PPN Masukan)", nameId: "PPN Masukan", accountType: "Asset", category: "Tax" },
  { code: "1108", nameEn: "Advance Purchases", nameId: "Uang Muka Pembelian", accountType: "Asset", category: "Current Asset" },
  // Aset Tidak Lancar / Non-Current Assets
  { code: "1201", nameEn: "Land", nameId: "Tanah", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1202", nameEn: "Buildings", nameId: "Bangunan", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1203", nameEn: "Office Equipment", nameId: "Peralatan Kantor", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1204", nameEn: "Vehicles", nameId: "Kendaraan", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1205", nameEn: "Accumulated Depreciation", nameId: "Akumulasi Penyusutan", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1206", nameEn: "Intangible Assets", nameId: "Aset Tak Berwujud", accountType: "Asset", category: "Non-Current Asset" },

  // ---------- LIABILITAS (Liabilities) ----------
  // Liabilitas Jangka Pendek / Current Liabilities
  { code: "2101", nameEn: "Accounts Payable", nameId: "Utang Usaha", accountType: "Liability", category: "Current Liability" },
  { code: "2102", nameEn: "Short-Term Bank Loan", nameId: "Utang Bank Jangka Pendek", accountType: "Liability", category: "Current Liability" },
  { code: "2103", nameEn: "VAT Output (PPN Keluaran)", nameId: "PPN Keluaran", accountType: "Liability", category: "Tax" },
  { code: "2104", nameEn: "Income Tax Payable — Art. 21 (Employee)", nameId: "Utang PPh Pasal 21", accountType: "Liability", category: "Tax" },
  { code: "2105", nameEn: "Income Tax Payable — Art. 23 (Services)", nameId: "Utang PPh Pasal 23", accountType: "Liability", category: "Tax" },
  { code: "2106", nameEn: "Income Tax Payable — Art. 25/29 (Corporate)", nameId: "Utang PPh Pasal 25/29", accountType: "Liability", category: "Tax" },
  { code: "2107", nameEn: "Final Income Tax Payable (PP 23/2018)", nameId: "Utang PPh Final (PP 23/2018)", accountType: "Liability", category: "Tax" },
  { code: "2108", nameEn: "Accrued Expenses", nameId: "Beban yang Masih Harus Dibayar", accountType: "Liability", category: "Current Liability" },
  { code: "2109", nameEn: "Unearned Revenue", nameId: "Pendapatan Diterima di Muka", accountType: "Liability", category: "Current Liability" },
  // Liabilitas Jangka Panjang / Non-Current Liabilities
  { code: "2201", nameEn: "Long-Term Bank Loan", nameId: "Utang Bank Jangka Panjang", accountType: "Liability", category: "Non-Current Liability" },
  { code: "2202", nameEn: "Employee Benefit Liabilities", nameId: "Liabilitas Imbalan Kerja", accountType: "Liability", category: "Non-Current Liability" },

  // ---------- EKUITAS (Equity) ----------
  { code: "3101", nameEn: "Paid-In Capital", nameId: "Modal Disetor", accountType: "Equity", category: "Equity" },
  { code: "3102", nameEn: "Retained Earnings", nameId: "Laba Ditahan", accountType: "Equity", category: "Equity" },
  { code: "3103", nameEn: "Current Year Profit / Loss", nameId: "Laba/Rugi Tahun Berjalan", accountType: "Equity", category: "Equity" },
  { code: "3104", nameEn: "Owner's Drawings", nameId: "Prive", accountType: "Equity", category: "Equity" },

  // ---------- PENDAPATAN (Revenue) ----------
  { code: "4101", nameEn: "Sales Revenue", nameId: "Pendapatan Usaha", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4102", nameEn: "Service Revenue", nameId: "Pendapatan Jasa", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4103", nameEn: "Grant / Donation Revenue", nameId: "Pendapatan Hibah/Donasi", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4901", nameEn: "Other Income", nameId: "Pendapatan Lain-lain", accountType: "Revenue", category: "Other Revenue" },

  // ---------- HARGA POKOK PENJUALAN (Cost of Goods Sold) ----------
  { code: "5101", nameEn: "Cost of Goods Sold", nameId: "Harga Pokok Penjualan", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5102", nameEn: "Raw Material Purchases", nameId: "Pembelian Bahan Baku", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5103", nameEn: "Direct Labor Cost", nameId: "Biaya Tenaga Kerja Langsung", accountType: "Expense", category: "Cost of Goods Sold" },

  // ---------- BEBAN OPERASIONAL (Operating Expenses) ----------
  { code: "6101", nameEn: "Salaries & Wages Expense", nameId: "Beban Gaji dan Upah", accountType: "Expense", category: "Operating Expense" },
  { code: "6102", nameEn: "Employee Benefits Expense", nameId: "Beban Tunjangan Karyawan", accountType: "Expense", category: "Operating Expense" },
  { code: "6103", nameEn: "Rent Expense", nameId: "Beban Sewa", accountType: "Expense", category: "Operating Expense" },
  { code: "6104", nameEn: "Utilities Expense (Electricity, Water, Phone)", nameId: "Beban Listrik, Air & Telepon", accountType: "Expense", category: "Operating Expense" },
  { code: "6105", nameEn: "Office Supplies Expense", nameId: "Beban Perlengkapan Kantor", accountType: "Expense", category: "Operating Expense" },
  { code: "6106", nameEn: "Depreciation Expense", nameId: "Beban Penyusutan", accountType: "Expense", category: "Operating Expense" },
  { code: "6107", nameEn: "Travel & Transportation Expense", nameId: "Beban Transportasi & Perjalanan Dinas", accountType: "Expense", category: "Operating Expense" },
  { code: "6108", nameEn: "Marketing & Promotion Expense", nameId: "Beban Pemasaran & Promosi", accountType: "Expense", category: "Operating Expense" },
  { code: "6109", nameEn: "Professional Fees (Legal, Audit, Consulting)", nameId: "Beban Profesional (Hukum, Audit, Konsultan)", accountType: "Expense", category: "Operating Expense" },
  { code: "6110", nameEn: "Maintenance Expense", nameId: "Beban Pemeliharaan", accountType: "Expense", category: "Operating Expense" },
  { code: "6111", nameEn: "Insurance Expense", nameId: "Beban Asuransi", accountType: "Expense", category: "Operating Expense" },
  { code: "6112", nameEn: "Bank Administration Expense", nameId: "Beban Administrasi Bank", accountType: "Expense", category: "Operating Expense" },
  { code: "6113", nameEn: "Miscellaneous Expense", nameId: "Beban Lain-lain", accountType: "Expense", category: "Operating Expense" },

  // ---------- BEBAN PAJAK (Tax Expenses) ----------
  { code: "7101", nameEn: "Corporate Income Tax Expense", nameId: "Beban PPh Badan", accountType: "Expense", category: "Tax" },
  { code: "7102", nameEn: "Final Income Tax Expense (PP 23/2018, 0.5%)", nameId: "Beban PPh Final (PP 23/2018, 0,5%)", accountType: "Expense", category: "Tax" },
  { code: "7103", nameEn: "Local / Regional Tax Expense (e.g. PBB)", nameId: "Beban Pajak Daerah (mis. PBB)", accountType: "Expense", category: "Tax" },

  // ---------- BEBAN DI LUAR USAHA (Non-Operating) ----------
  { code: "8101", nameEn: "Interest Expense", nameId: "Beban Bunga", accountType: "Expense", category: "Non-Operating Expense" },
  { code: "8102", nameEn: "Other Non-Operating Expense", nameId: "Beban Lain-lain di Luar Usaha", accountType: "Expense", category: "Non-Operating Expense" },
];

// ============================================================
// Industry-specific templates (task #130, "The Table Stakes")
// ============================================================
//
// The account numbering scheme (1xxx Asset / 2xxx Liability / 3xxx
// Equity / 4xxx Revenue / 5xxx COGS / 6xxx Operating Expense / 7xxx Tax
// Expense / 8xxx Non-Operating) and every tax/PSAK-mandated account stay
// identical across templates, so a company that starts on one template
// and later needs an account another template has can just add it —
// nothing here is a hard boundary, only a better-fitting starting point.
// Built by sharing the sections that don't vary by industry (non-current
// assets, most liabilities, generic equity, tax expenses, non-operating)
// and swapping only the sections that genuinely differ: current assets,
// cost section, revenue, operating expenses, and — for Koperasi — equity
// itself (member capital, not shareholder capital).

const NON_CURRENT_ASSETS: DefaultAccount[] = [
  { code: "1201", nameEn: "Land", nameId: "Tanah", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1202", nameEn: "Buildings", nameId: "Bangunan", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1203", nameEn: "Office Equipment", nameId: "Peralatan Kantor", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1204", nameEn: "Vehicles", nameId: "Kendaraan", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1205", nameEn: "Accumulated Depreciation", nameId: "Akumulasi Penyusutan", accountType: "Asset", category: "Non-Current Asset" },
  { code: "1206", nameEn: "Intangible Assets", nameId: "Aset Tak Berwujud", accountType: "Asset", category: "Non-Current Asset" },
];

const LIABILITIES_SHARED: DefaultAccount[] = [
  { code: "2101", nameEn: "Accounts Payable", nameId: "Utang Usaha", accountType: "Liability", category: "Current Liability" },
  { code: "2102", nameEn: "Short-Term Bank Loan", nameId: "Utang Bank Jangka Pendek", accountType: "Liability", category: "Current Liability" },
  { code: "2103", nameEn: "VAT Output (PPN Keluaran)", nameId: "PPN Keluaran", accountType: "Liability", category: "Tax" },
  { code: "2104", nameEn: "Income Tax Payable — Art. 21 (Employee)", nameId: "Utang PPh Pasal 21", accountType: "Liability", category: "Tax" },
  { code: "2105", nameEn: "Income Tax Payable — Art. 23 (Services)", nameId: "Utang PPh Pasal 23", accountType: "Liability", category: "Tax" },
  { code: "2106", nameEn: "Income Tax Payable — Art. 25/29 (Corporate)", nameId: "Utang PPh Pasal 25/29", accountType: "Liability", category: "Tax" },
  { code: "2107", nameEn: "Final Income Tax Payable (PP 23/2018)", nameId: "Utang PPh Final (PP 23/2018)", accountType: "Liability", category: "Tax" },
  { code: "2108", nameEn: "Accrued Expenses", nameId: "Beban yang Masih Harus Dibayar", accountType: "Liability", category: "Current Liability" },
  { code: "2109", nameEn: "Unearned Revenue", nameId: "Pendapatan Diterima di Muka", accountType: "Liability", category: "Current Liability" },
  { code: "2201", nameEn: "Long-Term Bank Loan", nameId: "Utang Bank Jangka Panjang", accountType: "Liability", category: "Non-Current Liability" },
  { code: "2202", nameEn: "Employee Benefit Liabilities", nameId: "Liabilitas Imbalan Kerja", accountType: "Liability", category: "Non-Current Liability" },
];

const EQUITY_SHARED: DefaultAccount[] = [
  { code: "3101", nameEn: "Paid-In Capital", nameId: "Modal Disetor", accountType: "Equity", category: "Equity" },
  { code: "3102", nameEn: "Retained Earnings", nameId: "Laba Ditahan", accountType: "Equity", category: "Equity" },
  { code: "3103", nameEn: "Current Year Profit / Loss", nameId: "Laba/Rugi Tahun Berjalan", accountType: "Equity", category: "Equity" },
  { code: "3104", nameEn: "Owner's Drawings", nameId: "Prive", accountType: "Equity", category: "Equity" },
];

const OPERATING_EXPENSES_SHARED: DefaultAccount[] = [
  { code: "6101", nameEn: "Salaries & Wages Expense", nameId: "Beban Gaji dan Upah", accountType: "Expense", category: "Operating Expense" },
  { code: "6102", nameEn: "Employee Benefits Expense", nameId: "Beban Tunjangan Karyawan", accountType: "Expense", category: "Operating Expense" },
  { code: "6103", nameEn: "Rent Expense", nameId: "Beban Sewa", accountType: "Expense", category: "Operating Expense" },
  { code: "6104", nameEn: "Utilities Expense (Electricity, Water, Phone)", nameId: "Beban Listrik, Air & Telepon", accountType: "Expense", category: "Operating Expense" },
  { code: "6105", nameEn: "Office Supplies Expense", nameId: "Beban Perlengkapan Kantor", accountType: "Expense", category: "Operating Expense" },
  { code: "6106", nameEn: "Depreciation Expense", nameId: "Beban Penyusutan", accountType: "Expense", category: "Operating Expense" },
  { code: "6107", nameEn: "Travel & Transportation Expense", nameId: "Beban Transportasi & Perjalanan Dinas", accountType: "Expense", category: "Operating Expense" },
  { code: "6108", nameEn: "Marketing & Promotion Expense", nameId: "Beban Pemasaran & Promosi", accountType: "Expense", category: "Operating Expense" },
  { code: "6109", nameEn: "Professional Fees (Legal, Audit, Consulting)", nameId: "Beban Profesional (Hukum, Audit, Konsultan)", accountType: "Expense", category: "Operating Expense" },
  { code: "6110", nameEn: "Maintenance Expense", nameId: "Beban Pemeliharaan", accountType: "Expense", category: "Operating Expense" },
  { code: "6111", nameEn: "Insurance Expense", nameId: "Beban Asuransi", accountType: "Expense", category: "Operating Expense" },
  { code: "6112", nameEn: "Bank Administration Expense", nameId: "Beban Administrasi Bank", accountType: "Expense", category: "Operating Expense" },
  { code: "6113", nameEn: "Miscellaneous Expense", nameId: "Beban Lain-lain", accountType: "Expense", category: "Operating Expense" },
];

const TAX_EXPENSES: DefaultAccount[] = [
  { code: "7101", nameEn: "Corporate Income Tax Expense", nameId: "Beban PPh Badan", accountType: "Expense", category: "Tax" },
  { code: "7102", nameEn: "Final Income Tax Expense (PP 23/2018, 0.5%)", nameId: "Beban PPh Final (PP 23/2018, 0,5%)", accountType: "Expense", category: "Tax" },
  { code: "7103", nameEn: "Local / Regional Tax Expense (e.g. PBB)", nameId: "Beban Pajak Daerah (mis. PBB)", accountType: "Expense", category: "Tax" },
];

const NON_OPERATING: DefaultAccount[] = [
  { code: "8101", nameEn: "Interest Expense", nameId: "Beban Bunga", accountType: "Expense", category: "Non-Operating Expense" },
  { code: "8102", nameEn: "Other Non-Operating Expense", nameId: "Beban Lain-lain di Luar Usaha", accountType: "Expense", category: "Non-Operating Expense" },
];

// ---------- Jasa (Services) ----------
// No physical goods to hold — no Inventory/COGS in the trading sense,
// just the direct cost of delivering the service and any subcontracted
// work. Revenue split between one-off engagements and retainers, which
// is how most Indonesian services SMBs (agencies, consultancies, studios)
// actually bill.
const JASA_CURRENT_ASSETS: DefaultAccount[] = [
  { code: "1101", nameEn: "Cash", nameId: "Kas", accountType: "Asset", category: "Current Asset" },
  { code: "1102", nameEn: "Bank Accounts", nameId: "Bank", accountType: "Asset", category: "Current Asset" },
  { code: "1103", nameEn: "Accounts Receivable", nameId: "Piutang Usaha", accountType: "Asset", category: "Current Asset" },
  { code: "1104", nameEn: "Other Receivables", nameId: "Piutang Lain-lain", accountType: "Asset", category: "Current Asset" },
  { code: "1106", nameEn: "Prepaid Expenses", nameId: "Biaya Dibayar di Muka", accountType: "Asset", category: "Current Asset" },
  { code: "1107", nameEn: "VAT Input (PPN Masukan)", nameId: "PPN Masukan", accountType: "Asset", category: "Tax" },
  { code: "1108", nameEn: "Work in Progress (Unbilled Services)", nameId: "Pekerjaan dalam Proses (Belum Ditagih)", accountType: "Asset", category: "Current Asset" },
];
const JASA_REVENUE: DefaultAccount[] = [
  { code: "4101", nameEn: "Service Revenue", nameId: "Pendapatan Jasa", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4102", nameEn: "Retainer Revenue", nameId: "Pendapatan Retainer/Langganan", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4103", nameEn: "Grant / Donation Revenue", nameId: "Pendapatan Hibah/Donasi", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4901", nameEn: "Other Income", nameId: "Pendapatan Lain-lain", accountType: "Revenue", category: "Other Revenue" },
];
const JASA_COST: DefaultAccount[] = [
  { code: "5101", nameEn: "Direct Service Costs", nameId: "Biaya Jasa Langsung", accountType: "Expense", category: "Cost of Services" },
  { code: "5102", nameEn: "Subcontractor / Freelancer Costs", nameId: "Biaya Subkontraktor/Freelancer", accountType: "Expense", category: "Cost of Services" },
];

// ---------- Dagang (Trading / Retail) ----------
// Buy-and-resell — Inventory is the whole business, so purchase/sales
// returns and freight-in get their own accounts rather than being
// buried inside a generic "Miscellaneous", matching how a toko or
// distributor actually reconciles margin.
const DAGANG_CURRENT_ASSETS: DefaultAccount[] = [
  { code: "1101", nameEn: "Cash", nameId: "Kas", accountType: "Asset", category: "Current Asset" },
  { code: "1102", nameEn: "Bank Accounts", nameId: "Bank", accountType: "Asset", category: "Current Asset" },
  { code: "1103", nameEn: "Accounts Receivable", nameId: "Piutang Usaha", accountType: "Asset", category: "Current Asset" },
  { code: "1104", nameEn: "Other Receivables", nameId: "Piutang Lain-lain", accountType: "Asset", category: "Current Asset" },
  { code: "1105", nameEn: "Merchandise Inventory", nameId: "Persediaan Barang Dagang", accountType: "Asset", category: "Current Asset" },
  { code: "1106", nameEn: "Prepaid Expenses", nameId: "Biaya Dibayar di Muka", accountType: "Asset", category: "Current Asset" },
  { code: "1107", nameEn: "VAT Input (PPN Masukan)", nameId: "PPN Masukan", accountType: "Asset", category: "Tax" },
  { code: "1108", nameEn: "Advance Purchases", nameId: "Uang Muka Pembelian", accountType: "Asset", category: "Current Asset" },
];
const DAGANG_REVENUE: DefaultAccount[] = [
  { code: "4101", nameEn: "Sales Revenue", nameId: "Pendapatan Usaha", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4102", nameEn: "Sales Returns & Allowances", nameId: "Retur & Potongan Penjualan", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4103", nameEn: "Sales Discounts Given", nameId: "Potongan Penjualan", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4901", nameEn: "Other Income", nameId: "Pendapatan Lain-lain", accountType: "Revenue", category: "Other Revenue" },
];
const DAGANG_COST: DefaultAccount[] = [
  { code: "5101", nameEn: "Cost of Goods Sold", nameId: "Harga Pokok Penjualan", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5102", nameEn: "Merchandise Purchases", nameId: "Pembelian Barang Dagang", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5103", nameEn: "Purchase Returns & Allowances", nameId: "Retur & Potongan Pembelian", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5104", nameEn: "Freight-In (Inbound Shipping)", nameId: "Ongkos Angkut Pembelian", accountType: "Expense", category: "Cost of Goods Sold" },
];

// ---------- Manufaktur (Manufacturing) ----------
// Inventory splits into three stages (raw materials -> work-in-process
// -> finished goods) instead of one line, and the cost section walks
// through the standard manufacturing cost flow (materials + labor +
// factory overhead -> Cost of Goods Manufactured -> COGS) rather than a
// single purchase line.
const MANUFAKTUR_CURRENT_ASSETS: DefaultAccount[] = [
  { code: "1101", nameEn: "Cash", nameId: "Kas", accountType: "Asset", category: "Current Asset" },
  { code: "1102", nameEn: "Bank Accounts", nameId: "Bank", accountType: "Asset", category: "Current Asset" },
  { code: "1103", nameEn: "Accounts Receivable", nameId: "Piutang Usaha", accountType: "Asset", category: "Current Asset" },
  { code: "1104", nameEn: "Other Receivables", nameId: "Piutang Lain-lain", accountType: "Asset", category: "Current Asset" },
  { code: "1105", nameEn: "Raw Materials Inventory", nameId: "Persediaan Bahan Baku", accountType: "Asset", category: "Current Asset" },
  { code: "1106", nameEn: "Work-in-Process Inventory", nameId: "Persediaan Barang dalam Proses", accountType: "Asset", category: "Current Asset" },
  { code: "1107", nameEn: "Finished Goods Inventory", nameId: "Persediaan Barang Jadi", accountType: "Asset", category: "Current Asset" },
  { code: "1108", nameEn: "Prepaid Expenses", nameId: "Biaya Dibayar di Muka", accountType: "Asset", category: "Current Asset" },
  { code: "1109", nameEn: "VAT Input (PPN Masukan)", nameId: "PPN Masukan", accountType: "Asset", category: "Tax" },
];
const MANUFAKTUR_REVENUE: DefaultAccount[] = [
  { code: "4101", nameEn: "Sales Revenue", nameId: "Pendapatan Usaha", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4102", nameEn: "Sales Returns & Allowances", nameId: "Retur & Potongan Penjualan", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4901", nameEn: "Other Income", nameId: "Pendapatan Lain-lain", accountType: "Revenue", category: "Other Revenue" },
];
const MANUFAKTUR_COST: DefaultAccount[] = [
  { code: "5101", nameEn: "Raw Materials Used", nameId: "Pemakaian Bahan Baku", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5102", nameEn: "Direct Labor Cost", nameId: "Biaya Tenaga Kerja Langsung", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5103", nameEn: "Factory Overhead", nameId: "Biaya Overhead Pabrik", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5104", nameEn: "Cost of Goods Manufactured", nameId: "Harga Pokok Produksi", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5105", nameEn: "Cost of Goods Sold", nameId: "Harga Pokok Penjualan", accountType: "Expense", category: "Cost of Goods Sold" },
];
const MANUFAKTUR_OPERATING_EXPENSES: DefaultAccount[] = [
  ...OPERATING_EXPENSES_SHARED,
  { code: "6114", nameEn: "Factory Utilities Expense", nameId: "Beban Listrik & Air Pabrik", accountType: "Expense", category: "Operating Expense" },
];

// ---------- Koperasi (Cooperative) ----------
// Member capital, not shareholder capital: Simpanan Pokok/Wajib (the
// member-capital, equity-classified deposits under UU No. 25/1992) sit
// in Equity; Simpanan Sukarela is a withdrawable member deposit, so it's
// classified as a Liability, not Equity, same logic as a bank's customer
// deposits. Sisa Hasil Usaha (SHU) — a cooperative's "profit", allocated
// partly to members and partly to reserves — replaces generic Retained
// Earnings/dividend equity accounts.
const KOPERASI_CURRENT_ASSETS: DefaultAccount[] = [
  { code: "1101", nameEn: "Cash", nameId: "Kas", accountType: "Asset", category: "Current Asset" },
  { code: "1102", nameEn: "Bank Accounts", nameId: "Bank", accountType: "Asset", category: "Current Asset" },
  { code: "1103", nameEn: "Member Loans Receivable", nameId: "Piutang Pinjaman Anggota", accountType: "Asset", category: "Current Asset" },
  { code: "1104", nameEn: "Other Receivables", nameId: "Piutang Lain-lain", accountType: "Asset", category: "Current Asset" },
  { code: "1105", nameEn: "Merchandise Inventory (Unit Toko)", nameId: "Persediaan Barang (Unit Toko)", accountType: "Asset", category: "Current Asset" },
  { code: "1106", nameEn: "Prepaid Expenses", nameId: "Biaya Dibayar di Muka", accountType: "Asset", category: "Current Asset" },
];
const KOPERASI_LIABILITIES_EXTRA: DefaultAccount[] = [
  { code: "2110", nameEn: "Members' Voluntary Savings (Simpanan Sukarela)", nameId: "Simpanan Sukarela Anggota", accountType: "Liability", category: "Current Liability" },
];
const KOPERASI_EQUITY: DefaultAccount[] = [
  { code: "3101", nameEn: "Members' Principal Savings (Simpanan Pokok)", nameId: "Simpanan Pokok Anggota", accountType: "Equity", category: "Equity" },
  { code: "3102", nameEn: "Members' Mandatory Savings (Simpanan Wajib)", nameId: "Simpanan Wajib Anggota", accountType: "Equity", category: "Equity" },
  { code: "3103", nameEn: "Reserve Fund (Dana Cadangan)", nameId: "Dana Cadangan", accountType: "Equity", category: "Equity" },
  { code: "3104", nameEn: "Current Year Surplus/Deficit (SHU Tahun Berjalan)", nameId: "SHU Tahun Berjalan", accountType: "Equity", category: "Equity" },
  { code: "3105", nameEn: "Undistributed Surplus (SHU Belum Dibagi)", nameId: "SHU Belum Dibagi", accountType: "Equity", category: "Equity" },
];
const KOPERASI_REVENUE: DefaultAccount[] = [
  { code: "4101", nameEn: "Savings & Loan Service Revenue", nameId: "Pendapatan Jasa Simpan Pinjam", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4102", nameEn: "Unit Store Sales Revenue", nameId: "Pendapatan Usaha Toko", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4103", nameEn: "Membership Fee Revenue", nameId: "Pendapatan Iuran Anggota", accountType: "Revenue", category: "Operating Revenue" },
  { code: "4901", nameEn: "Other Income", nameId: "Pendapatan Lain-lain", accountType: "Revenue", category: "Other Revenue" },
];
const KOPERASI_COST: DefaultAccount[] = [
  { code: "5101", nameEn: "Cost of Goods Sold (Unit Toko)", nameId: "Harga Pokok Penjualan (Unit Toko)", accountType: "Expense", category: "Cost of Goods Sold" },
  { code: "5102", nameEn: "Interest Expense to Members' Savings", nameId: "Beban Bagi Hasil/Bunga Simpanan Anggota", accountType: "Expense", category: "Cost of Goods Sold" },
];

const TEMPLATE_ACCOUNTS: Record<CoaTemplateKey, DefaultAccount[]> = {
  umum: DEFAULT_CHART_OF_ACCOUNTS,
  jasa: [
    ...JASA_CURRENT_ASSETS,
    ...NON_CURRENT_ASSETS,
    ...LIABILITIES_SHARED,
    ...EQUITY_SHARED,
    ...JASA_REVENUE,
    ...JASA_COST,
    ...OPERATING_EXPENSES_SHARED,
    ...TAX_EXPENSES,
    ...NON_OPERATING,
  ],
  dagang: [
    ...DAGANG_CURRENT_ASSETS,
    ...NON_CURRENT_ASSETS,
    ...LIABILITIES_SHARED,
    ...EQUITY_SHARED,
    ...DAGANG_REVENUE,
    ...DAGANG_COST,
    ...OPERATING_EXPENSES_SHARED,
    ...TAX_EXPENSES,
    ...NON_OPERATING,
  ],
  manufaktur: [
    ...MANUFAKTUR_CURRENT_ASSETS,
    ...NON_CURRENT_ASSETS,
    ...LIABILITIES_SHARED,
    ...EQUITY_SHARED,
    ...MANUFAKTUR_REVENUE,
    ...MANUFAKTUR_COST,
    ...MANUFAKTUR_OPERATING_EXPENSES,
    ...TAX_EXPENSES,
    ...NON_OPERATING,
  ],
  koperasi: [
    ...KOPERASI_CURRENT_ASSETS,
    ...NON_CURRENT_ASSETS,
    ...LIABILITIES_SHARED,
    ...KOPERASI_LIABILITIES_EXTRA,
    ...KOPERASI_EQUITY,
    ...KOPERASI_REVENUE,
    ...KOPERASI_COST,
    ...OPERATING_EXPENSES_SHARED,
    ...TAX_EXPENSES,
    ...NON_OPERATING,
  ],
};

/** Full template metadata + accounts, for server-only callers that need both (e.g. a future "preview this template" view). */
export const COA_TEMPLATES: Record<CoaTemplateKey, { key: CoaTemplateKey; labelEn: string; labelId: string; descriptionEn: string; accounts: DefaultAccount[] }> =
  Object.fromEntries(
    COA_TEMPLATE_OPTIONS.map((opt) => [opt.key, { ...opt, accounts: TEMPLATE_ACCOUNTS[opt.key] }]),
  ) as Record<CoaTemplateKey, { key: CoaTemplateKey; labelEn: string; labelId: string; descriptionEn: string; accounts: DefaultAccount[] }>;

/**
 * Inserts a Chart of Accounts template for a company, but only if it has
 * none yet (idempotent — safe to call from signup and also exposed as an
 * explicit "Seed Chart of Accounts" action for companies created before
 * this feature existed). Never overwrites or duplicates an existing CoA.
 * Defaults to "umum" (the original single template this app shipped
 * with) when no key is given or an unknown key is passed.
 */
export async function seedDefaultChartOfAccounts(tx: Tx, companyId: number, templateKey: CoaTemplateKey = "umum"): Promise<number> {
  const [existing] = await tx
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(eq(chartOfAccounts.companyId, companyId))
    .limit(1);
  if (existing) return 0;

  const accounts = TEMPLATE_ACCOUNTS[templateKey] ?? TEMPLATE_ACCOUNTS.umum;

  await tx.insert(chartOfAccounts).values(
    accounts.map((account, index) => ({
      companyId,
      code: account.code,
      nameEn: account.nameEn,
      nameId: account.nameId,
      accountType: account.accountType,
      category: account.category,
      sortOrder: index,
    })),
  );

  return accounts.length;
}
