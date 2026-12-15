"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "id";

type Dict = Record<string, { en: string; id: string }>;

/**
 * Small, hand-rolled translation dictionary — not a full i18n framework.
 * English is the base language throughout the app (per the project's
 * tech-stack guide); switching to ID via the floating language button
 * translates this dictionary's keys plus every Chart of Accounts account
 * name (chart_of_accounts.nameEn / nameId, see src/lib/coa.ts). It does
 * not machine-translate the whole UI — scope is the shared chrome and
 * the Annual Budget / Chart of Accounts screens where bilingual content
 * actually lives.
 */
const DICT: Dict = {
  "lang.toggle.tooltip": { en: "Switch to Bahasa Indonesia", id: "Switch to English" },

  "annualBudget.title": { en: "Annual Company Budget", id: "Anggaran Tahunan Perusahaan" },
  "annualBudget.subtitle": {
    en: "Original budget plus any approved Emergency Budget Additions, never overwritten by them.",
    id: "Anggaran awal ditambah setiap Penambahan Anggaran Darurat yang disetujui, tidak pernah menimpanya.",
  },
  "annualBudget.viewDetail": { en: "View detailed budget by Chart of Accounts →", id: "Lihat rincian anggaran per Bagan Akun →" },
  "annualBudget.originalBudget": { en: "Original budget", id: "Anggaran awal" },
  "annualBudget.emergencyAdditions": { en: "Emergency additions", id: "Penambahan darurat" },
  "annualBudget.spentYtd": { en: "Spent YTD", id: "Terpakai (YTD)" },
  "annualBudget.available": { en: "Available", id: "Tersedia" },

  "coa.pageTitle": { en: "Annual Budget Detail", id: "Rincian Anggaran Tahunan" },
  "coa.pageSubtitle": {
    en: "Budgeted by Chart of Accounts, based on Indonesian PSAK and tax regulation.",
    id: "Dianggarkan berdasarkan Bagan Akun, mengacu pada PSAK dan peraturan perpajakan Indonesia.",
  },
  "coa.seedButton": { en: "Set up default Chart of Accounts", id: "Siapkan Bagan Akun bawaan" },
  "coa.seeded": { en: "Default Chart of Accounts created.", id: "Bagan Akun bawaan berhasil dibuat." },
  "coa.empty": {
    en: "This company has no Chart of Accounts yet.",
    id: "Perusahaan ini belum memiliki Bagan Akun.",
  },
  "coa.noLinesYet": {
    en: "No budget lines for this fiscal year yet, add one below.",
    id: "Belum ada baris anggaran untuk tahun fiskal ini, tambahkan di bawah.",
  },
  "coa.overview": { en: "Overview", id: "Ringkasan" },
  "coa.budgetByAccount": { en: "Budget by Account", id: "Anggaran per Akun" },
  "coa.account": { en: "Account", id: "Akun" },
  "coa.accountType": { en: "Type", id: "Jenis" },
  "coa.category": { en: "Category", id: "Kategori" },
  "coa.budget": { en: "Budget", id: "Anggaran" },
  "coa.actual": { en: "Actual", id: "Realisasi" },
  "coa.status": { en: "Status", id: "Status" },
  "coa.addLine": { en: "Add a budget line", id: "Tambah baris anggaran" },
  "coa.selectAccount": { en: "Account", id: "Akun" },
  "coa.logSpend": { en: "Log spend", id: "Catat pengeluaran" },
  "coa.totalBudget": { en: "Total budget", id: "Total anggaran" },
  "coa.totalActual": { en: "Total actual", id: "Total realisasi" },
  "coa.remaining": { en: "Remaining", id: "Sisa" },
  "coa.byType": { en: "By account type", id: "Berdasarkan jenis akun" },

  "accountType.Asset": { en: "Asset", id: "Aset" },
  "accountType.Liability": { en: "Liability", id: "Liabilitas" },
  "accountType.Equity": { en: "Equity", id: "Ekuitas" },
  "accountType.Revenue": { en: "Revenue", id: "Pendapatan" },
  "accountType.Expense": { en: "Expense", id: "Beban" },

  "coa.manageTab": { en: "Chart of Accounts", id: "Bagan Akun" },
  "coa.manageIntro": {
    en: "Add, edit, deactivate, and reorder the accounts your budgets are built on. Deactivated accounts stay on existing budget lines but drop off the list when adding new ones.",
    id: "Tambah, ubah, nonaktifkan, dan atur ulang urutan akun yang menjadi dasar anggaran Anda. Akun yang dinonaktifkan tetap ada pada baris anggaran yang sudah ada, tetapi tidak muncul lagi saat menambah baris baru.",
  },
  "coa.addAccount": { en: "Add account", id: "Tambah akun" },
  "coa.editAccount": { en: "Edit account", id: "Ubah akun" },
  "coa.code": { en: "Code", id: "Kode" },
  "coa.nameEnLabel": { en: "Name (English)", id: "Nama (Inggris)" },
  "coa.nameIdLabel": { en: "Name (Indonesian)", id: "Nama (Indonesia)" },
  "coa.active": { en: "Active", id: "Aktif" },
  "coa.inactive": { en: "Inactive", id: "Nonaktif" },
  "coa.deactivate": { en: "Deactivate", id: "Nonaktifkan" },
  "coa.reactivate": { en: "Reactivate", id: "Aktifkan" },
  "coa.moveUp": { en: "Move up", id: "Naik" },
  "coa.moveDown": { en: "Move down", id: "Turun" },
  "coa.save": { en: "Save", id: "Simpan" },
  "coa.cancel": { en: "Cancel", id: "Batal" },
  "coa.importData": { en: "Import Data", id: "Impor Data" },

  "companyWide.title": { en: "Comprehensive Company Budget", id: "Anggaran Perusahaan Komprehensif" },
  "companyWide.subtitle": {
    en: "The Annual Company Budget plus every project's budget, rolled up into one company-wide picture.",
    id: "Anggaran Tahunan Perusahaan ditambah anggaran setiap proyek, digabung menjadi satu gambaran perusahaan.",
  },
  "companyWide.totalBudgeted": { en: "Total budgeted", id: "Total dianggarkan" },
  "companyWide.totalActual": { en: "Total actual", id: "Total realisasi" },
  "companyWide.totalAvailable": { en: "Total available", id: "Total tersedia" },
  "companyWide.byProject": { en: "By project", id: "Berdasarkan proyek" },
  "companyWide.byAccountType": { en: "Annual budget by account type", id: "Anggaran tahunan berdasarkan jenis akun" },
  "companyWide.annualRow": { en: "Annual Company Budget (Chart of Accounts)", id: "Anggaran Tahunan Perusahaan (Bagan Akun)" },
  "companyWide.noProjects": { en: "No projects yet.", id: "Belum ada proyek." },
  "companyWide.currencyNote": {
    en: "Only IDR figures are included in the totals above. Projects in other currencies are listed below with their own totals but excluded from the company-wide sum to avoid mixing currencies.",
    id: "Hanya angka dalam IDR yang termasuk dalam total di atas. Proyek dengan mata uang lain tercantum di bawah dengan totalnya sendiri, tetapi tidak termasuk dalam jumlah perusahaan agar mata uang tidak tercampur.",
  },

  "topbar.dashboard": { en: "Dashboard", id: "Dasbor" },
  "topbar.settings": { en: "Settings", id: "Pengaturan" },
  "topbar.signOut": { en: "Sign out", id: "Keluar" },
  "topbar.uploadLogoHint": { en: "Click to upload your logo", id: "Klik untuk unggah logo Anda" },
  "topbar.tagline": { en: "Nalara Finansial • Budgeting Workspace", id: "Nalara Finansial • Ruang Kerja Anggaran" },

  "settings.title": { en: "Company Settings", id: "Pengaturan Perusahaan" },
  "settings.subtitle": {
    en: "Your logo and brand accent color are used across this dashboard, only Client Admins can change them.",
    id: "Logo dan warna aksen merek Anda digunakan di seluruh dasbor ini, hanya Admin Klien yang dapat mengubahnya.",
  },
  "settings.brandingCard": { en: "Logo & brand color", id: "Logo & warna merek" },
  "settings.readOnlyNote": {
    en: "Only a Client Admin can change the company logo and brand color.",
    id: "Hanya Admin Klien yang dapat mengubah logo dan warna merek perusahaan.",
  },

  // ---------- Dashboard hub (Phase 23) ----------
  "hub.welcome": { en: "Welcome, {email}", id: "Selamat datang, {email}" },
  "hub.whatToWorkOn": { en: "What would you like to work on?", id: "Apa yang ingin Anda kerjakan?" },
  "hub.pickFeature": {
    en: "Pick a feature below — each opens its own dedicated page.",
    id: "Pilih salah satu fitur di bawah — masing-masing membuka halamannya sendiri.",
  },
  "hub.companyBudget.title": { en: "Company Budget Level", id: "Anggaran Tingkat Perusahaan" },
  "hub.companyBudget.desc": {
    en: "Your company's primary budget, tracked by Chart of Accounts, plus Emergency Budget Additions.",
    id: "Anggaran utama perusahaan Anda, dilacak berdasarkan Bagan Akun, ditambah Penambahan Anggaran Darurat.",
  },
  "hub.accounting.title": { en: "Accounting", id: "Akuntansi" },
  "hub.accounting.desc": {
    en: "Double-entry bookkeeping — journal entries, general ledger, and financial statements.",
    id: "Pembukuan berpasangan — jurnal, buku besar, dan laporan keuangan.",
  },
  "hub.pos.title": { en: "Point of Sale", id: "Kasir (Point of Sale)" },
  "hub.pos.desc": {
    en: "Restaurant & cafe order entry and checkout, synced straight into your ledger and inventory.",
    id: "Pemesanan & kasir untuk restoran & kafe, tersinkron langsung ke buku besar dan persediaan Anda.",
  },
  "hub.settings.title": { en: "Teammates & Settings", id: "Anggota Tim & Pengaturan" },
  "hub.settings.desc": {
    en: "Manage teammates, your company logo, and brand accent color.",
    id: "Kelola anggota tim, logo perusahaan, dan warna aksen merek Anda.",
  },
  "hub.platformAdmin.title": { en: "Practice Overview", id: "Ikhtisar Praktik" },
  "hub.platformAdmin.desc": {
    en: "Every client company's health at a glance — overdue AR/AP, unreconciled cash, open approvals.",
    id: "Kondisi setiap perusahaan klien sekilas — piutang/utang jatuh tempo, kas belum direkonsiliasi, persetujuan tertunda.",
  },
  "hub.stat.availableFy": { en: "Available FY{year}: {amount}", id: "Tersedia TA{year}: {amount}" },
  "hub.stat.journalEntry.one": { en: "1 journal entry posted", id: "1 jurnal diposting" },
  "hub.stat.journalEntry.other": { en: "{count} journal entries posted", id: "{count} jurnal diposting" },
  "hub.stat.posOrder.one": { en: "1 sale recorded", id: "1 penjualan tercatat" },
  "hub.stat.posOrder.other": { en: "{count} sales recorded", id: "{count} penjualan tercatat" },
  "hub.stat.teammate.one": { en: "1 teammate", id: "1 anggota tim" },
  "hub.stat.teammate.other": { en: "{count} teammates", id: "{count} anggota tim" },
  "hub.stat.clientCompany.one": { en: "1 client company", id: "1 perusahaan klien" },
  "hub.stat.clientCompany.other": { en: "{count} client companies", id: "{count} perusahaan klien" },

  "setup.complete": { en: "🎉 Setup complete — you're ready to go.", id: "🎉 Persiapan selesai — Anda siap memulai." },
  "setup.hide": { en: "Hide", id: "Sembunyikan" },
  "setup.title": { en: "Get set up", id: "Mulai persiapan" },
  "setup.progress": {
    en: "{done} of {total} done — a few quick steps to get the most out of Nalara Finansial.",
    id: "{done} dari {total} selesai — beberapa langkah singkat agar Nalara Finansial makin optimal.",
  },
  "setup.hideThis": { en: "Hide this", id: "Sembunyikan ini" },
  "setup.go": { en: "Go →", id: "Buka →" },
  "setup.step.profile.label": { en: "Add your company address", id: "Tambahkan alamat perusahaan Anda" },
  "setup.step.profile.desc": {
    en: "Shown on every invoice and bill PDF you send out.",
    id: "Ditampilkan pada setiap PDF faktur dan tagihan yang Anda kirim.",
  },
  "setup.step.coa.label": { en: "Your Chart of Accounts is ready", id: "Bagan Akun Anda sudah siap" },
  "setup.step.coa.desc": {
    en: "Seeded automatically for you — review or customize it anytime.",
    id: "Dibuat otomatis untuk Anda — tinjau atau sesuaikan kapan saja.",
  },
  "setup.step.teammate.label": { en: "Invite your team", id: "Undang tim Anda" },
  "setup.step.teammate.desc": {
    en: "Bring in an Accountant, Bookkeeper, or Viewer to work alongside you.",
    id: "Ajak Akuntan, Pembukuan, atau Peninjau untuk bekerja bersama Anda.",
  },
  "setup.step.invoice.label": { en: "Issue your first invoice", id: "Terbitkan faktur pertama Anda" },
  "setup.step.invoice.desc": {
    en: "See the whole flow — from customer to PDF to payment — end to end.",
    id: "Lihat keseluruhan alurnya — dari pelanggan hingga PDF dan pembayaran — dari awal sampai akhir.",
  },

  "role.Client Admin": { en: "Client Admin", id: "Admin Klien" },
  "role.Accountant": { en: "Accountant", id: "Akuntan" },
  "role.Bookkeeper": { en: "Bookkeeper", id: "Pembukuan" },
  "role.Viewer": { en: "Viewer", id: "Peninjau" },
  "role.Nalara Platform Admin": { en: "Nalara Platform Admin", id: "Admin Platform Nalara" },

  // ---------- Point of Sale (Phase 22/23) ----------
  "pos.pageTitle": { en: "Point of Sale", id: "Kasir (Point of Sale)" },
  "pos.pageSubtitle": {
    en: "Restaurant & cafe order entry, checkout, and sales history.",
    id: "Pemesanan, kasir, dan riwayat penjualan untuk restoran & kafe.",
  },
  "pos.notLinked": { en: "Your account isn't linked to a company.", id: "Akun Anda belum tertaut ke perusahaan." },
  "pos.tab.terminal": { en: "Terminal", id: "Kasir" },
  "pos.tab.menu": { en: "Menu", id: "Menu" },
  "pos.tab.history": { en: "Sales History", id: "Riwayat Penjualan" },
  "pos.todaysSales": { en: "Today's sales so far: {amount}", id: "Penjualan hari ini: {amount}" },

  "pos.terminal.all": { en: "All", id: "Semua" },
  "pos.terminal.noItems": { en: "No menu items yet — add some on the Menu tab.", id: "Belum ada menu — tambahkan di tab Menu." },
  "pos.terminal.tracked": { en: "Tracked", id: "Terlacak" },
  "pos.terminal.currentOrder": { en: "Current Order", id: "Pesanan Saat Ini" },
  "pos.terminal.emptyCart": { en: "Tap a menu item to add it to the order.", id: "Ketuk menu untuk menambahkannya ke pesanan." },
  "pos.terminal.each": { en: "each", id: "per item" },
  "pos.terminal.orderLabel": { en: "Table / label (optional)", id: "Meja / label (opsional)" },
  "pos.terminal.orderLabelPlaceholder": { en: "e.g. Table 4, Take Away", id: "cth. Meja 4, Bawa Pulang" },
  "pos.terminal.discount": { en: "Discount (Rp)", id: "Diskon (Rp)" },
  "pos.terminal.ppnToggle": { en: "Add 11% PPN (VAT Output)", id: "Tambahkan PPN 11% (PPN Keluaran)" },
  "pos.terminal.paymentMethod": { en: "Payment method", id: "Metode pembayaran" },
  "pos.terminal.depositedInto": { en: "Deposited into", id: "Masuk ke akun" },
  "pos.terminal.chooseAccount": { en: "Choose an account…", id: "Pilih akun…" },
  "pos.terminal.subtotal": { en: "Subtotal", id: "Subtotal" },
  "pos.terminal.discountLine": { en: "Discount", id: "Diskon" },
  "pos.terminal.ppnEst": { en: "PPN (est.)", id: "PPN (perkiraan)" },
  "pos.terminal.total": { en: "Total", id: "Total" },
  "pos.terminal.charging": { en: "Charging…", id: "Memproses…" },
  "pos.terminal.completeSale": { en: "Complete Sale — {amount}", id: "Selesaikan Penjualan — {amount}" },
  "pos.payment.Cash": { en: "Cash", id: "Tunai" },
  "pos.payment.Card": { en: "Card", id: "Kartu" },
  "pos.payment.QRIS": { en: "QRIS", id: "QRIS" },
  "pos.payment.Other": { en: "Other", id: "Lainnya" },

  "pos.loyalty.customer": { en: "Loyalty customer", id: "Pelanggan loyalitas" },
  "pos.loyalty.searchPlaceholder": { en: "Search by name or phone…", id: "Cari berdasarkan nama atau nomor telepon…" },
  "pos.loyalty.searching": { en: "Searching…", id: "Mencari…" },
  "pos.loyalty.noMatches": { en: "No matching customers", id: "Tidak ada pelanggan yang cocok" },
  "pos.loyalty.balance": { en: "{points} pts", id: "{points} poin" },
  "pos.loyalty.change": { en: "Change", id: "Ganti" },
  "pos.loyalty.redeemLabel": { en: "Redeem points (up to {max})", id: "Tukar poin (maks. {max})" },
  "pos.loyalty.redeemValue": { en: "Worth {amount} off", id: "Senilai potongan {amount}" },
  "pos.loyalty.redeemLine": { en: "Points redeemed", id: "Poin ditukar" },

  "pos.menu.categoriesTitle": { en: "Categories", id: "Kategori" },
  "pos.menu.categoryNameLabel": { en: "Name", id: "Nama" },
  "pos.menu.categoryNamePlaceholder": { en: "e.g. Mains, Drinks, Desserts", id: "cth. Makanan Utama, Minuman, Pencuci Mulut" },
  "pos.menu.add": { en: "Add", id: "Tambah" },
  "pos.menu.noCategories": { en: "No categories yet — add one above.", id: "Belum ada kategori — tambahkan di atas." },
  "pos.menu.itemsTitle": { en: "Menu Items", id: "Menu" },
  "pos.menu.itemName": { en: "Name", id: "Nama" },
  "pos.menu.itemNamePlaceholder": { en: "e.g. Nasi Goreng", id: "cth. Nasi Goreng" },
  "pos.menu.itemPrice": { en: "Price (Rp)", id: "Harga (Rp)" },
  "pos.menu.itemCategory": { en: "Category", id: "Kategori" },
  "pos.menu.noCategory": { en: "No category", id: "Tanpa kategori" },
  "pos.menu.revenueAccount": { en: "Revenue account", id: "Akun pendapatan" },
  "pos.menu.taxable": { en: "Taxable (PPN applies)", id: "Kena pajak (berlaku PPN)" },
  "pos.menu.deductStock": { en: "Deduct from inventory stock", id: "Kurangi dari stok persediaan" },
  "pos.menu.inventoryItem": { en: "Inventory item", id: "Barang persediaan" },
  "pos.menu.chooseItem": { en: "Choose an item…", id: "Pilih barang…" },
  "pos.menu.warehouse": { en: "Warehouse", id: "Gudang" },
  "pos.menu.chooseWarehouse": { en: "Choose a warehouse…", id: "Pilih gudang…" },
  "pos.menu.addMenuItem": { en: "Add menu item", id: "Tambah menu" },
  "pos.menu.noItems": { en: "No menu items yet — add one above before opening the terminal.", id: "Belum ada menu — tambahkan dulu sebelum membuka kasir." },
  "pos.menu.tracks": { en: "tracks", id: "melacak" },
  "pos.menu.nonTaxable": { en: "non-taxable", id: "tidak kena pajak" },
  "pos.menu.deactivate": { en: "Deactivate", id: "Nonaktifkan" },
  "pos.menu.reactivate": { en: "Reactivate", id: "Aktifkan" },
  "pos.menu.inactive": { en: "Inactive", id: "Nonaktif" },

  "pos.history.empty": { en: "No sales recorded yet.", id: "Belum ada penjualan tercatat." },
  "pos.history.void": { en: "Void", id: "Batalkan" },
  "pos.history.settle": { en: "Settle this tab", id: "Selesaikan tagihan" },
  "pos.history.kiosk": { en: "Kiosk", id: "Kios" },
  "pos.history.status.Open": { en: "Open", id: "Berjalan" },
  "pos.history.status.Completed": { en: "Completed", id: "Selesai" },
  "pos.history.status.Voided": { en: "Voided", id: "Dibatalkan" },
  "pos.history.status.Cancelled": { en: "Cancelled", id: "Dibatalkan" },

  // ---------- Table/Floor, Kitchen Display, Kiosk, Multi-Outlet (Phase 26) ----------
  "pos.tab.floor": { en: "Floor", id: "Meja" },
  "pos.outlet.switcher": { en: "Outlet", id: "Outlet" },
  "pos.outlet.unassigned": { en: "Your account isn't assigned to an outlet yet, ask your Client Admin to assign you to one in Settings.", id: "Akun Anda belum ditugaskan ke outlet, minta Admin Klien menugaskan Anda di Pengaturan." },
  "pos.outlet.none": { en: "No outlets set up yet — ask your Client Admin to add one.", id: "Belum ada outlet — minta Admin Klien menambahkannya." },
  "pos.tab.setup": { en: "Setup", id: "Pengaturan" },
  "pos.outlet.panelTitle": { en: "Outlets", id: "Outlet" },
  "pos.outlet.panelHint": { en: "Manage this company's outlets, addresses, and self-order kiosk links — the same outlets your ERP app's Inventory settings show, if you use both.", id: "Kelola outlet perusahaan ini, alamat, dan tautan kiosk pesan-sendiri — outlet yang sama yang ditampilkan di pengaturan Persediaan aplikasi ERP Anda, jika Anda memakai keduanya." },
  "pos.outlet.addOutlet": { en: "Add outlet", id: "Tambah outlet" },
  "pos.outlet.nameLabel": { en: "Outlet name", id: "Nama outlet" },
  "pos.outlet.namePlaceholder": { en: "e.g. Main Outlet", id: "misalnya Outlet Utama" },
  "pos.outlet.noneYet": { en: "No outlets yet — add your first one above.", id: "Belum ada outlet — tambahkan yang pertama di atas." },
  "pos.outlet.address": { en: "Address", id: "Alamat" },
  "pos.outlet.addressPlaceholder": { en: "Street address", id: "Alamat jalan" },
  "pos.outlet.phone": { en: "Phone", id: "Telepon" },
  "pos.outlet.phonePlaceholder": { en: "Phone number", id: "Nomor telepon" },
  "pos.outlet.save": { en: "Save", id: "Simpan" },
  "pos.outlet.kioskLink": { en: "Self-order kiosk link", id: "Tautan kiosk pesan-sendiri" },
  "pos.outlet.noKioskLink": { en: "No kiosk link yet.", id: "Belum ada tautan kiosk." },
  "pos.outlet.generateLink": { en: "Generate link", id: "Buat tautan" },
  "pos.outlet.regenerateLink": { en: "Regenerate link", id: "Buat ulang tautan" },
  "pos.outlet.createPrompt": { en: "Let's get your outlet set up before you start selling.", id: "Ayo siapkan outlet Anda sebelum mulai berjualan." },
  "pos.outlet.createButton": { en: "Create outlet", id: "Buat outlet" },

  "pos.floor.status.Available": { en: "Available", id: "Tersedia" },
  "pos.floor.status.Occupied": { en: "Occupied", id: "Terisi" },
  "pos.floor.status.NeedsBill": { en: "Needs bill", id: "Minta bon" },
  "pos.floor.status.Reserved": { en: "Reserved", id: "Dipesan" },
  "pos.floor.seats": { en: "{count} seats", id: "{count} kursi" },
  "pos.floor.noSection": { en: "Tables", id: "Meja" },
  "pos.floor.newTakeaway": { en: "New takeaway tab", id: "Tab bawa pulang baru" },
  "pos.floor.noTables": { en: "No tables set up at this outlet yet.", id: "Belum ada meja di outlet ini." },
  "pos.floor.noTablesManage": { en: "No tables set up yet — add some on the Menu tab.", id: "Belum ada meja — tambahkan di tab Menu." },

  "pos.tables.title": { en: "Tables", id: "Meja" },
  "pos.tables.name": { en: "Table name", id: "Nama meja" },
  "pos.tables.namePlaceholder": { en: "e.g. Table 4", id: "cth. Meja 4" },
  "pos.tables.section": { en: "Section (optional)", id: "Zona (opsional)" },
  "pos.tables.sectionPlaceholder": { en: "e.g. Patio, Upstairs", id: "cth. Teras, Lantai Atas" },
  "pos.tables.seats": { en: "Seats (optional)", id: "Kursi (opsional)" },
  "pos.tables.add": { en: "Add table", id: "Tambah meja" },
  "pos.tables.none": { en: "No tables at this outlet yet — add one above.", id: "Belum ada meja di outlet ini — tambahkan di atas." },
  "pos.tables.shape": { en: "Shape", id: "Bentuk" },
  "pos.tables.shapeSquare": { en: "Square", id: "Persegi" },
  "pos.tables.shapeRound": { en: "Round", id: "Bundar" },
  "pos.tables.shapeRectangle": { en: "Long table", id: "Meja panjang" },
  "pos.inventory.panelTitle": { en: "Inventory & Purchasing", id: "Persediaan & Pembelian" },
  "pos.inventory.itemsTitle": { en: "Inventory items", id: "Barang persediaan" },
  "pos.inventory.sku": { en: "SKU", id: "SKU" },
  "pos.inventory.skuPlaceholder": { en: "e.g. SKU-001", id: "misalnya SKU-001" },
  "pos.inventory.itemName": { en: "Name", id: "Nama" },
  "pos.inventory.itemNamePlaceholder": { en: "e.g. Chicken Breast", id: "misalnya Dada Ayam" },
  "pos.inventory.unit": { en: "Unit", id: "Satuan" },
  "pos.inventory.inventoryAccount": { en: "Inventory account", id: "Akun persediaan" },
  "pos.inventory.cogsAccount": { en: "COGS account", id: "Akun HPP" },
  "pos.inventory.chooseAccount": { en: "Choose…", id: "Pilih…" },
  "pos.inventory.addItem": { en: "Add item", id: "Tambah barang" },
  "pos.inventory.noItems": { en: "No inventory items yet — add one above.", id: "Belum ada barang persediaan — tambahkan di atas." },
  "pos.inventory.purchaseTitle": { en: "Purchase stock", id: "Beli stok" },
  "pos.inventory.purchaseHint": {
    en: "Record a purchase to add stock and post it to your books — debits Inventory, credits the account you paid from.",
    id: "Catat pembelian untuk menambah stok dan mencatatnya ke buku besar — mendebit Persediaan, mengkredit akun yang Anda bayarkan.",
  },
  "pos.inventory.needItemAndOutlet": {
    en: "Add at least one inventory item before purchasing stock.",
    id: "Tambahkan setidaknya satu barang persediaan sebelum membeli stok.",
  },
  "pos.inventory.quantity": { en: "Quantity", id: "Jumlah" },
  "pos.inventory.unitCost": { en: "Unit cost", id: "Harga satuan" },
  "pos.inventory.paidFrom": { en: "Paid from", id: "Dibayar dari" },
  "pos.inventory.date": { en: "Date", id: "Tanggal" },
  "pos.inventory.memo": { en: "Memo (optional)", id: "Catatan (opsional)" },
  "pos.inventory.memoPlaceholder": { en: "e.g. Market run", id: "misalnya Belanja pasar" },
  "pos.inventory.postPurchase": { en: "Post purchase", id: "Catat pembelian" },
  "pos.inventory.openLink": { en: "Inventory", id: "Persediaan" },
  "pos.inventory.pageTitle": { en: "Inventory & stock", id: "Persediaan & stok" },
  "pos.inventory.pageSubtitle": { en: "Stock on hand, receiving, counts, recipes and margins — all posting to the books.", id: "Stok, penerimaan, hitung fisik, resep dan margin — semuanya tercatat ke pembukuan." },
  "pos.inventory.backToPos": { en: "← Back to POS", id: "← Kembali ke Kasir" },
  "pos.inventory.tab.stock": { en: "Stock", id: "Stok" },
  "pos.inventory.tab.receive": { en: "Receiving", id: "Penerimaan" },
  "pos.inventory.tab.count": { en: "Stock take", id: "Hitung fisik" },
  "pos.inventory.tab.recipes": { en: "Recipes & margins", id: "Resep & margin" },
  "pos.inventory.tab.movements": { en: "Movements", id: "Mutasi" },
  "pos.inventory.category": { en: "Category", id: "Kategori" },
  "pos.inventory.categoryPlaceholder": { en: "Food, Beverage, Packaging…", id: "Makanan, Minuman, Kemasan…" },
  "pos.inventory.parLevel": { en: "Par level", id: "Stok minimum" },
  "pos.inventory.reorderQuantity": { en: "Reorder qty", id: "Jumlah pesan ulang" },
  "pos.inventory.onHand": { en: "On hand", id: "Tersedia" },
  "pos.inventory.avgCost": { en: "Avg cost", id: "Harga rata-rata" },
  "pos.inventory.stockValue": { en: "Value", id: "Nilai" },
  "pos.inventory.lowStock": { en: "Below par", id: "Di bawah minimum" },
  "pos.inventory.noStockItems": { en: "No inventory items yet — add one above.", id: "Belum ada barang persediaan — tambahkan di atas." },
  "pos.inventory.receivingTitle": { en: "Receive stock", id: "Terima stok" },
  "pos.inventory.receivingHint": { en: "A market run or supplier delivery. Each line rolls the item's moving-average cost and posts Dr Inventory / Cr the payment account.", id: "Belanja pasar atau kiriman supplier. Setiap baris memperbarui harga rata-rata dan mencatat Dr Persediaan / Cr akun pembayaran." },
  "pos.inventory.supplier": { en: "Supplier (optional)", id: "Supplier (opsional)" },
  "pos.inventory.chooseSupplier": { en: "No supplier", id: "Tanpa supplier" },
  "pos.inventory.paymentSource": { en: "Paid from", id: "Dibayar dari" },
  "pos.inventory.addLine": { en: "+ Add line", id: "+ Tambah baris" },
  "pos.inventory.removeLine": { en: "Remove", id: "Hapus" },
  "pos.inventory.lineItem": { en: "Item", id: "Barang" },
  "pos.inventory.lineTotal": { en: "Line total", id: "Total baris" },
  "pos.inventory.receiptTotal": { en: "Receipt total", id: "Total penerimaan" },
  "pos.inventory.postReceiving": { en: "Post receiving", id: "Catat penerimaan" },
  "pos.inventory.recentReceipts": { en: "Recent receipts", id: "Penerimaan terakhir" },
  "pos.inventory.noReceipts": { en: "No receipts yet.", id: "Belum ada penerimaan." },
  "pos.inventory.countTitle": { en: "Stock take", id: "Hitung fisik" },
  "pos.inventory.countHint": { en: "Enter what you actually counted. Differences post as an inventory adjustment (loss → COGS, gain → inventory).", id: "Masukkan jumlah hasil hitung. Selisih dicatat sebagai penyesuaian persediaan (kurang → HPP, lebih → persediaan)." },
  "pos.inventory.systemQty": { en: "System", id: "Sistem" },
  "pos.inventory.countedQty": { en: "Counted", id: "Hasil hitung" },
  "pos.inventory.variance": { en: "Variance", id: "Selisih" },
  "pos.inventory.postCount": { en: "Post stock take", id: "Catat hitung fisik" },
  "pos.inventory.recentTakes": { en: "Recent stock takes", id: "Hitung fisik terakhir" },
  "pos.inventory.noTakes": { en: "No stock takes yet.", id: "Belum ada hitung fisik." },
  "pos.inventory.recipeTitle": { en: "Recipes (BOM)", id: "Resep (BOM)" },
  "pos.inventory.recipeHint": { en: "Ingredients consumed per one sold menu item, in the ingredient's base unit. Sales deduct them automatically and post COGS.", id: "Bahan yang terpakai untuk satu menu terjual, dalam satuan dasar bahan. Penjualan otomatis mengurangi stok dan mencatat HPP." },
  "pos.inventory.chooseMenuItem": { en: "Choose a menu item", id: "Pilih menu" },
  "pos.inventory.ingredients": { en: "Ingredients", id: "Bahan" },
  "pos.inventory.addIngredient": { en: "+ Add ingredient", id: "+ Tambah bahan" },
  "pos.inventory.saveRecipe": { en: "Save recipe", id: "Simpan resep" },
  "pos.inventory.clearRecipe": { en: "Clear recipe", id: "Hapus resep" },
  "pos.inventory.currentRecipe": { en: "Current recipe", id: "Resep saat ini" },
  "pos.inventory.noRecipe": { en: "No recipe — this item sells without stock deduction.", id: "Belum ada resep — menu ini dijual tanpa potong stok." },
  "pos.inventory.menuItem": { en: "Menu item", id: "Menu" },
  "pos.inventory.price": { en: "Price", id: "Harga" },
  "pos.inventory.theoreticalCost": { en: "Theoretical cost", id: "HPP teoretis" },
  "pos.inventory.margin": { en: "Margin", id: "Margin" },
  "pos.inventory.marginPct": { en: "Margin %", id: "Margin %" },
  "pos.inventory.noMenuItems": { en: "No menu items yet.", id: "Belum ada menu." },
  "pos.inventory.movementsTitle": { en: "Stock movements", id: "Mutasi stok" },
  "pos.inventory.noMovements": { en: "No movements yet.", id: "Belum ada mutasi." },
  "pos.inventory.movementType": { en: "Type", id: "Jenis" },
  "pos.inventory.movementReceipt": { en: "Receipt", id: "Masuk" },
  "pos.inventory.movementIssue": { en: "Issue", id: "Keluar" },
  "pos.inventory.movementAdjustment": { en: "Adjustment", id: "Penyesuaian" },
  "pos.inventory.reference": { en: "Reference", id: "Referensi" },
  "pos.inventory.chooseItem": { en: "Choose an item", id: "Pilih barang" },
  "pos.inventory.saving": { en: "Saving…", id: "Menyimpan…" },
  "pos.inventory.saved": { en: "Saved.", id: "Tersimpan." },
  "pos.inventory.genericError": { en: "Something went wrong, please try again.", id: "Terjadi kesalahan, coba lagi." },
  "close.pageTitle": { en: "Day close", id: "Tutup hari" },
  "close.pageSubtitle": { en: "Reconcile the drawer and sign off the shift — the over/short lands in the books.", id: "Cocokkan kas dan tutup shift — selisih kas tercatat ke pembukuan." },
  "close.backToPos": { en: "← Back to POS", id: "← Kembali ke Kasir" },
  "close.date": { en: "Business date", id: "Tanggal usaha" },
  "close.load": { en: "Load", id: "Muat" },
  "close.sales": { en: "Sales", id: "Penjualan" },
  "close.orders": { en: "Orders", id: "Pesanan" },
  "close.cogs": { en: "COGS", id: "HPP" },
  "close.grossProfit": { en: "Gross profit", id: "Laba kotor" },
  "close.ppn": { en: "PPN", id: "PPN" },
  "close.stockVariance": { en: "Stock variance", id: "Selisih stok" },
  "close.paymentMix": { en: "Payment mix", id: "Metode pembayaran" },
  "close.method.cash": { en: "Cash", id: "Tunai" },
  "close.method.card": { en: "Card", id: "Kartu" },
  "close.method.qris": { en: "QRIS", id: "QRIS" },
  "close.method.other": { en: "Other", id: "Lainnya" },
  "close.discounts": { en: "Discounts", id: "Diskon" },
  "close.cashTitle": { en: "Cash reconciliation", id: "Rekonsiliasi kas" },
  "close.openingFloat": { en: "Opening float", id: "Modal awal kas" },
  "close.cashSales": { en: "Cash sales", id: "Penjualan tunai" },
  "close.expected": { en: "Expected in drawer", id: "Seharusnya di kasir" },
  "close.counted": { en: "Counted cash", id: "Kas hasil hitung" },
  "close.variance": { en: "Variance", id: "Selisih" },
  "close.closedAt": { en: "Closed at", id: "Ditutup pada" },
  "close.checkedBy": { en: "Checked by", id: "Diperiksa oleh" },
  "close.checkedByPlaceholder": { en: "Name", id: "Nama" },
  "close.closedBadge": { en: "Day closed", id: "Hari sudah ditutup" },
  "close.memo": { en: "Note", id: "Catatan" },
  "close.memoPlaceholder": { en: "Optional note", id: "Catatan opsional" },
  "close.closeDay": { en: "Close the day", id: "Tutup hari" },
  "close.closing": { en: "Closing…", id: "Menutup…" },
  "close.overShortHint": { en: "A difference posts Dr/Cr 8102 Other Non-Operating Expense against Cash.", id: "Selisih dicatat Dr/Cr 8102 Beban Lain-lain di Luar Usaha terhadap Kas." },
  "close.recent": { en: "Recent closes", id: "Tutup hari terakhir" },
  "close.noRecent": { en: "No day closes yet.", id: "Belum ada tutup hari." },
  "mgr.pageTitle": { en: "Manager", id: "Manajer" },
  "mgr.pageSubtitle": { en: "Sales, margin, mix, stock and shift health for this outlet.", id: "Penjualan, margin, metode bayar, stok dan kondisi shift outlet ini." },
  "mgr.backToPos": { en: "← Back to POS", id: "← Kembali ke Kasir" },
  "mgr.today": { en: "Today", id: "Hari ini" },
  "mgr.last7": { en: "Last 7 days", id: "7 hari terakhir" },
  "mgr.last30": { en: "Last 30 days", id: "30 hari terakhir" },
  "mgr.revenue": { en: "Revenue", id: "Pendapatan" },
  "mgr.orders": { en: "Orders", id: "Pesanan" },
  "mgr.avgTicket": { en: "Avg ticket", id: "Rata-rata nota" },
  "mgr.cogs": { en: "COGS", id: "HPP" },
  "mgr.grossProfit": { en: "Gross profit", id: "Laba kotor" },
  "mgr.openTabs": { en: "Open tabs", id: "Meja terbuka" },
  "mgr.daily": { en: "Daily sales", id: "Penjualan harian" },
  "mgr.noSales": { en: "No sales in this range yet.", id: "Belum ada penjualan pada rentang ini." },
  "mgr.paymentMix": { en: "Payment mix", id: "Metode pembayaran" },
  "mgr.discounts": { en: "Discounts", id: "Diskon" },
  "mgr.ppn": { en: "PPN", id: "PPN" },
  "mgr.labourNote": { en: "Labour cost comes from payroll in the ERP once staff time is tracked there — deferred to a later phase.", id: "Biaya tenaga kerja berasal dari payroll di ERP setelah jam kerja staf dicatat — ditunda ke fase berikutnya." },
  "mgr.topItems": { en: "Top items", id: "Menu terlaris" },
  "mgr.qty": { en: "Qty", id: "Jumlah" },
  "mgr.lowStock": { en: "Below par", id: "Di bawah minimum" },
  "mgr.belowPar": { en: "Below par", id: "Di bawah minimum" },
  "mgr.noLowStock": { en: "Everything is at or above par.", id: "Semua stok di atas atau sama dengan minimum." },
  "mgr.recentCloses": { en: "Recent closes", id: "Tutup hari terakhir" },
  "mgr.noCloses": { en: "No day closes yet.", id: "Belum ada tutup hari." },
  "rep.pageTitle": { en: "Reports", id: "Laporan" },
  "rep.pageSubtitle": { en: "Sales, margins, stock variance and purchases for this outlet.", id: "Penjualan, margin, selisih stok dan pembelian outlet ini." },
  "rep.backToPos": { en: "← Back to POS", id: "← Kembali ke Kasir" },
  "rep.last7": { en: "7 days", id: "7 hari" },
  "rep.last30": { en: "30 days", id: "30 hari" },
  "rep.last90": { en: "90 days", id: "90 hari" },
  "rep.groupBy": { en: "Group by", id: "Kelompokkan" },
  "rep.group.day": { en: "Day", id: "Hari" },
  "rep.group.category": { en: "Category", id: "Kategori" },
  "rep.group.item": { en: "Item", id: "Menu" },
  "rep.group.payment": { en: "Payment", id: "Pembayaran" },
  "rep.tab.sales": { en: "Sales", id: "Penjualan" },
  "rep.tab.margin": { en: "Margin", id: "Margin" },
  "rep.tab.stock": { en: "Stock variance", id: "Selisih stok" },
  "rep.tab.purchases": { en: "Purchases", id: "Pembelian" },
  "rep.qty": { en: "Qty", id: "Jumlah" },
  "rep.orders": { en: "Orders", id: "Pesanan" },
  "rep.revenue": { en: "Revenue", id: "Pendapatan" },
  "rep.salesTotal": { en: "Total in range", id: "Total periode" },
  "rep.importedNote": { en: "Includes historical sales imported from the previous system.", id: "Termasuk penjualan historis yang diimpor dari sistem sebelumnya." },
  "rep.marginNote": { en: "Margin uses current recipes and moving-average costs; imported historical sales are excluded because they carry no cost basis.", id: "Margin memakai resep dan harga rata-rata saat ini; penjualan historis impor tidak dihitung karena tidak memiliki dasar biaya." },
  "rep.noData": { en: "No data in this range yet.", id: "Belum ada data pada periode ini." },
  "rep.cogs": { en: "COGS", id: "HPP" },
  "rep.margin": { en: "Margin", id: "Margin" },
  "rep.marginPct": { en: "Margin %", id: "Margin %" },
  "rep.noRecipe": { en: "no recipe", id: "tanpa resep" },
  "rep.item": { en: "Item", id: "Barang" },
  "rep.expected": { en: "Expected", id: "Sistem" },
  "rep.counted": { en: "Counted", id: "Hitung" },
  "rep.variance": { en: "Variance", id: "Selisih" },
  "rep.value": { en: "Value", id: "Nilai" },
  "rep.noStockTakes": { en: "No stock takes yet.", id: "Belum ada hitung fisik." },
  "rep.noReceipts": { en: "No purchases received yet.", id: "Belum ada pembelian diterima." },
  "rep.unitCost": { en: "Unit cost", id: "Harga satuan" },
  "rep.lineTotal": { en: "Line total", id: "Total baris" },
  "pos.menu.station": { en: "Station", id: "Stasiun" },
  "pos.menu.course": { en: "Course", id: "Giliran" },
  "pos.menu.course.starter": { en: "Starter", id: "Pembuka" },
  "pos.menu.course.main": { en: "Main", id: "Utama" },
  "pos.menu.course.dessert": { en: "Dessert", id: "Penutup" },
  "pos.kitchen.stationAll": { en: "All stations", id: "Semua stasiun" },
  "pos.kitchen.course.starter": { en: "Starters", id: "Pembuka" },
  "pos.kitchen.course.main": { en: "Mains", id: "Utama" },
  "pos.kitchen.course.dessert": { en: "Desserts", id: "Penutup" },
  "pos.floor.merge.title": { en: "Merge this tab", id: "Gabungkan meja ini" },
  "pos.floor.merge.target": { en: "Merge into…", id: "Gabungkan ke…" },
  "pos.floor.merge.button": { en: "Merge tabs", id: "Gabungkan" },
  "pos.floor.merge.hint": { en: "All lines move to the other tab and this tab closes as merged.", id: "Semua item pindah ke meja tujuan dan meja ini ditutup sebagai gabungan." },





  "pos.ticket.backToFloor": { en: "← Back to Floor", id: "← Kembali ke Meja" },
  "pos.ticket.cancelTab": { en: "Cancel tab", id: "Batalkan tab" },
  "pos.ticket.sendToKitchen": { en: "Send to kitchen", id: "Kirim ke dapur" },
  "pos.ticket.splitSelected": { en: "Split selected to new bill", id: "Pisahkan ke bon baru" },
  "pos.ticket.moveTo": { en: "Move to…", id: "Pindah ke…" },
  "pos.ticket.move": { en: "Move", id: "Pindah" },
  "pos.ticket.removeLine": { en: "Remove item", id: "Hapus item" },
  "pos.ticket.markServed": { en: "Mark served", id: "Tandai tersaji" },

  "pos.kitchen.openLink": { en: "Kitchen Display →", id: "Tampilan Dapur →" },
  "pos.kitchen.title": { en: "Kitchen Display", id: "Tampilan Dapur" },
  "pos.kitchen.backToPos": { en: "← Back to POS", id: "← Kembali ke Kasir" },
  "pos.kitchen.empty": { en: "No tickets in the kitchen right now.", id: "Belum ada pesanan di dapur." },
  "pos.kitchen.status.New": { en: "New", id: "Baru" },
  "pos.kitchen.status.Sent": { en: "Sent", id: "Terkirim" },
  "pos.kitchen.status.Preparing": { en: "Preparing", id: "Diproses" },
  "pos.kitchen.status.Ready": { en: "Ready", id: "Siap" },
  "pos.kitchen.status.Served": { en: "Served", id: "Tersaji" },
  "pos.kitchen.advanceTo.Preparing": { en: "Start preparing", id: "Mulai proses" },
  "pos.kitchen.advanceTo.Ready": { en: "Mark ready", id: "Tandai siap" },

  "pos.kiosk.subtitle": { en: "Tap an item to add it to your order.", id: "Ketuk menu untuk menambahkannya ke pesanan Anda." },
  "pos.kiosk.ppnNote": { en: "11% PPN (VAT) will be added at checkout.", id: "PPN 11% akan ditambahkan saat checkout." },
  "pos.kiosk.submit": { en: "Send order to kitchen", id: "Kirim pesanan ke dapur" },
  "pos.kiosk.thanks": { en: "Thank you!", id: "Terima kasih!" },
  "pos.kiosk.orderNumber": { en: "Your order number:", id: "Nomor pesanan Anda:" },
  "pos.kiosk.payAtTill": { en: "Please take a seat, a staff member will collect payment shortly.", id: "Silakan duduk, staf kami akan menagih pembayaran sebentar lagi." },
  "pos.kiosk.newOrder": { en: "Start a new order", id: "Mulai pesanan baru" },

  // ---------- Journal entry form/table (Phase 23 "deep" Accounting example) ----------
  "je.newEntry": { en: "New journal entry", id: "Jurnal baru" },
  "je.date": { en: "Date", id: "Tanggal" },
  "je.memo": { en: "Memo / description", id: "Memo / keterangan" },
  "je.memoPlaceholder": { en: "e.g. October office rent", id: "cth. Sewa kantor Oktober" },
  "je.account": { en: "Account", id: "Akun" },
  "je.chooseAccount": { en: "Choose account…", id: "Pilih akun…" },
  "je.drCr": { en: "Dr / Cr", id: "Debit / Kredit" },
  "je.debit": { en: "Debit", id: "Debit" },
  "je.credit": { en: "Credit", id: "Kredit" },
  "je.amount": { en: "Amount", id: "Jumlah" },
  "je.lineMemo": { en: "Memo (optional)", id: "Memo (opsional)" },
  "je.lineMemoPlaceholder": { en: "Optional", id: "Opsional" },
  "je.removeLine": { en: "Remove line", id: "Hapus baris" },
  "je.addLine": { en: "+ Add line", id: "+ Tambah baris" },
  "je.debits": { en: "Debits", id: "Debit" },
  "je.credits": { en: "Credits", id: "Kredit" },
  "je.balanced": { en: "Balanced ✓", id: "Seimbang ✓" },
  "je.notBalanced": { en: "Not balanced yet", id: "Belum seimbang" },
  "je.postEntry": { en: "Post entry", id: "Posting jurnal" },

  "je.table.date": { en: "Date", id: "Tanggal" },
  "je.table.memo": { en: "Memo", id: "Memo" },
  "je.table.reference": { en: "Reference", id: "Referensi" },
  "je.table.status": { en: "Status", id: "Status" },
  "je.table.amount": { en: "Amount", id: "Jumlah" },
  "je.table.actions": { en: "Actions", id: "Aksi" },
  "je.table.empty": { en: "No journal entries posted yet.", id: "Belum ada jurnal yang diposting." },
  "je.table.void": { en: "Void", id: "Batalkan" },
  "je.table.voiding": { en: "Voiding…", id: "Membatalkan…" },
  "je.status.Posted": { en: "Posted", id: "Diposting" },
  "je.status.Voided": { en: "Voided", id: "Dibatalkan" },
  "je.viewLines": { en: "View lines", id: "Lihat baris" },
  "je.hideLines": { en: "Hide lines", id: "Sembunyikan baris" },
  "je.emptyList": { en: "No journal entries yet — post the first one above.", id: "Belum ada jurnal — posting yang pertama di atas." },
  "je.source.manual": { en: "Manual", id: "Manual" },
  "je.source.quickSpend": { en: "Quick spend", id: "Pengeluaran cepat" },
  "je.source.reversal": { en: "Reversal", id: "Jurnal balik" },

  // ---------- Topbar breadcrumb section labels ----------
  "topbar.section.companyWide": { en: "Comprehensive Roll-up", id: "Roll-up Komprehensif" },
  "topbar.section.projectNew": { en: "New Project", id: "Proyek Baru" },
  "topbar.section.projectWorkspace": { en: "Project Workspace", id: "Ruang Kerja Proyek" },
  "topbar.section.projects": { en: "Per-Project Budgeting", id: "Anggaran per Proyek" },

  // ---------- POS signup (apps/pos) — Phase 24/25 ----------
  "posSignup.title": { en: "Set up your till", id: "Siapkan kasir Anda" },
  "posSignup.subtitle": { en: "Two minutes to your first sale.", id: "Dua menit menuju penjualan pertama." },
  "posSignup.storeName": { en: "Store name", id: "Nama toko" },
  "posSignup.storeNamePlaceholder": { en: "e.g. Kedai Kopi Senja", id: "misalnya Kedai Kopi Senja" },
  "posSignup.yourName": { en: "Your name", id: "Nama Anda" },
  "posSignup.email": { en: "Email", id: "Email" },
  "posSignup.password": { en: "Password", id: "Kata sandi" },
  "posSignup.submitting": { en: "Setting up…", id: "Menyiapkan…" },
  "posSignup.submit": { en: "Create my till", id: "Buat kasir saya" },
  "posSignup.alreadyHaveAccount": { en: "Already have an account?", id: "Sudah punya akun?" },
  "posSignup.signIn": { en: "Sign in", id: "Masuk" },
  "posSignup.needFullAccounting": { en: "Need full accounting too?", id: "Butuh akuntansi lengkap juga?" },
  "posSignup.useStandardSetup": { en: "Use the standard setup", id: "Gunakan pengaturan standar" },

  // ---------- POS login (apps/pos) ----------
  "erpLogin.eyebrow": { en: "Nalara ERP", id: "Nalara ERP" },
  "erpLogin.headline": { en: "Welcome back.", id: "Selamat datang kembali." },
  "erpLogin.subtitle": { en: "Sign in to see where your business actually stands.", id: "Masuk untuk melihat posisi bisnis Anda yang sebenarnya." },
  "erpLogin.email": { en: "Email", id: "Email" },
  "erpLogin.password": { en: "Password", id: "Kata sandi" },
  "erpLogin.forgotPassword": { en: "Forgot password?", id: "Lupa kata sandi?" },
  "erpLogin.submit": { en: "Sign in", id: "Masuk" },
  "erpLogin.submitting": { en: "Signing in…", id: "Sedang masuk…" },
  "erpLogin.newHere": { en: "New company?", id: "Perusahaan baru?" },
  "erpLogin.createAccount": { en: "Create an account", id: "Buat akun" },

  "posLogin.eyebrow": { en: "The hospitality operating system", id: "Sistem operasi hospitality" },
  "posLogin.tagline": {
    en: "Your house, in rhythm.",
    id: "Rumah Anda, dalam irama.",
  },
  "posLogin.feature.floor": { en: "Floor and tables, ready before the door opens.", id: "Lantai dan meja, siap sebelum pintu dibuka." },
  "posLogin.feature.kitchen": { en: "The same ticket on the floor and at the pass.", id: "Tiket yang sama di lantai dan di dapur." },
  "posLogin.feature.loyalty": { en: "Loyalty that remembers the regular.", id: "Loyalitas yang mengingat tamu langganan." },
  "posLogin.title": { en: "Welcome home.", id: "Selamat datang di rumah." },
  "posLogin.subtitle": { en: "Your house is ready. Sign in.", id: "Rumah Anda sudah siap. Silakan masuk." },
  "posLogin.summary": { en: "One system for the floor, the kitchen, the stock, and the numbers.", id: "Satu sistem untuk lantai, dapur, stok, dan angka." },
  "posLogin.email": { en: "Email", id: "Email" },
  "posLogin.password": { en: "Password", id: "Kata sandi" },
  "posLogin.submit": { en: "Sign in", id: "Masuk" },
  "posLogin.submitting": { en: "Signing in…", id: "Sedang masuk…" },
  "posLogin.newHere": { en: "New to Nalara POS?", id: "Baru di Nalara POS?" },
  "posLogin.createAccount": { en: "Create your business account", id: "Buat akun bisnis Anda" },
};

type LanguageContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  /** Picks the `${key}.one` / `${key}.other` variant by count, then interpolates {count} plus any extra params. */
  tCount: (key: string, count: number, params?: Record<string, string | number>) => string;
  /** Translates a stored role string (e.g. "Client Admin") via the role.* dictionary keys, falling back to the raw value. */
  roleLabel: (role: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = "nalara-lang";

// Brand Book Vol. 02, "The Ledger Edition," Governance Sec. 06: "Bahasa
// Indonesia first. English is always one click away." Indonesian is
// the app-wide default; a visitor's own saved choice (via the EN/ID
// toggle) always wins once read from localStorage below.
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("id");

  // Read the saved preference after mount only, so the server-rendered
  // markup (always Indonesian, the default above) matches the client's
  // first render and React doesn't hydration-mismatch.
  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "id") setLangState(stored);
  }, []);

  function setLang(next: Lang) {
    setLangState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
  }

  function interpolate(template: string, params?: Record<string, string | number>): string {
    if (!params) return template;
    let out = template;
    for (const [k, v] of Object.entries(params)) {
      out = out.split(`{${k}}`).join(String(v));
    }
    return out;
  }

  function t(key: string, params?: Record<string, string | number>): string {
    const template = DICT[key]?.[lang] ?? key;
    return interpolate(template, params);
  }

  function tCount(key: string, count: number, params?: Record<string, string | number>): string {
    const variant = count === 1 ? `${key}.one` : `${key}.other`;
    const template = DICT[variant]?.[lang] ?? DICT[key]?.[lang] ?? variant;
    return interpolate(template, { count, ...params });
  }

  function roleLabel(role: string): string {
    return DICT[`role.${role}`]?.[lang] ?? role;
  }

  return <LanguageContext.Provider value={{ lang, setLang, t, tCount, roleLabel }}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within a LanguageProvider");
  return ctx;
}

/** Picks the display name for a bilingual Chart of Accounts row by the current language. */
export function accountDisplayName(account: { nameEn: string; nameId: string }, lang: Lang): string {
  return lang === "id" ? account.nameId : account.nameEn;
}
