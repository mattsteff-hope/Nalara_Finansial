import type { Dict } from "../types";

/** New ERP localization keys in this namespace (see LOCALIZATION.md). */
export const acctOps: Dict = {
  // ---------- Shared errors ----------
  "acctOps.error.notAuthorized": {
    en: "You don't have permission to do that.",
    id: "Anda tidak memiliki izin untuk melakukan tindakan ini.",
  },
  "acctOps.error.readOnly": {
    en: "Your role is read-only in Accounting — ask a Client Admin, Accountant, or Bookkeeper to make this change.",
    id: "Peran Anda hanya dapat membaca di Akuntansi — minta Admin Klien, Akuntan, atau Juru Buku untuk melakukan perubahan ini.",
  },
  "acctOps.error.accountNotFound": { en: "Account not found.", id: "Akun tidak ditemukan." },
  "acctOps.error.customerNotFound": { en: "Customer not found.", id: "Pelanggan tidak ditemukan." },
  "acctOps.error.vendorNotFound": { en: "Vendor not found.", id: "Pemasok tidak ditemukan." },
  "acctOps.error.itemNotFound": { en: "Item not found.", id: "Barang tidak ditemukan." },
  "acctOps.error.warehouseNotFound": { en: "Warehouse not found.", id: "Gudang tidak ditemukan." },
  "acctOps.error.templateNotFound": { en: "Template not found.", id: "Templat tidak ditemukan." },
  "acctOps.error.offsetAccountNotFound": { en: "Offset account not found.", id: "Akun lawan tidak ditemukan." },
  "acctOps.error.paidFromAccountNotFound": {
    en: "Paid-from account not found.",
    id: "Akun asal pembayaran tidak ditemukan.",
  },
  "acctOps.error.chooseAccount": { en: "Choose an account.", id: "Pilih akun." },
  "acctOps.error.chooseCustomer": { en: "Choose a customer.", id: "Pilih pelanggan." },
  "acctOps.error.chooseVendor": { en: "Choose a vendor.", id: "Pilih pemasok." },
  "acctOps.error.chooseItem": { en: "Choose an item.", id: "Pilih barang." },
  "acctOps.error.chooseWarehouse": { en: "Choose a warehouse.", id: "Pilih gudang." },
  "acctOps.error.chooseOffsetAccount": { en: "Choose an offset account.", id: "Pilih akun lawan." },
  "acctOps.error.choosePaidFrom": {
    en: "Choose which account this was paid from.",
    id: "Pilih akun asal pembayaran.",
  },
  "acctOps.error.chooseRevenueAccount": { en: "Choose a revenue account.", id: "Pilih akun pendapatan." },
  "acctOps.error.chooseFeeExpenseAccount": {
    en: "Choose a platform-fee expense account.",
    id: "Pilih akun beban biaya platform.",
  },
  "acctOps.error.chooseDepositAccount": { en: "Choose a deposit account.", id: "Pilih akun penampungan." },
  "acctOps.error.chooseFrequency": { en: "Choose a frequency.", id: "Pilih frekuensi." },
  "acctOps.error.dateRequired": { en: "Date is required.", id: "Tanggal wajib diisi." },
  "acctOps.error.paymentDateRequired": {
    en: "Payment date is required.",
    id: "Tanggal pembayaran wajib diisi.",
  },
  "acctOps.error.validPositiveAmount": {
    en: "Enter a valid, positive amount.",
    id: "Masukkan jumlah positif yang valid.",
  },
  "acctOps.error.exceedsRemaining": {
    en: "That's more than the remaining balance of {amount}.",
    id: "Jumlah tersebut melebihi sisa saldo {amount}.",
  },
  "acctOps.error.accountsNotFound": {
    en: "One or more accounts weren't found.",
    id: "Satu atau lebih akun tidak ditemukan.",
  },

  // ---------- Shared labels ----------
  "acctOps.common.choose": { en: "Choose…", id: "Pilih…" },
  "acctOps.common.name": { en: "Name", id: "Nama" },
  "acctOps.common.unit": { en: "Unit", id: "Satuan" },
  "acctOps.common.item": { en: "Item", id: "Barang" },
  "acctOps.common.warehouse": { en: "Warehouse", id: "Gudang" },
  "acctOps.common.customer": { en: "Customer", id: "Pelanggan" },
  "acctOps.common.vendor": { en: "Vendor", id: "Pemasok" },
  "acctOps.common.chooseCustomer": { en: "Choose customer…", id: "Pilih pelanggan…" },
  "acctOps.common.chooseVendor": { en: "Choose vendor…", id: "Pilih pemasok…" },
  "acctOps.common.add": { en: "Add", id: "Tambah" },
  "acctOps.common.quantity": { en: "Quantity", id: "Jumlah" },
  "acctOps.common.unitPrice": { en: "Unit price", id: "Harga satuan" },
  "acctOps.common.description": { en: "Description", id: "Keterangan" },
  "acctOps.common.qty": { en: "Qty", id: "Jumlah" },
  "acctOps.common.optional": { en: "optional", id: "opsional" },
  "acctOps.common.currency": { en: "Currency", id: "Mata uang" },
  "acctOps.common.source": { en: "Source", id: "Sumber" },
  "acctOps.common.provider": { en: "Provider", id: "Penyedia" },
  "acctOps.common.revenueAccount": { en: "Revenue account", id: "Akun pendapatan" },
  "acctOps.common.expenseAccount": { en: "Expense account", id: "Akun beban" },
  "acctOps.common.feeExpenseAccount": {
    en: "Platform-fee expense account",
    id: "Akun beban biaya platform",
  },
  "acctOps.common.depositAccount": { en: "Deposit account", id: "Akun penampungan" },
  "acctOps.common.paidFrom": { en: "Paid from", id: "Dibayar dari" },
  "acctOps.common.recordPayment": { en: "Record payment", id: "Catat pembayaran" },
  "acctOps.common.paymentsMade": { en: "Payments made", id: "Pembayaran dilakukan" },
  "acctOps.common.paymentRecorded": { en: "Payment recorded.", id: "Pembayaran dicatat." },
  "acctOps.common.remainingAmount": { en: "{amount} remaining", id: "sisa {amount}" },
  "acctOps.common.lastSynced": { en: "Last synced {date}", id: "Terakhir disinkronkan {date}" },
  "acctOps.common.neverSynced": { en: "Never synced yet.", id: "Belum pernah disinkronkan." },
  "acctOps.common.amountUpTo": { en: "Amount (up to {amount})", id: "Jumlah (maks. {amount})" },
  "acctOps.common.chooseTransaction": { en: "Choose transaction…", id: "Pilih transaksi…" },
  "acctOps.common.offsetAccount": { en: "Offset account…", id: "Akun lawan…" },
  "acctOps.common.actionSkip": { en: "Skip", id: "Lewati" },
  "acctOps.common.actionSkipForNow": { en: "Skip for now", id: "Lewati dulu" },
  "acctOps.common.actionMatchExisting": {
    en: "Match existing entry",
    id: "Cocokkan dengan entri yang ada",
  },
  "acctOps.common.actionCreateNew": { en: "Create new entry", id: "Buat entri baru" },
  "acctOps.common.actionIgnore": {
    en: "Ignore (not a real transaction)",
    id: "Abaikan (bukan transaksi sebenarnya)",
  },
  "acctOps.common.gross": { en: "Gross", id: "Bruto" },
  "acctOps.common.fees": { en: "Fees", id: "Biaya" },
  "acctOps.common.net": { en: "Net", id: "Neto" },
  "acctOps.common.from": { en: "from", id: "dari" },
  "acctOps.common.connectorSettings": { en: "Connector settings", id: "Pengaturan konektor" },
  "acctOps.common.connectorNote": {
    en: 'Provider-agnostic by design — only the sandbox "Mock" connector is wired up today, generating realistic simulated settlements so the pull → review → post flow works end-to-end without live {platform} API credentials.',
    id: 'Dirancang tidak bergantung pada penyedia — saat ini hanya konektor sandbox "Mock" yang terhubung, yang menghasilkan pencairan simulasi yang realistis sehingga alur tarik → tinjau → posting berjalan ujung ke ujung tanpa kredensial API {platform} yang aktif.',
  },
  "acctOps.common.storeName": { en: "Store name (optional)", id: "Nama toko (opsional)" },
  "acctOps.common.storeNamePlaceholder": { en: "e.g. Toko Hopemity", id: "mis. Toko Harapan" },
  "acctOps.common.connectorActive": { en: "Connector active", id: "Konektor aktif" },
  "acctOps.common.saveConnectorSettings": {
    en: "Save connector settings",
    id: "Simpan pengaturan konektor",
  },
  "acctOps.common.pullSettlements": { en: "Pull settlements", id: "Tarik pencairan" },
  "acctOps.common.post": { en: "Post", id: "Posting" },
  "acctOps.common.ignore": { en: "Ignore", id: "Abaikan" },
  "acctOps.common.noSettlements": { en: "No settlements yet.", id: "Belum ada pencairan." },
  "acctOps.common.alreadyStatus": { en: "Already {status}.", id: "Sudah {status}." },

  // ---------- Stored status display labels ----------
  "acctOps.status.Active": { en: "Active", id: "Aktif" },
  "acctOps.status.Paused": { en: "Paused", id: "Dijeda" },
  "acctOps.status.Ended": { en: "Ended", id: "Berakhir" },
  "acctOps.status.Unpaid": { en: "Unpaid", id: "Belum dibayar" },
  "acctOps.status.PartiallyPaid": { en: "Partially paid", id: "Dibayar sebagian" },
  "acctOps.status.Paid": { en: "Paid", id: "Lunas" },
  "acctOps.status.Voided": { en: "Voided", id: "Dibatalkan" },
  "acctOps.status.FullyDepreciated": { en: "Fully depreciated", id: "Disusutkan penuh" },
  "acctOps.status.Disposed": { en: "Disposed", id: "Dilepas" },
  "acctOps.status.Pending": { en: "Pending", id: "Menunggu" },
  "acctOps.status.Posted": { en: "Posted", id: "Diposting" },
  "acctOps.status.Ignored": { en: "Ignored", id: "Diabaikan" },

  // ---------- Bank reconciliation ----------
  "acctOps.recon.heading": {
    en: "Reconcile a bank/cash account (paste a statement CSV)",
    id: "Rekonsiliasi akun bank/kas (tempel CSV rekening koran)",
  },
  "acctOps.recon.noBankAccounts": {
    en: "No Asset (bank/cash) account found on your Chart of Accounts — add one before reconciling.",
    id: "Tidak ada akun Aset (bank/kas) di Bagan Akun Anda — tambahkan satu sebelum merekonsiliasi.",
  },
  "acctOps.recon.statementDate": { en: "Statement date", id: "Tanggal rekening koran" },
  "acctOps.recon.statementEndingBalance": {
    en: "Statement ending balance",
    id: "Saldo akhir rekening koran",
  },
  "acctOps.recon.uncleared.one": {
    en: "1 uncleared transaction on this account so far.",
    id: "1 transaksi belum kliring di akun ini.",
  },
  "acctOps.recon.uncleared.other": {
    en: "{count} uncleared transactions on this account so far.",
    id: "{count} transaksi belum kliring di akun ini.",
  },
  "acctOps.recon.csvLabel": {
    en: "Bank statement CSV — one line per transaction: date,description,amount",
    id: "CSV rekening koran — satu baris per transaksi: tanggal,keterangan,jumlah",
  },
  "acctOps.recon.csvPlaceholder": {
    en: "2026-08-01,Office rent,-4500000\n2026-08-03,Client payment,12000000",
    id: "2026-08-01,Sewa kantor,-4500000\n2026-08-03,Pembayaran klien,12000000",
  },
  "acctOps.recon.csvHint": {
    en: "Positive amounts are money in (debit to this account); negative amounts are money out (credit).",
    id: "Jumlah positif adalah uang masuk (debit ke akun ini); jumlah negatif adalah uang keluar (kredit).",
  },
  "acctOps.recon.propose": { en: "Propose matches", id: "Usulkan kecocokan" },
  "acctOps.recon.defaultDescription": { en: "Bank statement transaction", id: "Transaksi rekening koran" },
  "acctOps.recon.reviewHeading": { en: "Review statement rows", id: "Tinjau baris rekening koran" },
  "acctOps.recon.clearedSession": { en: "Cleared this session", id: "Sudah kliring sesi ini" },
  "acctOps.recon.confirm": { en: "Confirm reconciliation", id: "Konfirmasi rekonsiliasi" },
  "acctOps.recon.confirmRequires": {
    en: "Confirming a reconciliation requires Accountant or Client Admin access.",
    id: "Mengonfirmasi rekonsiliasi memerlukan akses Akuntan atau Admin Klien.",
  },
  "acctOps.recon.history": { en: "Reconciliation history", id: "Riwayat rekonsiliasi" },
  "acctOps.recon.historyLine": {
    en: "{date} · {code} {name} · ending balance {amount} · {cleared} cleared",
    id: "{date} · {code} {name} · saldo akhir {amount} · {cleared} sudah kliring",
  },
  "acctOps.recon.error.statementDateRequired": {
    en: "Statement date is required.",
    id: "Tanggal rekening koran wajib diisi.",
  },
  "acctOps.recon.error.invalidEndingBalance": {
    en: "Enter a valid statement ending balance.",
    id: "Masukkan saldo akhir rekening koran yang valid.",
  },
  "acctOps.recon.error.malformed": {
    en: "Malformed reconciliation payload.",
    id: "Data rekonsiliasi tidak valid.",
  },
  "acctOps.recon.error.nothing": {
    en: "Nothing to reconcile — match at least one transaction or add one new entry.",
    id: "Tidak ada yang direkonsiliasi — cocokkan setidaknya satu transaksi atau tambahkan satu entri baru.",
  },
  "acctOps.recon.error.forbidden": {
    en: "Forbidden: confirming a bank reconciliation requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: mengonfirmasi rekonsiliasi bank memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.recon.error.failed": {
    en: "Could not complete this reconciliation.",
    id: "Rekonsiliasi ini tidak dapat diselesaikan.",
  },
  "acctOps.recon.success": { en: "Reconciliation saved.", id: "Rekonsiliasi disimpan." },

  // ---------- Live bank feed ----------
  "acctOps.bankFeed.title": { en: "Live Bank Feed", id: "Feed Bank Langsung" },
  "acctOps.bankFeed.settingsHeading": {
    en: "Feed settings for this account",
    id: "Pengaturan feed untuk akun ini",
  },
  "acctOps.bankFeed.providerNote": {
    en: 'Provider-agnostic by design — only the sandbox "Mock" feed is wired up today. Choosing Brick or Moota here doesn\'t connect anything yet; it\'s a placeholder for when a live aggregator is added.',
    id: 'Dirancang tidak bergantung pada penyedia — saat ini hanya feed sandbox "Mock" yang terhubung. Memilih Brick atau Moota di sini belum menghubungkan apa pun; ini penanda tempat sementara untuk saat agregator langsung ditambahkan.',
  },
  "acctOps.bankFeed.provider.mock": { en: "Mock (sandbox — works now)", id: "Mock (sandbox — berfungsi sekarang)" },
  "acctOps.bankFeed.provider.brick": { en: "Brick (not yet connected)", id: "Brick (belum terhubung)" },
  "acctOps.bankFeed.provider.moota": { en: "Moota (not yet connected)", id: "Moota (belum terhubung)" },
  "acctOps.bankFeed.bankName": { en: "Bank name", id: "Nama bank" },
  "acctOps.bankFeed.bankNamePlaceholder": { en: "e.g. BCA", id: "mis. BCA" },
  "acctOps.bankFeed.accountNumber": { en: "Account number (masked)", id: "Nomor rekening (disamarkan)" },
  "acctOps.bankFeed.active": { en: "Feed active for this account", id: "Feed aktif untuk akun ini" },
  "acctOps.bankFeed.save": { en: "Save feed settings", id: "Simpan pengaturan feed" },
  "acctOps.bankFeed.pull": { en: "Pull feed", id: "Tarik feed" },
  "acctOps.bankFeed.empty": {
    en: "No unmatched feed transactions on this account.",
    id: "Tidak ada transaksi feed yang belum cocok di akun ini.",
  },
  "acctOps.bankFeed.unmatched.one": {
    en: "1 unmatched transaction on the feed.",
    id: "1 transaksi belum cocok di feed.",
  },
  "acctOps.bankFeed.unmatched.other": {
    en: "{count} unmatched transactions on the feed.",
    id: "{count} transaksi belum cocok di feed.",
  },
  "acctOps.bankFeed.confirm": { en: "Confirm feed matches", id: "Konfirmasi kecocokan feed" },
  "acctOps.bankFeed.confirmRequires": {
    en: "Confirming bank feed matches requires Accountant or Client Admin access.",
    id: "Mengonfirmasi kecocokan feed bank memerlukan akses Akuntan atau Admin Klien.",
  },
  "acctOps.bankFeed.defaultDescription": { en: "Bank feed transaction", id: "Transaksi feed bank" },
  "acctOps.bankFeed.error.forbiddenSettings": {
    en: "Forbidden: changing bank feed settings requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: mengubah pengaturan feed bank memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.bankFeed.error.forbiddenConfirm": {
    en: "Forbidden: confirming bank feed matches requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: mengonfirmasi kecocokan feed bank memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.bankFeed.error.invalidProvider": { en: "Choose a valid provider.", id: "Pilih penyedia yang valid." },
  "acctOps.bankFeed.error.notConfigured": {
    en: "No bank feed configured for this account yet — set one up above.",
    id: "Belum ada feed bank yang dikonfigurasi untuk akun ini — atur di atas.",
  },
  "acctOps.bankFeed.error.inactive": {
    en: "This account's bank feed is turned off in Settings.",
    id: "Feed bank akun ini dimatikan di Pengaturan.",
  },
  "acctOps.bankFeed.error.provider": {
    en: "Bank feed provider not available.",
    id: "Penyedia feed bank tidak tersedia.",
  },
  "acctOps.bankFeed.error.malformed": {
    en: "Malformed bank feed payload.",
    id: "Data feed bank tidak valid.",
  },
  "acctOps.bankFeed.error.nothingToConfirm": {
    en: "Nothing to confirm — resolve at least one transaction.",
    id: "Tidak ada yang dikonfirmasi — selesaikan setidaknya satu transaksi.",
  },
  "acctOps.bankFeed.error.save": {
    en: "Could not save bank feed settings.",
    id: "Pengaturan feed bank tidak dapat disimpan.",
  },
  "acctOps.bankFeed.error.pull": {
    en: "Could not pull the bank feed.",
    id: "Feed bank tidak dapat ditarik.",
  },
  "acctOps.bankFeed.error.confirm": {
    en: "Could not confirm bank feed matches.",
    id: "Kecocokan feed bank tidak dapat dikonfirmasi.",
  },
  "acctOps.bankFeed.success.saved": { en: "Bank feed settings saved.", id: "Pengaturan feed bank disimpan." },
  "acctOps.bankFeed.success.noNew": {
    en: "No new transactions on the feed right now.",
    id: "Tidak ada transaksi baru di feed saat ini.",
  },
  "acctOps.bankFeed.success.pulled": { en: "Feed pulled.", id: "Feed ditarik." },
  "acctOps.bankFeed.success.confirmed": { en: "Bank feed reviewed.", id: "Feed bank ditinjau." },

  // ---------- Recurring invoices & bills ----------
  "acctOps.recurring.invoicesTitle": { en: "Recurring invoices", id: "Faktur berulang" },
  "acctOps.recurring.billsTitle": { en: "Recurring bills", id: "Tagihan berulang" },
  "acctOps.recurring.generateInvoices": {
    en: "Generate due invoices now",
    id: "Buat faktur jatuh tempo sekarang",
  },
  "acctOps.recurring.generateBills": {
    en: "Generate due bills now",
    id: "Buat tagihan jatuh tempo sekarang",
  },
  "acctOps.recurring.asOfDate": { en: "As of date", id: "Per tanggal" },
  "acctOps.recurring.addCustomerFirst": {
    en: "Add a customer on the Invoices tab first.",
    id: "Tambahkan pelanggan di tab Faktur terlebih dahulu.",
  },
  "acctOps.recurring.noRevenueAccount": {
    en: "No Revenue account found on your Chart of Accounts.",
    id: "Tidak ada akun Pendapatan di Bagan Akun Anda.",
  },
  "acctOps.recurring.newInvoiceTemplate": {
    en: "New recurring invoice template",
    id: "Templat faktur berulang baru",
  },
  "acctOps.recurring.newBillTemplate": {
    en: "New recurring bill template",
    id: "Templat tagihan berulang baru",
  },
  "acctOps.recurring.templateName": { en: "Template name", id: "Nama templat" },
  "acctOps.recurring.templateNamePlaceholderInvoice": {
    en: "e.g. Monthly retainer",
    id: "mis. Retainer bulanan",
  },
  "acctOps.recurring.templateNamePlaceholderBill": { en: "e.g. Office rent", id: "mis. Sewa kantor" },
  "acctOps.recurring.frequency": { en: "Frequency", id: "Frekuensi" },
  "acctOps.recurring.frequency.Weekly": { en: "Weekly", id: "Mingguan" },
  "acctOps.recurring.frequency.Monthly": { en: "Monthly", id: "Bulanan" },
  "acctOps.recurring.frequency.Quarterly": { en: "Quarterly", id: "Triwulanan" },
  "acctOps.recurring.frequency.Yearly": { en: "Yearly", id: "Tahunan" },
  "acctOps.recurring.startDate": { en: "Start date", id: "Tanggal mulai" },
  "acctOps.recurring.endDate": { en: "End date (optional)", id: "Tanggal berakhir (opsional)" },
  "acctOps.recurring.includePpnOutput": { en: "Include PPN (VAT Output)", id: "Sertakan PPN (PPN Keluaran)" },
  "acctOps.recurring.includePpnInput": { en: "Include PPN (VAT Input)", id: "Sertakan PPN (PPN Masukan)" },
  "acctOps.recurring.ppnRate": { en: "PPN rate (%)", id: "Tarif PPN (%)" },
  "acctOps.recurring.saveTemplate": { en: "Save template", id: "Simpan templat" },
  "acctOps.recurring.emptyInvoices": {
    en: "No recurring invoice templates yet.",
    id: "Belum ada templat faktur berulang.",
  },
  "acctOps.recurring.emptyBills": {
    en: "No recurring bill templates yet.",
    id: "Belum ada templat tagihan berulang.",
  },
  "acctOps.recurring.nextRun": { en: "Next {date}", id: "Berikutnya {date}" },
  "acctOps.recurring.endsOn": { en: "Ends {date}", id: "Berakhir {date}" },
  "acctOps.recurring.lineCount.one": { en: "1 line", id: "1 baris" },
  "acctOps.recurring.lineCount.other": { en: "{count} lines", id: "{count} baris" },
  "acctOps.recurring.generatedCount.one": { en: "1 generated so far", id: "1 dibuat sejauh ini" },
  "acctOps.recurring.generatedCount.other": { en: "{count} generated so far", id: "{count} dibuat sejauh ini" },
  "acctOps.recurring.pause": { en: "Pause", id: "Jeda" },
  "acctOps.recurring.resume": { en: "Resume", id: "Lanjutkan" },
  "acctOps.recurring.end": { en: "End", id: "Akhiri" },
  "acctOps.recurring.addVendorFirst": {
    en: "Add a vendor on the Bills tab first.",
    id: "Tambahkan pemasok di tab Tagihan terlebih dahulu.",
  },
  "acctOps.recurring.noExpenseAccount": {
    en: "No Expense account found on your Chart of Accounts.",
    id: "Tidak ada akun Beban di Bagan Akun Anda.",
  },
  "acctOps.recurring.error.templateName": {
    en: "Give this template a name.",
    id: "Beri nama templat ini.",
  },
  "acctOps.recurring.error.startDate": { en: "Start date is required.", id: "Tanggal mulai wajib diisi." },
  "acctOps.recurring.error.lineDescription": {
    en: "Line {line}: enter a description.",
    id: "Baris {line}: masukkan keterangan.",
  },
  "acctOps.recurring.error.lineQuantity": {
    en: "Line {line}: enter a valid quantity.",
    id: "Baris {line}: masukkan jumlah yang valid.",
  },
  "acctOps.recurring.error.lineUnitPrice": {
    en: "Line {line}: enter a valid unit price.",
    id: "Baris {line}: masukkan harga satuan yang valid.",
  },
  "acctOps.recurring.error.lineExpenseAccount": {
    en: "Line {line}: choose an expense account.",
    id: "Baris {line}: pilih akun beban.",
  },
  "acctOps.recurring.error.lineRevenueAccount": {
    en: "Line {line}: choose a revenue account.",
    id: "Baris {line}: pilih akun pendapatan.",
  },
  "acctOps.recurring.error.noLines": {
    en: "Add at least one line item.",
    id: "Tambahkan setidaknya satu barang baris.",
  },
  "acctOps.recurring.error.createTemplate": {
    en: "Could not create this template.",
    id: "Templat ini tidak dapat dibuat.",
  },
  "acctOps.recurring.success.billSaved": {
    en: "Recurring bill template saved.",
    id: "Templat tagihan berulang disimpan.",
  },
  "acctOps.recurring.success.invoiceSaved": {
    en: "Recurring invoice template saved.",
    id: "Templat faktur berulang disimpan.",
  },
  "acctOps.recurring.error.alreadyStatus": {
    en: "This template is already {status}.",
    id: "Templat ini sudah {status}.",
  },
  "acctOps.recurring.success.status": { en: "Template {status}.", id: "Templat {status}." },
  "acctOps.recurring.error.forbiddenGenerateBills": {
    en: "Forbidden: generating recurring bills requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: membuat tagihan berulang memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.recurring.error.forbiddenGenerateInvoices": {
    en: "Forbidden: generating recurring invoices requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: membuat faktur berulang memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.recurring.error.nothingDue": {
    en: "Nothing is due as of that date.",
    id: "Tidak ada yang jatuh tempo per tanggal tersebut.",
  },
  "acctOps.recurring.error.noApAccount": {
    en: 'No "Accounts Payable" account found on your Chart of Accounts (code 2101).',
    id: 'Akun "Utang Usaha" tidak ditemukan di Bagan Akun Anda (kode 2101).',
  },
  "acctOps.recurring.error.noVatInAccount": {
    en: 'No "VAT Input (PPN Masukan)" account found on your Chart of Accounts (code 1107).',
    id: 'Akun "PPN Masukan" tidak ditemukan di Bagan Akun Anda (kode 1107).',
  },
  "acctOps.recurring.error.noArAccount": {
    en: 'No "Accounts Receivable" account found on your Chart of Accounts (code 1103).',
    id: 'Akun "Piutang Usaha" tidak ditemukan di Bagan Akun Anda (kode 1103).',
  },
  "acctOps.recurring.error.noVatOutAccount": {
    en: 'No "VAT Output (PPN Keluaran)" account found on your Chart of Accounts (code 2103).',
    id: 'Akun "PPN Keluaran" tidak ditemukan di Bagan Akun Anda (kode 2103).',
  },
  "acctOps.recurring.error.generateBills": {
    en: "Could not generate due bills.",
    id: "Tagihan jatuh tempo tidak dapat dibuat.",
  },
  "acctOps.recurring.error.generateInvoices": {
    en: "Could not generate due invoices.",
    id: "Faktur jatuh tempo tidak dapat dibuat.",
  },
  "acctOps.recurring.error.nothingGeneratedBills": {
    en: "Nothing to generate — every due template had no lines or an inactive vendor.",
    id: "Tidak ada yang dibuat — semua templat jatuh tempo tidak memiliki baris atau pemasoknya nonaktif.",
  },
  "acctOps.recurring.error.nothingGeneratedInvoices": {
    en: "Nothing to generate — every due template had no lines or an inactive customer.",
    id: "Tidak ada yang dibuat — semua templat jatuh tempo tidak memiliki baris atau pelanggannya nonaktif.",
  },
  "acctOps.recurring.generatedBills.one": { en: "1 bill generated.", id: "1 tagihan dibuat." },
  "acctOps.recurring.generatedBills.other": { en: "{count} bills generated.", id: "{count} tagihan dibuat." },
  "acctOps.recurring.generatedInvoices.one": { en: "1 invoice generated.", id: "1 faktur dibuat." },
  "acctOps.recurring.generatedInvoices.other": { en: "{count} invoices generated.", id: "{count} faktur dibuat." },

  // ---------- Fixed assets ----------
  "acctOps.fixedAssets.register": { en: "Register asset", id: "Daftarkan aset" },
  "acctOps.fixedAssets.assetName": { en: "Asset name", id: "Nama aset" },
  "acctOps.fixedAssets.assetNamePlaceholder": {
    en: "e.g. Toyota Avanza — B 1234 XYZ",
    id: "mis. Toyota Avanza — B 1234 XYZ",
  },
  "acctOps.fixedAssets.acquisitionDate": { en: "Acquisition date", id: "Tanggal perolehan" },
  "acctOps.fixedAssets.assetAccount": { en: "Asset account", id: "Akun aset" },
  "acctOps.fixedAssets.accumulatedDepreciationAccount": {
    en: "Accumulated depreciation account",
    id: "Akun akumulasi penyusutan",
  },
  "acctOps.fixedAssets.depreciationExpenseAccount": {
    en: "Depreciation expense account",
    id: "Akun beban penyusutan",
  },
  "acctOps.fixedAssets.acquisitionCost": { en: "Acquisition cost", id: "Biaya perolehan" },
  "acctOps.fixedAssets.salvageValue": { en: "Salvage value (optional)", id: "Nilai sisa (opsional)" },
  "acctOps.fixedAssets.usefulLife": { en: "Useful life (months)", id: "Masa manfaat (bulan)" },
  "acctOps.fixedAssets.usefulLifePlaceholder": { en: "e.g. 48", id: "mis. 48" },
  "acctOps.fixedAssets.offsetAccount": { en: "Paid from / payable to", id: "Dibayar dari / utang kepada" },
  "acctOps.fixedAssets.runDepreciationFor": {
    en: "Run depreciation for period ending",
    id: "Jalankan penyusutan untuk periode berakhir",
  },
  "acctOps.fixedAssets.runDepreciation": { en: "Run depreciation", id: "Jalankan penyusutan" },
  "acctOps.fixedAssets.markDisposed": { en: "Mark disposed", id: "Tandai dilepas" },
  "acctOps.fixedAssets.empty": {
    en: "No fixed assets registered yet.",
    id: "Belum ada aset tetap yang didaftarkan.",
  },
  "acctOps.fixedAssets.colAsset": { en: "Asset", id: "Aset" },
  "acctOps.fixedAssets.colAcquired": { en: "Acquired", id: "Perolehan" },
  "acctOps.fixedAssets.colCost": { en: "Cost", id: "Biaya" },
  "acctOps.fixedAssets.colAccumDepr": { en: "Accum. depr.", id: "Akum. penyusutan" },
  "acctOps.fixedAssets.colBookValue": { en: "Book value", id: "Nilai buku" },
  "acctOps.fixedAssets.colUsefulLife": { en: "Useful life", id: "Masa manfaat" },
  "acctOps.fixedAssets.accumShort": { en: "Accum", id: "Akum" },
  "acctOps.fixedAssets.expShort": { en: "Exp", id: "Beban" },
  "acctOps.fixedAssets.months": { en: "{count}mo", id: "{count} bln" },
  "acctOps.fixedAssets.registerTitle": { en: "Asset register", id: "Daftar aset" },
  "acctOps.fixedAssets.error.nameRequired": { en: "Asset name is required.", id: "Nama aset wajib diisi." },
  "acctOps.fixedAssets.error.chooseAssetAccount": {
    en: "Choose the asset (Fixed Asset) account.",
    id: "Pilih akun aset (Aset Tetap).",
  },
  "acctOps.fixedAssets.error.chooseAccumAccount": {
    en: "Choose the accumulated depreciation account.",
    id: "Pilih akun akumulasi penyusutan.",
  },
  "acctOps.fixedAssets.error.chooseExpenseAccount": {
    en: "Choose the depreciation expense account.",
    id: "Pilih akun beban penyusutan.",
  },
  "acctOps.fixedAssets.error.chooseOffsetAccount": {
    en: "Choose which account this was paid from / payable to.",
    id: "Pilih akun asal pembayaran / tujuan utang.",
  },
  "acctOps.fixedAssets.error.acquisitionDateRequired": {
    en: "Acquisition date is required.",
    id: "Tanggal perolehan wajib diisi.",
  },
  "acctOps.fixedAssets.error.invalidUsefulLife": {
    en: "Enter a valid useful life in months.",
    id: "Masukkan masa manfaat yang valid dalam bulan.",
  },
  "acctOps.fixedAssets.error.invalidAcquisitionCost": {
    en: "Enter a valid acquisition cost.",
    id: "Masukkan biaya perolehan yang valid.",
  },
  "acctOps.fixedAssets.error.invalidSalvage": {
    en: "Enter a valid salvage value (0 or more).",
    id: "Masukkan nilai sisa yang valid (0 atau lebih).",
  },
  "acctOps.fixedAssets.error.salvageTooHigh": {
    en: "Salvage value must be less than the acquisition cost.",
    id: "Nilai sisa harus lebih kecil dari biaya perolehan.",
  },
  "acctOps.fixedAssets.error.register": {
    en: "Could not register this asset.",
    id: "Aset ini tidak dapat didaftarkan.",
  },
  "acctOps.fixedAssets.success.registered": { en: "Asset registered.", id: "Aset didaftarkan." },
  "acctOps.fixedAssets.error.periodDateRequired": {
    en: "Choose a period date.",
    id: "Pilih tanggal periode.",
  },
  "acctOps.fixedAssets.error.noActiveAssets": {
    en: "No active assets to depreciate.",
    id: "Tidak ada aset aktif untuk disusutkan.",
  },
  "acctOps.fixedAssets.error.noneEligible": {
    en: "No active assets were acquired on or before that period.",
    id: "Tidak ada aset aktif yang diperoleh pada atau sebelum periode tersebut.",
  },
  "acctOps.fixedAssets.error.alreadyRun": {
    en: "Depreciation for that period was already run for every eligible asset.",
    id: "Penyusutan untuk periode tersebut sudah dijalankan untuk semua aset yang memenuhi syarat.",
  },
  "acctOps.fixedAssets.error.depreciate": {
    en: "Could not run depreciation.",
    id: "Penyusutan tidak dapat dijalankan.",
  },
  "acctOps.fixedAssets.error.allFullyDepreciated": {
    en: "Every eligible asset for that period was already fully depreciated.",
    id: "Semua aset yang memenuhi syarat untuk periode tersebut sudah disusutkan penuh.",
  },
  "acctOps.fixedAssets.success.depreciation.one": {
    en: "Depreciation posted for 1 asset.",
    id: "Penyusutan diposting untuk 1 aset.",
  },
  "acctOps.fixedAssets.success.depreciation.other": {
    en: "Depreciation posted for {count} assets.",
    id: "Penyusutan diposting untuk {count} aset.",
  },
  "acctOps.fixedAssets.error.notFound": { en: "Asset not found.", id: "Aset tidak ditemukan." },
  "acctOps.fixedAssets.error.alreadyDisposed": {
    en: "This asset is already marked disposed.",
    id: "Aset ini sudah ditandai dilepas.",
  },
  "acctOps.fixedAssets.success.disposed": { en: "Asset marked disposed.", id: "Aset ditandai dilepas." },
  "acctOps.fixedAssets.error.forbiddenDepreciate": {
    en: "Forbidden: running depreciation requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: menjalankan penyusutan memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.fixedAssets.error.forbiddenDispose": {
    en: "Forbidden: disposing an asset requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: melepas aset memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },

  // ---------- Exchange rates ----------
  "acctOps.fx.setTitle": { en: "Set exchange rate", id: "Atur kurs" },
  "acctOps.fx.hint": {
    en: "Enter the daily Bank Indonesia rate (IDR per 1 unit of the foreign currency). Invoices and bills in that currency use the rate on or before the document date — the most recent one entered if that exact day is missing.",
    id: "Masukkan kurs harian Bank Indonesia (IDR per 1 unit mata uang asing). Faktur dan tagihan dalam mata uang tersebut memakai kurs pada atau sebelum tanggal dokumen — kurs terbaru yang dimasukkan jika tanggal tersebut tidak ada.",
  },
  "acctOps.fx.rateLabel": { en: "Rate (IDR per unit)", id: "Kurs (IDR per unit)" },
  "acctOps.fx.ratePlaceholder": { en: "e.g. 15750.25", id: "mis. 15750.25" },
  "acctOps.fx.save": { en: "Save rate", id: "Simpan kurs" },
  "acctOps.fx.empty": { en: "No exchange rates entered yet.", id: "Belum ada kurs yang dimasukkan." },
  "acctOps.fx.rateCol": { en: "Rate (IDR)", id: "Kurs (IDR)" },
  "acctOps.fx.historyTitle": { en: "Rate history", id: "Riwayat kurs" },
  "acctOps.fx.error.invalidCurrency": { en: "Choose a valid currency.", id: "Pilih mata uang yang valid." },
  "acctOps.fx.error.dateRequired": { en: "Rate date is required.", id: "Tanggal kurs wajib diisi." },
  "acctOps.fx.error.invalidRate": {
    en: "Enter a valid rate (IDR per 1 unit of the foreign currency).",
    id: "Masukkan kurs yang valid (IDR per 1 unit mata uang asing).",
  },
  "acctOps.fx.success": { en: "Rate saved.", id: "Kurs disimpan." },

  // ---------- Inventory ----------
  "acctOps.inventory.address": { en: "Address", id: "Alamat" },
  "acctOps.inventory.addressPlaceholder": { en: "Street, city", id: "Jalan, kota" },
  "acctOps.inventory.phone": { en: "Phone", id: "Telepon" },
  "acctOps.inventory.phonePlaceholder": { en: "e.g. 021-555-0100", id: "mis. 021-555-0100" },
  "acctOps.inventory.kioskLink": { en: "Self-order kiosk link", id: "Tautan kiosk pesan-sendiri" },
  "acctOps.inventory.kioskEmpty": {
    en: "No kiosk link yet — generate one to start taking self-order kiosk orders at this outlet.",
    id: "Belum ada tautan kiosk — buat satu untuk mulai menerima pesanan kiosk pesan-sendiri di outlet ini.",
  },
  "acctOps.inventory.regenerateLink": { en: "Regenerate link", id: "Buat ulang tautan" },
  "acctOps.inventory.generateLink": { en: "Generate kiosk link", id: "Buat tautan kiosk" },
  "acctOps.inventory.warehousesTitle": { en: "Warehouses", id: "Gudang" },
  "acctOps.inventory.warehouseNamePlaceholder": { en: "e.g. Main Warehouse", id: "mis. Gudang Utama" },
  "acctOps.inventory.noWarehouses": {
    en: "No warehouses yet — add one above before receiving stock.",
    id: "Belum ada gudang — tambahkan satu di atas sebelum menerima stok.",
  },
  "acctOps.inventory.itemsTitle": { en: "Items", id: "Barang" },
  "acctOps.inventory.sku": { en: "SKU", id: "SKU" },
  "acctOps.inventory.skuPlaceholder": { en: "e.g. SKU-001", id: "mis. SKU-001" },
  "acctOps.inventory.itemNamePlaceholder": { en: "e.g. Widget", id: "mis. Produk A" },
  "acctOps.inventory.inventoryAccount": { en: "Inventory account", id: "Akun persediaan" },
  "acctOps.inventory.cogsAccount": { en: "COGS account", id: "Akun HPP" },
  "acctOps.inventory.noItems": { en: "No items yet — add one above.", id: "Belum ada barang — tambahkan satu di atas." },
  "acctOps.inventory.invShort": { en: "Inv", id: "Pers." },
  "acctOps.inventory.cogsShort": { en: "COGS", id: "HPP" },
  "acctOps.inventory.noStock": { en: "No stock on hand yet.", id: "Belum ada stok tersedia." },
  "acctOps.inventory.onHand": { en: "On hand", id: "Tersedia" },
  "acctOps.inventory.avgCost": { en: "Avg cost", id: "Harga rata-rata" },
  "acctOps.inventory.value": { en: "Value", id: "Nilai" },
  "acctOps.inventory.totalValue": {
    en: "Total inventory value: {amount}",
    id: "Total nilai persediaan: {amount}",
  },
  "acctOps.inventory.needItemWarehouse": {
    en: "Add at least one item and warehouse before adjusting stock.",
    id: "Tambahkan setidaknya satu barang dan gudang sebelum menyesuaikan stok.",
  },
  "acctOps.inventory.adjustTitle": { en: "Adjust stock", id: "Sesuaikan stok" },
  "acctOps.inventory.direction": { en: "Direction", id: "Arah" },
  "acctOps.inventory.increase": { en: "Increase (receive stock)", id: "Tambah (terima stok)" },
  "acctOps.inventory.decrease": { en: "Decrease (write off / correct)", id: "Kurangi (hapus buku / koreksi)" },
  "acctOps.inventory.unitCost": { en: "Unit cost", id: "Harga satuan" },
  "acctOps.inventory.offsetIncrease": { en: "Paid from / offset account", id: "Dibayar dari / akun lawan" },
  "acctOps.inventory.offsetDecrease": { en: "Write off to", id: "Hapus buku ke" },
  "acctOps.inventory.memoPlaceholder": { en: "e.g. Initial stock count", id: "mis. Stok awal" },
  "acctOps.inventory.postAdjustment": { en: "Post adjustment", id: "Posting penyesuaian" },
  "acctOps.inventory.noMovements": { en: "No stock movements yet.", id: "Belum ada mutasi stok." },
  "acctOps.inventory.at": { en: "at", id: "di" },
  "acctOps.inventory.stockOnHand": { en: "Stock on hand", id: "Stok tersedia" },
  "acctOps.inventory.recentMovements": { en: "Recent movements", id: "Mutasi terbaru" },
  "acctOps.inventory.error.warehouseNameRequired": {
    en: "Warehouse name is required.",
    id: "Nama gudang wajib diisi.",
  },
  "acctOps.inventory.error.outletNotFound": { en: "Outlet not found.", id: "Outlet tidak ditemukan." },
  "acctOps.inventory.success.warehouseAdded": { en: "Warehouse added.", id: "Gudang ditambahkan." },
  "acctOps.inventory.success.outletSaved": { en: "Outlet details saved.", id: "Detail outlet disimpan." },
  "acctOps.inventory.success.kioskRegenerated": {
    en: "New kiosk link generated, any link or QR code printed for the old one will stop working.",
    id: "Tautan kiosk baru dibuat, tautan atau kode QR yang dicetak untuk tautan lama tidak akan berfungsi lagi.",
  },
  "acctOps.inventory.error.skuRequired": { en: "SKU is required.", id: "SKU wajib diisi." },
  "acctOps.inventory.error.itemNameRequired": { en: "Item name is required.", id: "Nama barang wajib diisi." },
  "acctOps.inventory.error.chooseInventoryAccount": {
    en: "Choose an Inventory (Asset) account.",
    id: "Pilih akun Persediaan (Aset).",
  },
  "acctOps.inventory.error.chooseCogsAccount": {
    en: "Choose a Cost of Goods Sold account.",
    id: "Pilih akun Harga Pokok Penjualan.",
  },
  "acctOps.inventory.error.addItem": {
    en: "Could not add this item.",
    id: "Barang ini tidak dapat ditambahkan.",
  },
  "acctOps.inventory.error.duplicateSku": {
    en: "That SKU is already in use.",
    id: "SKU tersebut sudah digunakan.",
  },
  "acctOps.inventory.success.itemAdded": { en: "Item added.", id: "Barang ditambahkan." },
  "acctOps.inventory.error.chooseDirection": {
    en: "Choose increase or decrease.",
    id: "Pilih tambah atau kurangi.",
  },
  "acctOps.inventory.error.invalidQuantity": {
    en: "Enter a valid positive quantity.",
    id: "Masukkan jumlah positif yang valid.",
  },
  "acctOps.inventory.error.invalidUnitCost": {
    en: "Enter a valid unit cost for the stock being added.",
    id: "Masukkan harga satuan yang valid untuk stok yang ditambahkan.",
  },
  "acctOps.inventory.error.insufficientStock": {
    en: "Not enough stock on hand ({available} available, {requested} requested).",
    id: "Stok tersedia tidak cukup ({available} tersedia, {requested} diminta).",
  },
  "acctOps.inventory.error.noCost": {
    en: "This item has no recorded cost yet — receive stock before decreasing it.",
    id: "Barang ini belum memiliki biaya tercatat — terima stok sebelum menguranginya.",
  },
  "acctOps.inventory.error.adjust": {
    en: "Could not post this stock adjustment.",
    id: "Penyesuaian stok ini tidak dapat diposting.",
  },
  "acctOps.inventory.success.adjusted": {
    en: "Stock adjustment posted.",
    id: "Penyesuaian stok diposting.",
  },

  // ---------- Payroll ----------
  "acctOps.payroll.employeesTitle": { en: "Employees", id: "Karyawan" },
  "acctOps.payroll.employeeNamePlaceholder": { en: "e.g. Budi Santoso", id: "mis. Budi Santoso" },
  "acctOps.payroll.email": { en: "Email (optional)", id: "Email (opsional)" },
  "acctOps.payroll.position": { en: "Position (optional)", id: "Jabatan (opsional)" },
  "acctOps.payroll.positionPlaceholder": { en: "e.g. Accountant", id: "mis. Akuntan" },
  "acctOps.payroll.baseSalary": { en: "Base salary / mo.", id: "Gaji pokok / bln." },
  "acctOps.payroll.npwp": { en: "NPWP (optional)", id: "NPWP (opsional)" },
  "acctOps.payroll.ptkpStatus": { en: "PTKP status (for PPh 21)", id: "Status PTKP (untuk PPh 21)" },
  "acctOps.payroll.ptkp.TK0": { en: "TK/0 — Single, no dependents", id: "TK/0 — Lajang, tanpa tanggungan" },
  "acctOps.payroll.ptkp.TK1": { en: "TK/1 — Single, 1 dependent", id: "TK/1 — Lajang, 1 tanggungan" },
  "acctOps.payroll.ptkp.TK2": { en: "TK/2 — Single, 2 dependents", id: "TK/2 — Lajang, 2 tanggungan" },
  "acctOps.payroll.ptkp.TK3": { en: "TK/3 — Single, 3 dependents", id: "TK/3 — Lajang, 3 tanggungan" },
  "acctOps.payroll.ptkp.K0": { en: "K/0 — Married, no dependents", id: "K/0 — Kawin, tanpa tanggungan" },
  "acctOps.payroll.ptkp.K1": { en: "K/1 — Married, 1 dependent", id: "K/1 — Kawin, 1 tanggungan" },
  "acctOps.payroll.ptkp.K2": { en: "K/2 — Married, 2 dependents", id: "K/2 — Kawin, 2 tanggungan" },
  "acctOps.payroll.ptkp.K3": { en: "K/3 — Married, 3 dependents", id: "K/3 — Kawin, 3 tanggungan" },
  "acctOps.payroll.noEmployees": {
    en: "No employees yet — add one above before running payroll.",
    id: "Belum ada karyawan — tambahkan satu di atas sebelum menjalankan penggajian.",
  },
  "acctOps.payroll.perMonth": { en: "{amount}/mo", id: "{amount}/bln" },
  "acctOps.payroll.noNpwp": {
    en: "No NPWP (20% surcharge on PPh 21)",
    id: "Tanpa NPWP (tambahan 20% pada PPh 21)",
  },
  "acctOps.payroll.addEmployeeFirst": {
    en: "Add an employee above before creating a pay run.",
    id: "Tambahkan karyawan di atas sebelum membuat proses gaji.",
  },
  "acctOps.payroll.newPayRun": { en: "New pay run", id: "Proses gaji baru" },
  "acctOps.payroll.period": { en: "Period", id: "Periode" },
  "acctOps.payroll.periodPlaceholder": { en: "e.g. September 2026", id: "mis. September 2026" },
  "acctOps.payroll.payDate": { en: "Pay date", id: "Tanggal bayar" },
  "acctOps.payroll.autoPph21": {
    en: "Auto-calculate PPh 21 withholding (TER method, per employee PTKP status)",
    id: "Hitung otomatis pemotongan PPh 21 (metode TER, sesuai status PTKP karyawan)",
  },
  "acctOps.payroll.employee": { en: "Employee", id: "Karyawan" },
  "acctOps.payroll.grossPay": { en: "Gross pay", id: "Gaji bruto" },
  "acctOps.payroll.gross": { en: "Gross", id: "Bruto" },
  "acctOps.payroll.net": { en: "Net", id: "Neto" },
  "acctOps.payroll.pph21": { en: "PPh 21", id: "PPh 21" },
  "acctOps.payroll.deductions": { en: "Deductions", id: "Potongan" },
  "acctOps.payroll.estPph21": { en: "Est. PPh 21", id: "Perkiraan PPh 21" },
  "acctOps.payroll.notes": { en: "Notes", id: "Catatan" },
  "acctOps.payroll.removeRow": { en: "Remove row", id: "Hapus baris" },
  "acctOps.payroll.addEmployee": { en: "+ Add employee", id: "+ Tambah karyawan" },
  "acctOps.payroll.pph21EstimateNote": {
    en: "Estimated total PPh 21 withheld: {amount} — credited to Income Tax Payable — Art. 21 (2104).",
    id: "Perkiraan total PPh 21 yang dipotong: {amount} — dikreditkan ke Utang PPh 21 — Pasal 21 (2104).",
  },
  "acctOps.payroll.deductionsAccount": { en: "Deductions payable to", id: "Potongan dibayarkan ke" },
  "acctOps.payroll.createPayRun": { en: "Create pay run", id: "Buat proses gaji" },
  "acctOps.payroll.employeeCount.one": { en: "1 employee", id: "1 karyawan" },
  "acctOps.payroll.employeeCount.other": { en: "{count} employees", id: "{count} karyawan" },
  "acctOps.payroll.noPayRuns": {
    en: "No pay runs yet — create the first one above.",
    id: "Belum ada proses gaji — buat yang pertama di atas.",
  },
  "acctOps.payroll.error.nameRequired": { en: "Employee name is required.", id: "Nama karyawan wajib diisi." },
  "acctOps.payroll.error.invalidBaseSalary": {
    en: "Enter a valid base salary.",
    id: "Masukkan gaji pokok yang valid.",
  },
  "acctOps.payroll.error.invalidPtkp": {
    en: "Choose a valid PTKP status.",
    id: "Pilih status PTKP yang valid.",
  },
  "acctOps.payroll.success.employeeAdded": { en: "Employee added.", id: "Karyawan ditambahkan." },
  "acctOps.payroll.error.employeeNotFound": { en: "Employee not found.", id: "Karyawan tidak ditemukan." },
  "acctOps.payroll.error.forbiddenCreateRun": {
    en: "Forbidden: creating a pay run requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: membuat proses gaji memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.payroll.error.periodRequired": {
    en: 'Period label is required (e.g. "September 2026").',
    id: 'Label periode wajib diisi (mis. "September 2026").',
  },
  "acctOps.payroll.error.payDateRequired": { en: "Pay date is required.", id: "Tanggal bayar wajib diisi." },
  "acctOps.payroll.error.rowEmployee": {
    en: "Row {row}: invalid employee.",
    id: "Baris {row}: karyawan tidak valid.",
  },
  "acctOps.payroll.error.rowGross": {
    en: "Row {row}: enter a valid gross pay.",
    id: "Baris {row}: masukkan gaji bruto yang valid.",
  },
  "acctOps.payroll.error.rowDeductions": {
    en: "Row {row}: enter a valid deductions amount.",
    id: "Baris {row}: masukkan jumlah potongan yang valid.",
  },
  "acctOps.payroll.error.rowDeductionsTooHigh": {
    en: "Row {row}: deductions can't be greater than or equal to gross pay.",
    id: "Baris {row}: potongan tidak boleh lebih besar dari atau sama dengan gaji bruto.",
  },
  "acctOps.payroll.error.noEmployees": {
    en: "Add at least one employee to this pay run.",
    id: "Tambahkan setidaknya satu karyawan ke proses gaji ini.",
  },
  "acctOps.payroll.error.duplicateEmployee": {
    en: "The same employee appears more than once in this pay run.",
    id: "Karyawan yang sama muncul lebih dari sekali dalam proses gaji ini.",
  },
  "acctOps.payroll.error.employeeMissing": {
    en: "One of the selected employees wasn't found.",
    id: "Salah satu karyawan yang dipilih tidak ditemukan.",
  },
  "acctOps.payroll.error.netNegative": {
    en: "PPh 21 + deductions exceed gross pay on one or more rows — check the amounts entered.",
    id: "PPh 21 + potongan melebihi gaji bruto pada satu atau lebih baris — periksa jumlah yang dimasukkan.",
  },
  "acctOps.payroll.error.deductionsAccountRequired": {
    en: "Choose which liability account the deductions are payable to.",
    id: "Pilih akun liabilitas tujuan pembayaran potongan.",
  },
  "acctOps.payroll.error.deductionsAccountInvalid": {
    en: "Choose a valid deductions account.",
    id: "Pilih akun potongan yang valid.",
  },
  "acctOps.payroll.error.noSalaryExpenseAccount": {
    en: 'No "Salaries & Wages Expense" account found (code 6101).',
    id: 'Akun "Beban Gaji & Upah" tidak ditemukan (kode 6101).',
  },
  "acctOps.payroll.error.noSalariesPayableAccount": {
    en: "No salaries-payable account found (code 2108).",
    id: "Akun utang gaji tidak ditemukan (kode 2108).",
  },
  "acctOps.payroll.error.deductionsAccountNotFound": {
    en: "Deductions account not found.",
    id: "Akun potongan tidak ditemukan.",
  },
  "acctOps.payroll.error.noPph21Account": {
    en: 'No "Income Tax Payable — Art. 21" account found (code 2104).',
    id: 'Akun "Utang PPh 21" tidak ditemukan (kode 2104).',
  },
  "acctOps.payroll.error.createRun": {
    en: "Could not create this pay run.",
    id: "Proses gaji ini tidak dapat dibuat.",
  },
  "acctOps.payroll.success.payRunCreated": { en: "Pay run created.", id: "Proses gaji dibuat." },
  "acctOps.payroll.error.forbiddenPayment": {
    en: "Forbidden: recording a pay run payment requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: mencatat pembayaran proses gaji memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.payroll.error.payRunNotFound": { en: "Pay run not found.", id: "Proses gaji tidak ditemukan." },
  "acctOps.payroll.error.runVoided": { en: "This pay run was voided.", id: "Proses gaji ini sudah dibatalkan." },
  "acctOps.payroll.error.runPaid": {
    en: "This pay run is already fully paid.",
    id: "Proses gaji ini sudah lunas.",
  },
  "acctOps.payroll.error.recordPayment": {
    en: "Could not record this payment.",
    id: "Pembayaran ini tidak dapat dicatat.",
  },
  "acctOps.payroll.error.forbiddenVoid": {
    en: "Forbidden: voiding a pay run requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: membatalkan proses gaji memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.payroll.error.runAlreadyVoided": {
    en: "This pay run is already voided.",
    id: "Proses gaji ini sudah dibatalkan.",
  },
  "acctOps.payroll.error.runHasPayments": {
    en: "This pay run has payments recorded — void those first.",
    id: "Proses gaji ini memiliki pembayaran tercatat — batalkan pembayaran tersebut dulu.",
  },
  "acctOps.payroll.error.voidRun": {
    en: "Could not void this pay run.",
    id: "Proses gaji ini tidak dapat dibatalkan.",
  },
  "acctOps.payroll.success.payRunVoided": { en: "Pay run voided.", id: "Proses gaji dibatalkan." },

  // ---------- Tax settings & PPh Final UMKM ----------
  "acctOps.tax.settingsTitle": { en: "Tax Settings", id: "Pengaturan Pajak" },
  "acctOps.tax.companyNpwp": { en: "Company NPWP", id: "NPWP perusahaan" },
  "acctOps.tax.isPkp": {
    en: "PKP (Pengusaha Kena Pajak — VAT-registered)",
    id: "PKP (Pengusaha Kena Pajak)",
  },
  "acctOps.tax.pphFinalUmkm": {
    en: "Elect PPh Final UMKM (0.5% of gross monthly turnover, PP 23/2018)",
    id: "Pilih PPh Final UMKM (0,5% dari peredaran bruto bulanan, PP 23/2018)",
  },
  "acctOps.tax.save": { en: "Save tax settings", id: "Simpan pengaturan pajak" },
  "acctOps.tax.error.forbidden": {
    en: "Forbidden: changing tax settings requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: mengubah pengaturan pajak memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.tax.error.save": { en: "Could not update tax settings.", id: "Pengaturan pajak tidak dapat diperbarui." },
  "acctOps.tax.success.saved": { en: "Tax settings saved.", id: "Pengaturan pajak disimpan." },
  "acctOps.pphFinal.title": { en: "PPh Final UMKM (0.5% monthly)", id: "PPh Final UMKM (0,5% bulanan)" },
  "acctOps.pphFinal.enableFirst": {
    en: 'Turn on "Elect PPh Final UMKM" in Tax Settings above to calculate this report.',
    id: 'Aktifkan "Pilih PPh Final UMKM" di Pengaturan Pajak di atas untuk menghitung laporan ini.',
  },
  "acctOps.pphFinal.month": { en: "Month", id: "Bulan" },
  "acctOps.pphFinal.calculate": { en: "Calculate & post", id: "Hitung & posting" },
  "acctOps.pphFinal.grossRevenue": { en: "Gross revenue", id: "Peredaran bruto" },
  "acctOps.pphFinal.tax": { en: "Tax", id: "Pajak" },
  "acctOps.pphFinal.empty": { en: "No periods calculated yet.", id: "Belum ada periode yang dihitung." },
  "acctOps.pphFinal.error.forbiddenCalculate": {
    en: "Forbidden: calculating PPh Final UMKM requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: menghitung PPh Final UMKM memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.pphFinal.error.forbiddenPayment": {
    en: "Forbidden: recording a tax payment requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: mencatat pembayaran pajak memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.pphFinal.error.forbiddenVoid": {
    en: "Forbidden: voiding a tax record requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: membatalkan catatan pajak memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.pphFinal.error.notEnabled": {
    en: "PPh Final UMKM isn't enabled for this company — turn it on in Tax Settings first.",
    id: "PPh Final UMKM belum diaktifkan untuk perusahaan ini — aktifkan dulu di Pengaturan Pajak.",
  },
  "acctOps.pphFinal.error.invalidMonth": { en: "Choose a valid month.", id: "Pilih bulan yang valid." },
  "acctOps.pphFinal.error.alreadyCalculated": {
    en: "This period has already been calculated — see the record below.",
    id: "Periode ini sudah dihitung — lihat catatan di bawah.",
  },
  "acctOps.pphFinal.error.noRevenue": {
    en: "No invoiced revenue found for this period — nothing to calculate.",
    id: "Tidak ada pendapatan dari faktur yang ditemukan untuk periode ini — tidak ada yang dihitung.",
  },
  "acctOps.pphFinal.error.noExpenseAccount": {
    en: 'No "Final Income Tax Expense" account found (code 7102).',
    id: 'Akun "Beban PPh Final" tidak ditemukan (kode 7102).',
  },
  "acctOps.pphFinal.error.noPayableAccount": {
    en: 'No "Final Income Tax Payable" account found (code 2107).',
    id: 'Akun "Utang PPh Final" tidak ditemukan (kode 2107).',
  },
  "acctOps.pphFinal.error.calculate": {
    en: "Could not calculate PPh Final UMKM for this period.",
    id: "PPh Final UMKM untuk periode ini tidak dapat dihitung.",
  },
  "acctOps.pphFinal.success.calculated": {
    en: "PPh Final UMKM calculated and posted.",
    id: "PPh Final UMKM dihitung dan diposting.",
  },
  "acctOps.pphFinal.error.recordNotFound": { en: "Record not found.", id: "Catatan tidak ditemukan." },
  "acctOps.pphFinal.error.recordVoided": { en: "This record was voided.", id: "Catatan ini sudah dibatalkan." },
  "acctOps.pphFinal.error.alreadyPaid": { en: "This period is already fully paid.", id: "Periode ini sudah lunas." },
  "acctOps.pphFinal.error.recordPayment": {
    en: "Could not record this payment.",
    id: "Pembayaran ini tidak dapat dicatat.",
  },
  "acctOps.pphFinal.error.alreadyVoided": {
    en: "This record is already voided.",
    id: "Catatan ini sudah dibatalkan.",
  },
  "acctOps.pphFinal.error.hasPayments": {
    en: "This record has payments recorded — void those first.",
    id: "Catatan ini memiliki pembayaran tercatat — batalkan pembayaran tersebut dulu.",
  },
  "acctOps.pphFinal.error.void": { en: "Could not void this record.", id: "Catatan ini tidak dapat dibatalkan." },
  "acctOps.pphFinal.success.voided": { en: "Record voided.", id: "Catatan dibatalkan." },

  // ---------- Payment provider (QRIS) ----------
  "acctOps.payment.title": { en: "Payment Provider (QRIS)", id: "Penyedia Pembayaran (QRIS)" },
  "acctOps.payment.providerNote": {
    en: 'Provider-agnostic by design — only the sandbox "Mock" provider is wired up today. Choosing Xendit or Midtrans here doesn\'t connect anything yet; it\'s a placeholder for when a live gateway is added.',
    id: 'Dirancang tidak bergantung pada penyedia — saat ini hanya penyedia sandbox "Mock" yang terhubung. Memilih Xendit atau Midtrans di sini belum menghubungkan apa pun; ini penanda tempat sementara untuk saat gateway langsung ditambahkan.',
  },
  "acctOps.payment.provider.mock": { en: "Mock (sandbox — works now)", id: "Mock (sandbox — berfungsi sekarang)" },
  "acctOps.payment.provider.xendit": { en: "Xendit (not yet connected)", id: "Xendit (belum terhubung)" },
  "acctOps.payment.provider.midtrans": { en: "Midtrans (not yet connected)", id: "Midtrans (belum terhubung)" },
  "acctOps.payment.merchantName": { en: "Merchant name (optional)", id: "Nama merchant (opsional)" },
  "acctOps.payment.merchantNamePlaceholder": {
    en: "Shown on the QR payment screen",
    id: "Ditampilkan di layar pembayaran QR",
  },
  "acctOps.payment.defaultDeposit": {
    en: "Default (Bank Accounts, 1102)",
    id: "Bawaan (Akun Bank, 1102)",
  },
  "acctOps.payment.acceptQris": {
    en: "Accept QRIS payments on invoices",
    id: "Terima pembayaran QRIS pada faktur",
  },
  "acctOps.payment.save": { en: "Save payment settings", id: "Simpan pengaturan pembayaran" },
  "acctOps.payment.error.forbidden": {
    en: "Forbidden: changing payment settings requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: mengubah pengaturan pembayaran memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.payment.error.invalidProvider": { en: "Choose a valid provider.", id: "Pilih penyedia yang valid." },
  "acctOps.payment.error.save": {
    en: "Could not save payment settings.",
    id: "Pengaturan pembayaran tidak dapat disimpan.",
  },
  "acctOps.payment.success.saved": {
    en: "Payment provider settings saved.",
    id: "Pengaturan penyedia pembayaran disimpan.",
  },

  // ---------- Marketplace sync ----------
  "acctOps.marketplace.error.forbiddenSettings": {
    en: "Forbidden: changing marketplace connector settings requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: mengubah pengaturan konektor marketplace memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.marketplace.error.forbiddenPost": {
    en: "Forbidden: posting a marketplace settlement requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: memposting pencairan marketplace memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.marketplace.error.invalid": {
    en: "Choose a valid marketplace.",
    id: "Pilih marketplace yang valid.",
  },
  "acctOps.marketplace.error.save": {
    en: "Could not save marketplace connector settings.",
    id: "Pengaturan konektor marketplace tidak dapat disimpan.",
  },
  "acctOps.marketplace.success.saved": {
    en: "Marketplace connector settings saved.",
    id: "Pengaturan konektor marketplace disimpan.",
  },
  "acctOps.marketplace.error.notConfigured": {
    en: "No connector configured for this marketplace yet — set one up above.",
    id: "Belum ada konektor yang dikonfigurasi untuk marketplace ini — atur di atas.",
  },
  "acctOps.marketplace.error.inactive": {
    en: "This marketplace connector is turned off in Settings.",
    id: "Konektor marketplace ini dimatikan di Pengaturan.",
  },
  "acctOps.marketplace.error.provider": {
    en: "Marketplace connector not available.",
    id: "Konektor marketplace tidak tersedia.",
  },
  "acctOps.marketplace.success.noNew": {
    en: "No new settlements right now.",
    id: "Tidak ada pencairan baru saat ini.",
  },
  "acctOps.marketplace.error.pull": {
    en: "Could not pull settlements.",
    id: "Pencairan tidak dapat ditarik.",
  },
  "acctOps.marketplace.success.pulled": { en: "Settlements pulled.", id: "Pencairan ditarik." },
  "acctOps.marketplace.error.settlementNotFound": {
    en: "Settlement not found.",
    id: "Pencairan tidak ditemukan.",
  },
  "acctOps.marketplace.error.noConnectorConfig": {
    en: "Marketplace connector settings not found — configure revenue/fee/deposit accounts first.",
    id: "Pengaturan konektor marketplace tidak ditemukan — konfigurasikan akun pendapatan/biaya/penampungan terlebih dahulu.",
  },
  "acctOps.marketplace.error.post": {
    en: "Could not post this settlement.",
    id: "Pencairan ini tidak dapat diposting.",
  },
  "acctOps.marketplace.success.posted": { en: "Settlement posted.", id: "Pencairan diposting." },
  "acctOps.marketplace.success.ignored": { en: "Ignored.", id: "Diabaikan." },

  // ---------- Delivery sync ----------
  "acctOps.delivery.error.forbiddenSettings": {
    en: "Forbidden: changing delivery connector settings requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: mengubah pengaturan konektor pengiriman memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.delivery.error.forbiddenPost": {
    en: "Forbidden: posting a delivery settlement requires the Accountant or Client Admin role (your role is {role}).",
    id: "Dilarang: memposting pencairan pengiriman memerlukan peran Akuntan atau Admin Klien (peran Anda {role}).",
  },
  "acctOps.delivery.error.invalid": {
    en: "Choose a valid delivery platform.",
    id: "Pilih platform pengiriman yang valid.",
  },
  "acctOps.delivery.error.save": {
    en: "Could not save delivery connector settings.",
    id: "Pengaturan konektor pengiriman tidak dapat disimpan.",
  },
  "acctOps.delivery.success.saved": {
    en: "Delivery connector settings saved.",
    id: "Pengaturan konektor pengiriman disimpan.",
  },
  "acctOps.delivery.error.notConfigured": {
    en: "No connector configured for this platform yet — set one up above.",
    id: "Belum ada konektor yang dikonfigurasi untuk platform ini — atur di atas.",
  },
  "acctOps.delivery.error.inactive": {
    en: "This delivery connector is turned off in Settings.",
    id: "Konektor pengiriman ini dimatikan di Pengaturan.",
  },
  "acctOps.delivery.error.provider": {
    en: "Delivery connector not available.",
    id: "Konektor pengiriman tidak tersedia.",
  },
  "acctOps.delivery.success.noNew": {
    en: "No new settlements right now.",
    id: "Tidak ada pencairan baru saat ini.",
  },
  "acctOps.delivery.error.pull": {
    en: "Could not pull settlements.",
    id: "Pencairan tidak dapat ditarik.",
  },
  "acctOps.delivery.success.pulled": { en: "Settlements pulled.", id: "Pencairan ditarik." },
  "acctOps.delivery.error.settlementNotFound": {
    en: "Settlement not found.",
    id: "Pencairan tidak ditemukan.",
  },
  "acctOps.delivery.error.noConnectorConfig": {
    en: "Delivery connector settings not found — configure revenue/fee/deposit accounts first.",
    id: "Pengaturan konektor pengiriman tidak ditemukan — konfigurasikan akun pendapatan/biaya/penampungan terlebih dahulu.",
  },
  "acctOps.delivery.error.post": {
    en: "Could not post this settlement.",
    id: "Pencairan ini tidak dapat diposting.",
  },
  "acctOps.delivery.success.posted": { en: "Settlement posted.", id: "Pencairan diposting." },
  "acctOps.delivery.success.ignored": { en: "Ignored.", id: "Diabaikan." },
};
