import type { Dict } from "../types";

/** New ERP localization keys in this namespace (see LOCALIZATION.md). */
export const acctCore: Dict = {
  // ---------- Shared accounting labels and data fallbacks ----------
  "acctCore.companyBudgetLevel": { en: "Company Budget Level", id: "Anggaran Perusahaan" },
  "acctCore.common.total": { en: "Total", id: "Total" },
  "acctCore.common.name": { en: "Name", id: "Nama" },

  "acctCore.fallback.unknownAccount": { en: "Unknown account", id: "Akun tidak dikenal" },
  "acctCore.fallback.unknownItem": { en: "Unknown item", id: "Barang tidak dikenal" },
  "acctCore.fallback.unknownWarehouse": { en: "Unknown warehouse", id: "Gudang tidak dikenal" },
  "acctCore.fallback.unknownCustomer": { en: "Unknown customer", id: "Pelanggan tidak dikenal" },
  "acctCore.fallback.unknownVendor": { en: "Unknown vendor", id: "Pemasok tidak dikenal" },
  "acctCore.fallback.unknownInvoice": { en: "Unknown invoice", id: "Faktur tidak dikenal" },
  "acctCore.fallback.unknownEmployee": { en: "Unknown employee", id: "Karyawan tidak dikenal" },
  "acctCore.fallback.inventoryAccount": { en: "Inventory", id: "Persediaan" },
  "acctCore.line.accountWithItem": { en: "{account} (item: {sku})", id: "{account} (barang: {sku})" },

  "acctCore.page.chartSetupPrefix": {
    en: "Set up your Chart of Accounts on ",
    id: "Siapkan Bagan Akun Anda di halaman ",
  },
  "acctCore.page.chartSetupSuffix": {
    en: " before posting journal entries.",
    id: " sebelum memposting jurnal.",
  },

  // ---------- Journal entry server actions ----------
  "acctCore.actions.notAuthorized": { en: "Not authorized.", id: "Tidak diizinkan." },
  "acctCore.actions.readOnly": {
    en: "Your role cannot make changes in Accounting. Ask a Client Admin, Accountant, or Bookkeeper to make this change.",
    id: "Peran Anda tidak dapat mengubah data di Akuntansi. Minta Admin Klien, Akuntan, atau Juru Buku untuk melakukan perubahan ini.",
  },
  "acctCore.actions.invalidRequest": { en: "Invalid request.", id: "Permintaan tidak valid." },
  "acctCore.actions.dateRequired": { en: "Date is required.", id: "Tanggal wajib diisi." },
  "acctCore.actions.memoRequired": { en: "Memo / description is required.", id: "Memo / keterangan wajib diisi." },
  "acctCore.actions.atLeastTwoLines": {
    en: "A journal entry needs at least two lines.",
    id: "Jurnal memerlukan setidaknya dua baris.",
  },
  "acctCore.actions.lineChooseAccount": {
    en: "Line {line}: choose an account.",
    id: "Baris {line}: pilih akun.",
  },
  "acctCore.actions.lineInvalidDirection": {
    en: "Line {line}: invalid direction.",
    id: "Baris {line}: arah tidak valid.",
  },
  "acctCore.actions.lineInvalidAmount": {
    en: "Line {line}: enter a valid, positive amount.",
    id: "Baris {line}: masukkan jumlah yang valid dan positif.",
  },
  "acctCore.actions.atLeastTwoLinesWithAmount": {
    en: "A journal entry needs at least two lines with an amount.",
    id: "Jurnal memerlukan setidaknya dua baris yang berisi jumlah.",
  },
  "acctCore.actions.unbalanced": {
    en: "Journal entry does not balance: total debits must equal total credits.",
    id: "Jurnal tidak seimbang: total debit harus sama dengan total kredit.",
  },
  "acctCore.actions.ledgerPositiveAmount": {
    en: "Every line's amount must be a positive number.",
    id: "Jumlah setiap baris harus berupa angka positif.",
  },
  "acctCore.actions.ledgerAccountsNotFound": {
    en: "One or more accounts on this entry weren't found for your company.",
    id: "Satu atau lebih akun pada jurnal ini tidak ditemukan untuk perusahaan Anda.",
  },
  "acctCore.actions.entryNotFound": { en: "Journal entry not found.", id: "Jurnal tidak ditemukan." },
  "acctCore.actions.entryAlreadyVoided": {
    en: "This entry is already voided.",
    id: "Jurnal ini sudah dibatalkan.",
  },
  "acctCore.actions.postFailed": { en: "Could not post this entry.", id: "Tidak dapat memposting jurnal ini." },
  "acctCore.actions.posted": { en: "Journal entry posted.", id: "Jurnal berhasil diposting." },
  "acctCore.actions.voidFailed": { en: "Could not void this entry.", id: "Tidak dapat membatalkan jurnal ini." },
  "acctCore.actions.voided": {
    en: "Entry voided, a reversing entry was posted.",
    id: "Jurnal dibatalkan, jurnal pembalik telah diposting.",
  },
  "acctCore.actions.voidForbidden": {
    en: "Voiding an entry requires the Accountant or Client Admin role (your role is {role}).",
    id: "Membatalkan jurnal memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctCore.actions.invalidInput": { en: "Invalid input.", id: "Masukan tidak valid." },
  "acctCore.actions.noteTooLong": {
    en: "Note is too long (max {max} characters).",
    id: "Catatan terlalu panjang (maks. {max} karakter).",
  },
  "acctCore.actions.positiveAmount": {
    en: "Enter a valid, positive amount.",
    id: "Masukkan jumlah yang valid dan positif.",
  },
  "acctCore.actions.budgetLineNotFound": { en: "Budget line not found.", id: "Baris anggaran tidak ditemukan." },
  "acctCore.actions.paidFromRequired": {
    en: "Choose which account this was paid from.",
    id: "Pilih akun asal pembayaran.",
  },
  "acctCore.actions.vatInputAccountMissing": {
    en: "No \"VAT Input (PPN Masukan)\" account found on your Chart of Accounts (code 1107).",
    id: "Akun \"PPN Masukan\" tidak ditemukan di Bagan Akun Anda (kode 1107).",
  },
  "acctCore.actions.spendLogged": { en: "Spend logged.", id: "Pengeluaran dicatat." },

  // ---------- General ledger ----------
  "acctCore.ledger.noAccounts": { en: "No accounts yet.", id: "Belum ada akun." },
  "acctCore.ledger.noTransactions": {
    en: "No posted transactions yet for this account.",
    id: "Belum ada transaksi yang diposting untuk akun ini.",
  },
  "acctCore.ledger.balance": { en: "Balance", id: "Saldo" },

  // ---------- Financial reports ----------
  "acctCore.reports.trialBalanceTitle": { en: "Trial Balance — FY{year}", id: "Neraca Saldo — TA{year}" },
  "acctCore.reports.noPostedActivity": {
    en: "No posted activity yet.",
    id: "Belum ada aktivitas yang diposting.",
  },
  "acctCore.reports.outOfBalance": {
    en: "Out of balance — this should never happen, please report it.",
    id: "Tidak seimbang — ini tidak seharusnya terjadi, mohon laporkan.",
  },
  "acctCore.reports.profitLossTitle": { en: "Profit & Loss — FY{year}", id: "Laba Rugi — TA{year}" },
  "acctCore.reports.revenue": { en: "Revenue", id: "Pendapatan" },
  "acctCore.reports.expenses": { en: "Expenses", id: "Beban" },
  "acctCore.reports.netIncome": { en: "Net income", id: "Laba bersih" },
  "acctCore.reports.balanceSheetTitle": {
    en: "Balance Sheet — as of today, FY{year}",
    id: "Neraca — per hari ini, TA{year}",
  },
  "acctCore.reports.assets": { en: "Assets", id: "Aset" },
  "acctCore.reports.liabilities": { en: "Liabilities", id: "Liabilitas" },
  "acctCore.reports.equity": { en: "Equity", id: "Ekuitas" },
  "acctCore.reports.equityInclNetIncome": {
    en: "Equity (incl. net income)",
    id: "Ekuitas (termasuk laba bersih)",
  },
  "acctCore.reports.balanceSheetOk": {
    en: "Assets = Liabilities + Equity ✓",
    id: "Aset = Liabilitas + Ekuitas ✓",
  },
  "acctCore.reports.balanceSheetMismatch": {
    en: "Assets ≠ Liabilities + Equity — this should never happen, please report it.",
    id: "Aset ≠ Liabilitas + Ekuitas — ini tidak seharusnya terjadi, mohon laporkan.",
  },
  "acctCore.reports.netIncomeCurrentPeriod": {
    en: "Net income (current period)",
    id: "Laba bersih (periode berjalan)",
  },
  "acctCore.bva.title": { en: "Budget vs Actual — FY{year}", id: "Anggaran vs Realisasi — TA{year}" },
  "acctCore.bva.emptyPrefix": {
    en: "No Annual Company Budget lines set for FY{year} yet — set one up on the ",
    id: "Belum ada baris Anggaran Tahunan Perusahaan untuk TA{year} — buat di halaman ",
  },
  "acctCore.bva.emptySuffix": { en: " page.", id: "." },
  "acctCore.bva.hint": {
    en: "From the existing Annual Company Budget module — one line per account, compared against this fiscal year's real ledger activity.",
    id: "Dari modul Anggaran Tahunan Perusahaan yang sudah ada — satu baris per akun, dibandingkan dengan aktivitas buku besar aktual tahun fiskal ini.",
  },
  "acctCore.bva.percentUsed": { en: "% used", id: "% terpakai" },

  // ---------- Aged receivables and payables ----------
  "acctCore.aging.title": { en: "Aged Receivables & Payables", id: "Umur Piutang & Utang" },
  "acctCore.aging.receivablesTitle": {
    en: "Aged Receivables (by customer)",
    id: "Umur Piutang (per pelanggan)",
  },
  "acctCore.aging.payablesTitle": { en: "Aged Payables (by vendor)", id: "Umur Utang (per pemasok)" },
  "acctCore.aging.nothingOutstanding": { en: "Nothing outstanding.", id: "Tidak ada saldo tertunggak." },
  "acctCore.aging.notYetDue": { en: "Not yet due", id: "Belum jatuh tempo" },
  "acctCore.aging.days1to30": { en: "1–30 days", id: "1–30 hari" },
  "acctCore.aging.days31to60": { en: "31–60 days", id: "31–60 hari" },
  "acctCore.aging.days61to90": { en: "61–90 days", id: "61–90 hari" },
  "acctCore.aging.days90plus": { en: "90+ days", id: "90+ hari" },

  // ---------- PPN Masukan / Keluaran (SPT Masa) export ----------
  "acctCore.ppn.title": {
    en: "PPN Masukan / Keluaran — SPT Masa export",
    id: "PPN Masukan / Keluaran — ekspor SPT Masa",
  },
  "acctCore.ppn.month": { en: "Month", id: "Bulan" },
  "acctCore.ppn.downloadCsv": { en: "Download CSV", id: "Unduh CSV" },
  "acctCore.ppn.outputVat": { en: "PPN Keluaran (Output)", id: "PPN Keluaran" },
  "acctCore.ppn.inputVat": { en: "PPN Masukan (Input)", id: "PPN Masukan" },
  "acctCore.ppn.netPayable": { en: "Net payable to DJP", id: "Neto terutang ke DJP" },
  "acctCore.ppn.type": { en: "Type", id: "Jenis" },
  "acctCore.ppn.date": { en: "Date", id: "Tanggal" },
  "acctCore.ppn.document": { en: "Document #", id: "No. dokumen" },
  "acctCore.ppn.counterparty": { en: "Counterparty", id: "Lawan transaksi" },
  "acctCore.ppn.dpp": { en: "DPP", id: "DPP" },
  "acctCore.ppn.ppn": { en: "PPN", id: "PPN" },
  "acctCore.ppn.noActivity": { en: "No PPN activity in {month}.", id: "Tidak ada aktivitas PPN pada {month}." },
  "acctCore.ppn.rowKeluaran": { en: "Output (Keluaran)", id: "Keluaran" },
  "acctCore.ppn.rowMasukan": { en: "Input (Masukan)", id: "Masukan" },
  "acctCore.ppn.csv.dpp": { en: "DPP (subtotal)", id: "DPP (subtotal)" },
  "acctCore.ppn.csv.totalOutput": { en: "Total PPN Keluaran (output VAT)", id: "Total PPN Keluaran" },
  "acctCore.ppn.csv.totalInput": { en: "Total PPN Masukan (input VAT)", id: "Total PPN Masukan" },
  "acctCore.ppn.csv.netPayable": {
    en: "Net payable to DJP (output VAT − input VAT)",
    id: "Neto terutang ke DJP (Keluaran − Masukan)",
  },
  "acctCore.ppn.note": {
    en: "For monthly SPT Masa PPN filing backup.",
    id: "Untuk lampiran SPT Masa PPN bulanan.",
  },

  // ---------- Cash flow forecast ----------
  "acctCore.cashflow.currentBalance": { en: "Current bank & cash balance", id: "Saldo bank & kas saat ini" },
  "acctCore.cashflow.description": {
    en: "Sum of every Asset account balance, projected forward against unpaid invoices (inflows) and unpaid bills (outflows) by due date.",
    id: "Jumlah saldo setiap akun Aset, diproyeksikan ke depan terhadap faktur yang belum dibayar (arus masuk) dan tagihan yang belum dibayar (arus keluar) berdasarkan tanggal jatuh tempo.",
  },
  "acctCore.cashflow.negativeWarning": {
    en: "Projected balance goes negative ({amount}) if every outstanding bill and invoice lands exactly on its due date.",
    id: "Saldo proyeksi menjadi negatif ({amount}) jika setiap tagihan dan faktur yang belum dibayar jatuh tepat pada tanggal jatuh temponya.",
  },
  "acctCore.cashflow.period": { en: "Period", id: "Periode" },
  "acctCore.cashflow.inflows": { en: "Inflows (invoices due)", id: "Arus masuk (faktur jatuh tempo)" },
  "acctCore.cashflow.outflows": { en: "Outflows (bills due)", id: "Arus keluar (tagihan jatuh tempo)" },
  "acctCore.cashflow.net": { en: "Net", id: "Neto" },
  "acctCore.cashflow.projectedBalance": { en: "Projected balance", id: "Saldo proyeksi" },
  "acctCore.cashflow.overdue": { en: "Overdue", id: "Lewat jatuh tempo" },
  "acctCore.cashflow.beyond": { en: "Beyond", id: "Setelah 3 bulan" },

  // ---------- Audit trail viewer ----------
  "acctCore.audit.description": {
    en: "Every change made in Accounting — who, what, and when. Read-only; nothing here can be edited or deleted.",
    id: "Setiap perubahan di Akuntansi — siapa, apa, dan kapan. Hanya baca; tidak ada yang dapat diubah atau dihapus di sini.",
  },
  "acctCore.audit.searchPlaceholder": {
    en: "Search by person, action, or detail…",
    id: "Cari berdasarkan pelaku, tindakan, atau detail…",
  },
  "acctCore.audit.empty": { en: "No activity recorded yet.", id: "Belum ada aktivitas tercatat." },
  "acctCore.audit.noMatches": {
    en: "No activity matches “{query}”.",
    id: "Tidak ada aktivitas yang cocok dengan “{query}”.",
  },
  "acctCore.audit.when": { en: "When", id: "Waktu" },
  "acctCore.audit.who": { en: "Who", id: "Pelaku" },
  "acctCore.audit.action": { en: "Action", id: "Tindakan" },
  "acctCore.audit.detail": { en: "Detail", id: "Detail" },
  "acctCore.audit.showingRecent": {
    en: "Showing the 500 most recent entries.",
    id: "Menampilkan 500 entri terbaru.",
  },

  // ---------- SAK EMKM statements ----------
  "acctCore.sakEmkm.title": { en: "SAK EMKM Statements — FY{year}", id: "Laporan SAK EMKM — TA{year}" },
  "acctCore.sakEmkm.description": {
    en: "Laporan Posisi Keuangan, Laporan Laba Rugi, and Catatan atas Laporan Keuangan — the three statements SAK EMKM (Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah) requires, built from the same Balance Sheet and Profit & Loss figures above.",
    id: "Laporan Posisi Keuangan, Laporan Laba Rugi, dan Catatan atas Laporan Keuangan — tiga laporan yang disyaratkan SAK EMKM (Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah), disusun dari angka Neraca dan Laba Rugi yang sama di atas.",
  },
  "acctCore.sakEmkm.notesLabel": {
    en: "Notes to the Financial Statements — additional detail and explanation (optional)",
    id: "Catatan atas Laporan Keuangan — rincian dan penjelasan tambahan (opsional)",
  },
  "acctCore.sakEmkm.notesPlaceholder": {
    en: "e.g. Fixed asset details, changes in owner's equity, contingencies, or subsequent events relevant to this period…",
    id: "Contoh: Rincian aset tetap, perubahan modal pemilik, kontinjensi, atau peristiwa setelah tanggal pelaporan yang relevan untuk periode ini…",
  },
  "acctCore.sakEmkm.save": { en: "Save notes", id: "Simpan catatan" },
  "acctCore.sakEmkm.saving": { en: "Saving…", id: "Menyimpan…" },
  "acctCore.sakEmkm.downloadPdf": { en: "Download SAK EMKM PDF", id: "Unduh PDF SAK EMKM" },
  "acctCore.sakEmkm.hint": {
    en: "The general statement of SAK EMKM compliance and the accounting-policy summary are included automatically — only period-specific detail needs to be typed here.",
    id: "Pernyataan umum kepatuhan SAK EMKM dan ringkasan kebijakan akuntansi disertakan secara otomatis — hanya detail khusus periode yang perlu diketik di sini.",
  },
  "acctCore.sakEmkm.statutoryLanguage": {
    en: "The PDF is issued in Bahasa Indonesia in the SAK EMKM statutory format.",
    id: "PDF diterbitkan dalam Bahasa Indonesia sesuai format SAK EMKM.",
  },
  "acctCore.sakEmkm.invalidFiscalYear": { en: "Invalid fiscal year.", id: "Tahun fiskal tidak valid." },
  "acctCore.sakEmkm.notesTooLong": {
    en: "Notes are too long (max {max} characters).",
    id: "Catatan terlalu panjang (maks. {max} karakter).",
  },
  "acctCore.sakEmkm.saved": { en: "Notes saved.", id: "Catatan tersimpan." },
};
