import type { Dict } from "../types";

/** New ERP localization keys in this namespace (see LOCALIZATION.md). */
export const projectAdmin: Dict = {
  // ---------- Shared project/platform-admin copy ----------
  "projectAdmin.common.invalidInput": { en: "Invalid input.", id: "Input tidak valid." },
  "projectAdmin.common.notAuthorized": {
    en: "You are not authorized to do this.",
    id: "Anda tidak memiliki izin untuk melakukan ini.",
  },
  "projectAdmin.common.invalidProject": { en: "Invalid project.", id: "Proyek tidak valid." },
  "projectAdmin.common.invalidRequest": { en: "Invalid request.", id: "Permintaan tidak valid." },
  "projectAdmin.common.projectNotFound": { en: "Project not found.", id: "Proyek tidak ditemukan." },
  "projectAdmin.common.unknown": { en: "Unknown", id: "Tidak diketahui" },
  "projectAdmin.common.unknownEmployee": { en: "Unknown employee", id: "Karyawan tidak diketahui" },
  "projectAdmin.common.edit": { en: "Edit", id: "Ubah" },
  "projectAdmin.common.remove": { en: "Remove", id: "Hapus" },
  "projectAdmin.common.notes": { en: "Notes", id: "Catatan" },

  // ---------- Project list and creation form ----------
  "projectAdmin.projects.yourCompany": { en: "your company", id: "perusahaan Anda" },
  "projectAdmin.projects.listTitle": { en: "Your Projects", id: "Proyek Anda" },
  "projectAdmin.projects.listDescription": {
    en: "Each project has its own budget lines, logged spend, and audit trail.",
    id: "Setiap proyek memiliki baris anggaran, pengeluaran tercatat, dan jejak auditnya sendiri.",
  },
  "projectAdmin.projects.empty": {
    en: "No projects yet, create the first one.",
    id: "Belum ada proyek, buat yang pertama.",
  },
  "projectAdmin.projects.form.namePlaceholder": {
    en: "Regional Fieldwork Study, NTT",
    id: "Studi Lapangan Regional, NTT",
  },
  "projectAdmin.projects.error.name": {
    en: "Project name must be at least 2 characters.",
    id: "Nama proyek minimal 2 karakter.",
  },
  "projectAdmin.projects.error.period": {
    en: "Period must be 120 characters or fewer.",
    id: "Periode maksimal 120 karakter.",
  },
  "projectAdmin.projects.error.currency": {
    en: "Use a 3-letter currency code, e.g. IDR.",
    id: "Gunakan kode mata uang 3 huruf, misalnya IDR.",
  },
  "projectAdmin.projects.error.contingency": {
    en: "Contingency must be a whole number between 0 and 100.",
    id: "Kontinjensi harus berupa bilangan bulat antara 0 dan 100.",
  },

  // Stored values such as "Direct" and "Pending" stay in the database; these map them to display labels.
  "projectAdmin.category.Direct": { en: "Direct", id: "Langsung" },
  "projectAdmin.category.Indirect": { en: "Indirect", id: "Tidak Langsung" },
  "projectAdmin.category.Contingency": { en: "Contingency", id: "Kontinjensi" },
  "projectAdmin.lineStatus.Pending": { en: "Pending", id: "Menunggu" },
  "projectAdmin.lineStatus.Review": { en: "Review", id: "Ditinjau" },
  "projectAdmin.lineStatus.Approved": { en: "Approved", id: "Disetujui" },
  "projectAdmin.lineStatus.Rejected": { en: "Rejected", id: "Ditolak" },

  // ---------- Budget lines table, add-line form ----------
  "projectAdmin.lines.item": { en: "Item", id: "Item" },
  "projectAdmin.lines.empty": {
    en: "No line items yet, add one below.",
    id: "Belum ada item, tambahkan di bawah.",
  },
  "projectAdmin.lines.auto": { en: "(auto)", id: "(otomatis)" },
  "projectAdmin.lines.confirmRemove": {
    en: 'Remove "{item}"? This cannot be undone.',
    id: 'Hapus "{item}"? Tindakan ini tidak dapat dibatalkan.',
  },
  "projectAdmin.lines.addTitle": { en: "Add a line item", id: "Tambah item" },
  "projectAdmin.lines.itemPlaceholder": {
    en: "Research & Fieldwork - Kupang",
    id: "Penelitian & Kerja Lapangan - Kupang",
  },
  "projectAdmin.lines.notesLabel": { en: "Notes (optional)", id: "Catatan (opsional)" },
  "projectAdmin.lines.notesPlaceholder": {
    en: "Compliance / methodology notes",
    id: "Catatan kepatuhan / metodologi",
  },
  "projectAdmin.lines.adding": { en: "Adding…", id: "Menambah…" },
  "projectAdmin.lines.add": { en: "Add line", id: "Tambah baris" },
  "projectAdmin.lines.error.item": {
    en: "Item name must be at least 2 characters.",
    id: "Nama item minimal 2 karakter.",
  },
  "projectAdmin.lines.error.category": {
    en: "Category must be Direct or Indirect.",
    id: "Kategori harus Langsung atau Tidak Langsung.",
  },
  "projectAdmin.lines.error.status": {
    en: "Status must be Pending, Review, Approved, or Rejected.",
    id: "Status harus Menunggu, Ditinjau, Disetujui, atau Ditolak.",
  },
  "projectAdmin.lines.error.notes": {
    en: "Notes must be 500 characters or fewer.",
    id: "Catatan maksimal 500 karakter.",
  },
  "projectAdmin.lines.error.notFound": {
    en: "Budget line not found.",
    id: "Baris anggaran tidak ditemukan.",
  },
  "projectAdmin.lines.error.contingencyEdit": {
    en: "The Contingency line is calculated automatically and can't be edited directly.",
    id: "Baris Kontinjensi dihitung otomatis dan tidak dapat diubah langsung.",
  },
  "projectAdmin.lines.error.contingencyRemove": {
    en: "The Contingency line is calculated automatically and can't be removed directly.",
    id: "Baris Kontinjensi dihitung otomatis dan tidak dapat dihapus langsung.",
  },
  "projectAdmin.lines.error.amount": {
    en: "Enter a valid, non-negative amount.",
    id: "Masukkan jumlah yang valid dan tidak negatif.",
  },

  // ---------- Project workspace overview ----------
  "projectAdmin.workspace.tabBudget": { en: "Budget & Actuals", id: "Anggaran & Realisasi" },
  "projectAdmin.workspace.byCategory": { en: "By category", id: "Berdasarkan kategori" },
  "projectAdmin.workspace.budgetVsActual": { en: "Budget vs. actual", id: "Anggaran vs. realisasi" },
  "projectAdmin.workspace.budgetComposition": { en: "Budget composition", id: "Komposisi anggaran" },
  "projectAdmin.workspace.budgetCompositionTitle": {
    en: "Budget composition by category",
    id: "Komposisi anggaran berdasarkan kategori",
  },
  "projectAdmin.workspace.spendOverTime": { en: "Spend over time", id: "Pengeluaran dari waktu ke waktu" },
  "projectAdmin.workspace.monthlySpendTitle": {
    en: "Monthly actual spend",
    id: "Realisasi pengeluaran bulanan",
  },

  // ---------- Log spend form ----------
  "projectAdmin.spend.logging": { en: "Logging…", id: "Mencatat…" },
  "projectAdmin.spend.lineItem": { en: "Line item", id: "Baris anggaran" },
  "projectAdmin.spend.noteLabel": { en: "Note (optional)", id: "Catatan (opsional)" },
  "projectAdmin.spend.notePlaceholder": {
    en: "Enumerator per diem, week 3",
    id: "Uang harian petugas lapangan, minggu 3",
  },
  "projectAdmin.spend.error.amount": {
    en: "Enter a valid, positive amount.",
    id: "Masukkan jumlah yang valid dan positif.",
  },
  "projectAdmin.spend.error.date": { en: "Date is required.", id: "Tanggal wajib diisi." },
  "projectAdmin.spend.error.note": {
    en: "Note must be 500 characters or fewer.",
    id: "Catatan maksimal 500 karakter.",
  },

  // ---------- Import Data panel and action ----------
  "projectAdmin.import.downloadTemplate": {
    en: "Download CSV template",
    id: "Unduh templat CSV",
  },
  "projectAdmin.import.close": { en: "Close", id: "Tutup" },
  "projectAdmin.import.importCsv": { en: "Import CSV", id: "Impor CSV" },
  "projectAdmin.import.chooseFile": { en: "Choose CSV file", id: "Pilih berkas CSV" },
  "projectAdmin.import.reviewHint": {
    en: "Review the proposed mapping below before posting, nothing is saved until you confirm.",
    id: "Tinjau pemetaan yang diusulkan di bawah sebelum diposting; tidak ada yang tersimpan sampai Anda mengonfirmasi.",
  },
  "projectAdmin.import.description": { en: "Description", id: "Keterangan" },
  "projectAdmin.import.targetLine": { en: "Target line", id: "Baris tujuan" },
  "projectAdmin.import.createNewLine": { en: "+ Create new line item", id: "+ Buat item baru" },
  "projectAdmin.import.categoryLocked": { en: "{category} (locked)", id: "{category} (terkunci)" },
  "projectAdmin.import.posting": { en: "Posting…", id: "Memposting…" },
  "projectAdmin.import.post.one": { en: "Post 1 transaction", id: "Posting 1 transaksi" },
  "projectAdmin.import.post.other": { en: "Post {count} transactions", id: "Posting {count} transaksi" },
  "projectAdmin.import.success.one": { en: "Imported 1 transaction.", id: "1 transaksi diimpor." },
  "projectAdmin.import.success.other": { en: "Imported {count} transactions.", id: "{count} transaksi diimpor." },
  "projectAdmin.import.error.malformed": {
    en: "Malformed import payload.",
    id: "Format data impor tidak valid.",
  },
  "projectAdmin.import.error.noRows": { en: "No rows to import.", id: "Tidak ada baris untuk diimpor." },
  "projectAdmin.import.error.invalid": { en: "Invalid import data.", id: "Data impor tidak valid." },

  // ---------- Project audit trail ----------
  "projectAdmin.audit.when": { en: "When", id: "Waktu" },
  "projectAdmin.audit.who": { en: "Who", id: "Pengguna" },
  "projectAdmin.audit.action": { en: "Action", id: "Aksi" },
  "projectAdmin.audit.detail": { en: "Detail", id: "Detail" },
  "projectAdmin.audit.empty": {
    en: "No activity recorded yet for this project.",
    id: "Belum ada aktivitas tercatat untuk proyek ini.",
  },
  "projectAdmin.audit.projectCreated": { en: "Project created", id: "Proyek dibuat" },
  "projectAdmin.audit.projectCreatedDetail": { en: '"{name}" created.', id: '"{name}" dibuat.' },
  "projectAdmin.audit.projectCreatedDetailWithPeriod": {
    en: '"{name}" created ({period}).',
    id: '"{name}" dibuat ({period}).',
  },
  "projectAdmin.audit.lineAdded": { en: "Budget line added", id: "Baris anggaran ditambahkan" },
  "projectAdmin.audit.lineAddedDetail": {
    en: '{category} line "{item}" added at {amount}.',
    id: 'Baris {category} "{item}" ditambahkan sebesar {amount}.',
  },
  "projectAdmin.audit.lineUpdated": { en: "Budget line updated", id: "Baris anggaran diperbarui" },
  "projectAdmin.audit.lineUpdatedDetail": {
    en: '"{oldItem}" → "{newItem}", {oldAmount} → {newAmount}, status: {oldStatus} → {newStatus}.',
    id: '"{oldItem}" → "{newItem}", {oldAmount} → {newAmount}, status: {oldStatus} → {newStatus}.',
  },
  "projectAdmin.audit.lineRemoved": { en: "Budget line removed", id: "Baris anggaran dihapus" },
  "projectAdmin.audit.lineRemovedDetail": {
    en: '{category} line "{item}" ({amount}) removed.',
    id: 'Baris {category} "{item}" ({amount}) dihapus.',
  },
  "projectAdmin.audit.spendLogged": { en: "Spend logged", id: "Pengeluaran dicatat" },
  "projectAdmin.audit.spendLoggedDetail": {
    en: '{amount} logged against "{item}".',
    id: '{amount} dicatat untuk "{item}".',
  },
  "projectAdmin.audit.spendLoggedDetailWithNote": {
    en: '{amount} logged against "{item}": {note}.',
    id: '{amount} dicatat untuk "{item}": {note}.',
  },
  "projectAdmin.audit.importAction": { en: "Import Data", id: "Impor Data" },
  "projectAdmin.audit.importPosted.one": {
    en: "1 transaction posted, totaling {total}.",
    id: "1 transaksi diposting, total {total}.",
  },
  "projectAdmin.audit.importPosted.other": {
    en: "{count} transactions posted, totaling {total}.",
    id: "{count} transaksi diposting, total {total}.",
  },
  "projectAdmin.audit.importNewLines.one": {
    en: "1 new line item created.",
    id: "1 baris anggaran baru dibuat.",
  },
  "projectAdmin.audit.importNewLines.other": {
    en: "{count} new line items created.",
    id: "{count} baris anggaran baru dibuat.",
  },
  "projectAdmin.audit.platformAccess": {
    en: "Platform Admin support-case access",
    id: "Akses kasus dukungan Admin Platform",
  },

  // ---------- Practice Overview (platform admin) ----------
  "projectAdmin.platformAdmin.companies": { en: "Companies", id: "Perusahaan" },
  "projectAdmin.platformAdmin.totalOverdueAR": {
    en: "Total overdue AR",
    id: "Total piutang jatuh tempo",
  },
  "projectAdmin.platformAdmin.totalOverdueAP": {
    en: "Total overdue AP",
    id: "Total utang jatuh tempo",
  },
  "projectAdmin.platformAdmin.openApprovals": { en: "Open approvals", id: "Persetujuan terbuka" },
  "projectAdmin.platformAdmin.company": { en: "Company", id: "Perusahaan" },
  "projectAdmin.platformAdmin.overdueAR": { en: "Overdue AR", id: "Piutang jatuh tempo" },
  "projectAdmin.platformAdmin.overdueAP": { en: "Overdue AP", id: "Utang jatuh tempo" },
  "projectAdmin.platformAdmin.unreconciledLines": {
    en: "Unreconciled lines",
    id: "Baris belum direkonsiliasi",
  },
  "projectAdmin.platformAdmin.lastActivity": { en: "Last activity", id: "Aktivitas terakhir" },
  "projectAdmin.platformAdmin.noCompanies": {
    en: "No client companies yet.",
    id: "Belum ada perusahaan klien.",
  },
  "projectAdmin.platformAdmin.noActivity": { en: "No activity yet", id: "Belum ada aktivitas" },

  // ---------- Support-case detail (platform admin) ----------
  "projectAdmin.platformAdmin.detail.overdueReceivables": {
    en: "Overdue receivables ({count})",
    id: "Piutang jatuh tempo ({count})",
  },
  "projectAdmin.platformAdmin.detail.overduePayables": {
    en: "Overdue payables ({count})",
    id: "Utang jatuh tempo ({count})",
  },
  "projectAdmin.platformAdmin.detail.unreconciled": {
    en: "Unreconciled bank/cash lines ({count})",
    id: "Baris bank/kas belum direkonsiliasi ({count})",
  },
  "projectAdmin.platformAdmin.detail.openApprovals": {
    en: "Open approvals ({count})",
    id: "Persetujuan terbuka ({count})",
  },
  "projectAdmin.platformAdmin.detail.empty": { en: "Nothing here.", id: "Tidak ada data." },
  "projectAdmin.platformAdmin.detail.invoiceNo": { en: "Invoice #", id: "Faktur #" },
  "projectAdmin.platformAdmin.detail.customer": { en: "Customer", id: "Pelanggan" },
  "projectAdmin.platformAdmin.detail.dueDate": { en: "Due date", id: "Jatuh tempo" },
  "projectAdmin.platformAdmin.detail.billNo": { en: "Bill #", id: "Tagihan #" },
  "projectAdmin.platformAdmin.detail.vendor": { en: "Vendor", id: "Pemasok" },
  "projectAdmin.platformAdmin.detail.whoWhat": { en: "Who / what", id: "Siapa / apa" },
  "projectAdmin.platformAdmin.detail.expenseClaim": { en: "Expense claim", id: "Klaim biaya" },
  "projectAdmin.platformAdmin.detail.emergencyBudgetRequest": {
    en: "Emergency budget request",
    id: "Permintaan anggaran darurat",
  },

  // ---------- Support-case access request form/action ----------
  "projectAdmin.access.view": { en: "View", id: "Lihat" },
  "projectAdmin.access.reasonPlaceholder": {
    en: "Reason for viewing {company}…",
    id: "Alasan melihat {company}…",
  },
  "projectAdmin.access.opening": { en: "Opening…", id: "Membuka…" },
  "projectAdmin.access.error.invalidCompany": { en: "Invalid company.", id: "Perusahaan tidak valid." },
  "projectAdmin.access.error.reason": {
    en: "Enter a brief reason for this support case (at least 5 characters).",
    id: "Masukkan alasan singkat untuk kasus dukungan ini (minimal 5 karakter).",
  },
  "projectAdmin.access.error.companyNotFound": {
    en: "Company not found.",
    id: "Perusahaan tidak ditemukan.",
  },
};
