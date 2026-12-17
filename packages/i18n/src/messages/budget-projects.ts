import type { Dict } from "../types";

/** New ERP localization keys in this namespace (see LOCALIZATION.md). */
export const budgetProjects: Dict = {
  // ---------- Generic errors and validation ----------
  "budgetOps.unknownUser": { en: "Unknown", id: "Tidak diketahui" },
  "budgetOps.error.notAuthorized": { en: "Not authorized.", id: "Anda tidak diizinkan." },
  "budgetOps.error.invalidInput": { en: "Invalid input.", id: "Data yang dimasukkan tidak valid." },
  "budgetOps.error.invalidRequest": { en: "Invalid request.", id: "Permintaan tidak valid." },
  "budgetOps.error.fiscalYear": {
    en: "Enter a 4-digit fiscal year, e.g. 2027.",
    id: "Masukkan tahun fiskal 4 digit, mis. 2027.",
  },
  "budgetOps.error.nonNegativeAmount": {
    en: "Enter a valid, non-negative amount.",
    id: "Masukkan jumlah yang valid dan tidak negatif.",
  },
  "budgetOps.error.positiveAmount": {
    en: "Enter a valid, positive amount.",
    id: "Masukkan jumlah yang valid dan positif.",
  },
  "budgetOps.error.accountNotFound": { en: "Account not found.", id: "Akun tidak ditemukan." },
  "budgetOps.error.lineNotFound": {
    en: "Budget line not found.",
    id: "Baris anggaran tidak ditemukan.",
  },
  "budgetOps.error.requestNotFound": {
    en: "Request not found.",
    id: "Permintaan tidak ditemukan.",
  },
  "budgetOps.error.requestDecided": {
    en: "This request has already been decided.",
    id: "Permintaan ini sudah diputuskan.",
  },
  "budgetOps.error.setBudgetFirst": {
    en: "Set the FY{year} original budget before approving emergency additions against it.",
    id: "Tetapkan anggaran awal TA{year} terlebih dahulu sebelum menyetujui penambahan darurat terhadapnya.",
  },
  "budgetOps.error.duplicateLine": {
    en: "\"{account}\" already has a budget line for FY{year}, edit it instead of adding another.",
    id: "\"{account}\" sudah memiliki baris anggaran untuk TA{year}, ubah baris tersebut alih-alih menambah yang baru.",
  },
  "budgetOps.error.codeInUse": {
    en: "Account code \"{code}\" is already in use.",
    id: "Kode akun \"{code}\" sudah digunakan.",
  },
  "budgetOps.error.codeRequired": { en: "Code is required.", id: "Kode wajib diisi." },
  "budgetOps.error.codeTooLong": {
    en: "Account code must be at most 20 characters.",
    id: "Kode akun maksimal 20 karakter.",
  },
  "budgetOps.error.nameEnMin": {
    en: "English name must be at least 2 characters.",
    id: "Nama (Inggris) minimal 2 karakter.",
  },
  "budgetOps.error.nameIdMin": {
    en: "Indonesian name must be at least 2 characters.",
    id: "Nama (Indonesia) minimal 2 karakter.",
  },
  "budgetOps.error.categoryRequired": { en: "Category is required.", id: "Kategori wajib diisi." },
  "budgetOps.error.categoryTooLong": {
    en: "Category must be at most 100 characters.",
    id: "Kategori maksimal 100 karakter.",
  },
  "budgetOps.error.notesTooLong": {
    en: "Notes must be at most 500 characters.",
    id: "Catatan maksimal 500 karakter.",
  },
  "budgetOps.error.reasonMin": {
    en: "Give a brief reason (at least 5 characters).",
    id: "Berikan alasan singkat (minimal 5 karakter).",
  },
  "budgetOps.error.malformedImport": {
    en: "The import payload could not be read.",
    id: "Data impor tidak dapat dibaca.",
  },
  "budgetOps.error.invalidImportData": { en: "Invalid import data.", id: "Data impor tidak valid." },
  "budgetOps.error.noRowsToImport": { en: "No rows to import.", id: "Tidak ada baris untuk diimpor." },
  "budgetOps.error.noCashAccount": {
    en: "No \"Bank Accounts\" or \"Cash\" account (codes 1102/1101) found on your Chart of Accounts to post imported spend against.",
    id: "Akun \"Bank\" atau \"Kas\" (kode 1102/1101) tidak ditemukan di Bagan Akun Anda untuk mencatat pengeluaran hasil impor.",
  },
  "budgetOps.error.noAssetAccount": {
    en: "No Asset account (bank/cash) found on your Chart of Accounts — add one on the Chart of Accounts tab before logging spend.",
    id: "Tidak ditemukan akun Aset (bank/kas) di Bagan Akun Anda — tambahkan satu di tab Bagan Akun sebelum mencatat pengeluaran.",
  },

  // ---------- Shared status and health display labels ----------
  "budgetOps.status.Approved": { en: "Approved", id: "Disetujui" },
  "budgetOps.status.Pending": { en: "Pending", id: "Menunggu" },
  "budgetOps.status.Review": { en: "Review", id: "Ditinjau" },
  "budgetOps.status.Rejected": { en: "Rejected", id: "Ditolak" },
  "budgetOps.health.on-track": { en: "On Track", id: "Sesuai Rencana" },
  "budgetOps.health.near-limit": { en: "Near Limit", id: "Mendekati Batas" },
  "budgetOps.health.over-budget": { en: "Over Budget", id: "Melebihi Anggaran" },

  // ---------- Charts ----------
  "budgetOps.chart.total": { en: "total", id: "total" },
  "budgetOps.chart.nothingBudgeted": {
    en: "Nothing budgeted yet to chart.",
    id: "Belum ada anggaran untuk ditampilkan dalam grafik.",
  },
  "budgetOps.chart.noDatedSpend": {
    en: "No dated spend yet to chart.",
    id: "Belum ada pengeluaran bertanggal untuk ditampilkan dalam grafik.",
  },
  "budgetOps.chart.budgetActual": {
    en: "Budget {budget} · Actual {actual}",
    id: "Anggaran {budget} · Realisasi {actual}",
  },
  "budgetOps.chart.categoryTooltip": {
    en: "{category}: {actual} of {budget} ({health})",
    id: "{category}: {actual} dari {budget} ({health})",
  },
  "budgetOps.category.Direct": { en: "Direct", id: "Langsung" },
  "budgetOps.category.Indirect": { en: "Indirect", id: "Tidak Langsung" },
  "budgetOps.category.Contingency": { en: "Contingency", id: "Kontinjensi" },

  // ---------- Shared form labels ----------
  "budgetOps.notes": { en: "Notes", id: "Catatan" },
  "budgetOps.noteOptional": { en: "Note (optional)", id: "Catatan (opsional)" },
  "budgetOps.notePlaceholder": {
    en: "e.g. October PPh 21 remittance",
    id: "mis. setoran PPh 21 Oktober",
  },
  "budgetOps.edit": { en: "Edit", id: "Ubah" },
  "budgetOps.remove": { en: "Remove", id: "Hapus" },
  "budgetOps.close": { en: "Close", id: "Tutup" },
  "budgetOps.saving": { en: "Saving…", id: "Menyimpan…" },
  "budgetOps.confirmRemoveLine": {
    en: "Remove the budget line for \"{name}\"? This cannot be undone.",
    id: "Hapus baris anggaran untuk \"{name}\"? Tindakan ini tidak dapat dibatalkan.",
  },

  // ---------- Chart of Accounts placeholders (sample values match the field language) ----------
  "budgetOps.coa.nameEnPlaceholder": { en: "IT Subscriptions Expense", id: "IT Subscriptions Expense" },
  "budgetOps.coa.nameIdPlaceholder": { en: "Beban Langganan TI", id: "Beban Langganan TI" },
  "budgetOps.coa.categoryPlaceholder": { en: "Operating Expense", id: "Operating Expense" },
  "budgetOps.coaTemplateFallback": { en: "General", id: "Umum" },

  // ---------- CSV import ----------
  "budgetOps.import.downloadTemplate": { en: "Download CSV template", id: "Unduh template CSV" },
  "budgetOps.import.importCsv": { en: "Import CSV", id: "Impor CSV" },
  "budgetOps.import.reviewHint": {
    en: "Review the proposed mapping below before posting, nothing is saved until you confirm. Rows targeting a new account need one picked before they can post.",
    id: "Tinjau pemetaan yang diusulkan di bawah sebelum memposting, belum ada yang disimpan hingga Anda mengonfirmasi. Baris yang menargetkan akun baru harus memilih akunnya terlebih dahulu sebelum dapat diposting.",
  },
  "budgetOps.import.description": { en: "Description", id: "Keterangan" },
  "budgetOps.import.targetAccount": { en: "Target account", id: "Akun tujuan" },
  "budgetOps.import.existingLine": { en: "(existing line)", id: "(baris yang ada)" },
  "budgetOps.import.newLineGroup": { en: "Create a new line for account", id: "Buat baris baru untuk akun" },
  "budgetOps.import.selectAccount": { en: "Select an account…", id: "Pilih akun…" },
  "budgetOps.import.posting": { en: "Posting…", id: "Memposting…" },
  "budgetOps.import.post.one": { en: "Post 1 transaction", id: "Posting 1 transaksi" },
  "budgetOps.import.post.other": { en: "Post {count} transactions", id: "Posting {count} transaksi" },
  "budgetOps.import.success.one": { en: "Imported 1 transaction.", id: "1 transaksi diimpor." },
  "budgetOps.import.success.other": { en: "Imported {count} transactions.", id: "{count} transaksi diimpor." },

  // ---------- Log spend / PPN ----------
  "budgetOps.ppn.include": { en: "Include PPN (VAT Input)", id: "Sertakan PPN (PPN Masukan)" },
  "budgetOps.ppn.rateLabel": { en: "PPN rate (%)", id: "Tarif PPN (%)" },
  "budgetOps.ppn.rateHint": {
    en: "Defaults to 11% — the effective PPN rate for non-luxury goods/services. Use 12% for luxury items.",
    id: "Bawaan 11% — tarif PPN efektif untuk barang/jasa non-mewah. Gunakan 12% untuk barang mewah.",
  },

  // ---------- Budget ceiling ----------
  "budgetOps.ceiling.title": { en: "Budget ceiling", id: "Plafon anggaran" },

  // ---------- Company-wide budget form ----------
  "budgetOps.budgetForm.title": { en: "Set original annual budget", id: "Tetapkan anggaran tahunan awal" },
  "budgetOps.budgetForm.hint": {
    en: "Built once per fiscal year, per the spec (typically every October for the next year). Client Admin only.",
    id: "Dibuat sekali per tahun fiskal sesuai ketentuan (biasanya setiap Oktober untuk tahun berikutnya). Hanya Admin Klien.",
  },
  "budgetOps.budgetForm.totalBudget": { en: "Original total budget", id: "Total anggaran awal" },
  "budgetOps.budgetForm.submit": { en: "Save budget", id: "Simpan anggaran" },
  "budgetOps.budget.saved": { en: "FY{year} budget saved.", id: "Anggaran TA{year} disimpan." },

  // ---------- Emergency budget additions ----------
  "budgetOps.emergency.requestsTitle": { en: "Emergency budget requests", id: "Permintaan anggaran darurat" },
  "budgetOps.emergency.formTitle": {
    en: "Request an Emergency Budget Addition",
    id: "Ajukan Penambahan Anggaran Darurat",
  },
  "budgetOps.emergency.formHint": {
    en: "Adds a tracked, approval-gated adjustment on top of the locked baseline. It never overwrites the original budget.",
    id: "Menambahkan penyesuaian yang terlacak dan perlu persetujuan di atas anggaran dasar yang terkunci. Anggaran awal tidak pernah ditimpa.",
  },
  "budgetOps.emergency.reason": { en: "Reason", id: "Alasan" },
  "budgetOps.emergency.reasonPlaceholder": {
    en: "Flood response, Kupang district",
    id: "Penanganan banjir, Kabupaten Kupang",
  },
  "budgetOps.emergency.submitting": { en: "Submitting…", id: "Mengirim…" },
  "budgetOps.emergency.submit": { en: "Submit request", id: "Kirim permintaan" },
  "budgetOps.emergency.submitted": {
    en: "Request submitted for approval.",
    id: "Permintaan dikirim untuk disetujui.",
  },
  "budgetOps.emergency.empty": {
    en: "No emergency budget requests yet.",
    id: "Belum ada permintaan anggaran darurat.",
  },
  "budgetOps.emergency.rowTitle": { en: "FY{year} · {amount}", id: "TA{year} · {amount}" },
  "budgetOps.emergency.requestedBy": {
    en: "{reason} — requested by {name}",
    id: "{reason} — diminta oleh {name}",
  },
  "budgetOps.emergency.approve": { en: "Approve", id: "Setujui" },
  "budgetOps.emergency.reject": { en: "Reject", id: "Tolak" },

  // ---------- Company-wide roll-up ----------
  "budgetOps.companyWide.totalBudgetedSub": {
    en: "Annual budget + all IDR projects",
    id: "Anggaran tahunan + semua proyek IDR",
  },
  "budgetOps.companyWide.authorizedCeiling": {
    en: "Authorized ceiling",
    id: "Plafon yang disetujui",
  },
  "budgetOps.companyWide.authorizedCeilingSub": {
    en: "Original + emergency additions",
    id: "Awal + penambahan darurat",
  },
  "budgetOps.companyWide.allocated": { en: "Allocated to accounts", id: "Dialokasikan ke akun" },
  "budgetOps.companyWide.project": { en: "Project", id: "Proyek" },
  "budgetOps.companyWide.health": { en: "Health", id: "Kesehatan" },
  "budgetOps.companyWide.currencyNote": {
    en: "Only IDR figures are included in the totals above. {count} project(s) in other currencies are listed below with their own totals but excluded from the company-wide sum to avoid mixing currencies.",
    id: "Hanya angka dalam IDR yang termasuk dalam total di atas. {count} proyek dengan mata uang lain tercantum di bawah dengan totalnya sendiri, tetapi tidak termasuk dalam jumlah perusahaan agar mata uang tidak tercampur.",
  },

  // ---------- Audit trail copy ----------
  "budgetOps.audit.coaSeeded": { en: "Chart of Accounts seeded", id: "Bagan Akun bawaan disiapkan" },
  "budgetOps.audit.coaSeededDetail.one": {
    en: "1 account created from the \"{template}\" Indonesian PSAK/tax template.",
    id: "1 akun dibuat dari template PSAK/pajak Indonesia \"{template}\".",
  },
  "budgetOps.audit.coaSeededDetail.other": {
    en: "{count} accounts created from the \"{template}\" Indonesian PSAK/tax template.",
    id: "{count} akun dibuat dari template PSAK/pajak Indonesia \"{template}\".",
  },
  "budgetOps.audit.lineAdded": { en: "Annual budget line added", id: "Baris anggaran tahunan ditambahkan" },
  "budgetOps.audit.lineAddedDetail": {
    en: "{code} {account} budgeted at {amount} for FY{year}.",
    id: "{code} {account} dianggarkan sebesar {amount} untuk TA{year}.",
  },
  "budgetOps.audit.lineUpdated": { en: "Annual budget line updated", id: "Baris anggaran tahunan diperbarui" },
  "budgetOps.audit.lineUpdatedDetail": {
    en: "{code} {account}: {oldAmount} → {newAmount}, status: {oldStatus} → {newStatus}.",
    id: "{code} {account}: {oldAmount} → {newAmount}, status: {oldStatus} → {newStatus}.",
  },
  "budgetOps.audit.lineRemoved": { en: "Annual budget line removed", id: "Baris anggaran tahunan dihapus" },
  "budgetOps.audit.lineRemovedDetail": {
    en: "{code} {account} ({amount}, FY{year}) removed.",
    id: "{code} {account} ({amount}, TA{year}) dihapus.",
  },
  "budgetOps.audit.accountAdded": { en: "Chart of Accounts account added", id: "Akun Bagan Akun ditambahkan" },
  "budgetOps.audit.accountAddedDetail": {
    en: "{code} {account} ({type}) added.",
    id: "{code} {account} ({type}) ditambahkan.",
  },
  "budgetOps.audit.accountUpdated": { en: "Chart of Accounts account updated", id: "Akun Bagan Akun diperbarui" },
  "budgetOps.audit.accountReactivated": {
    en: "Chart of Accounts account reactivated",
    id: "Akun Bagan Akun diaktifkan kembali",
  },
  "budgetOps.audit.accountDeactivated": {
    en: "Chart of Accounts account deactivated",
    id: "Akun Bagan Akun dinonaktifkan",
  },
  "budgetOps.audit.importAction": { en: "Annual budget Import Data", id: "Impor data anggaran tahunan" },
  "budgetOps.audit.importPosted.one": {
    en: "1 transaction posted, totaling {total} for FY{year}.",
    id: "1 transaksi diposting, total {total} untuk TA{year}.",
  },
  "budgetOps.audit.importPosted.other": {
    en: "{count} transactions posted, totaling {total} for FY{year}.",
    id: "{count} transaksi diposting, total {total} untuk TA{year}.",
  },
  "budgetOps.audit.importNewLines.one": {
    en: "1 new line item created.",
    id: "1 baris anggaran baru dibuat.",
  },
  "budgetOps.audit.importNewLines.other": {
    en: "{count} new line items created.",
    id: "{count} baris anggaran baru dibuat.",
  },
  "budgetOps.audit.budgetSet": { en: "Company-wide budget set", id: "Anggaran perusahaan ditetapkan" },
  "budgetOps.audit.budgetSetDetail": {
    en: "FY{year} original budget set to {amount}.",
    id: "Anggaran awal TA{year} ditetapkan sebesar {amount}.",
  },
  "budgetOps.audit.emergencyRequested": { en: "Emergency budget requested", id: "Anggaran darurat diajukan" },
  "budgetOps.audit.emergencyRequestedDetail": {
    en: "FY{year}, {amount}: {reason}",
    id: "TA{year}, {amount}: {reason}",
  },
  "budgetOps.audit.emergencyApproved": { en: "Emergency budget approved", id: "Anggaran darurat disetujui" },
  "budgetOps.audit.emergencyRejected": { en: "Emergency budget rejected", id: "Anggaran darurat ditolak" },
  "budgetOps.audit.emergencyApprovedDetail": {
    en: "FY{year} request for {amount} ({reason}) approved.",
    id: "Permintaan TA{year} sebesar {amount} ({reason}) disetujui.",
  },
  "budgetOps.audit.emergencyRejectedDetail": {
    en: "FY{year} request for {amount} ({reason}) rejected.",
    id: "Permintaan TA{year} sebesar {amount} ({reason}) ditolak.",
  },
  "budgetOps.memo.importedSpend": {
    en: "Imported spend (budget line #{id})",
    id: "Pengeluaran impor (baris anggaran #{id})",
  },
};
