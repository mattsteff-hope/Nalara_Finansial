import type { Dict } from "../types";

/** New ERP localization keys in this namespace (see LOCALIZATION.md). */
export const acctPurchases: Dict = {
  // ---------- Shared labels (bills, purchase orders, expense claims) ----------
  "acctPurchases.common.vendor": { en: "Vendor", id: "Pemasok" },
  "acctPurchases.common.chooseVendor": { en: "Choose vendor…", id: "Pilih pemasok…" },
  "acctPurchases.common.billDate": { en: "Bill date", id: "Tanggal tagihan" },
  "acctPurchases.common.dueDate": { en: "Due date", id: "Tanggal jatuh tempo" },
  "acctPurchases.common.currency": { en: "Currency", id: "Mata uang" },
  "acctPurchases.common.exchangeRateDate": { en: "Exchange rate date", id: "Tanggal kurs" },
  "acctPurchases.common.memoOptional": { en: "Memo (optional)", id: "Memo (opsional)" },
  "acctPurchases.common.description": { en: "Description", id: "Deskripsi" },
  "acctPurchases.common.qty": { en: "Qty", id: "Jumlah" },
  "acctPurchases.common.unitPrice": { en: "Unit price", id: "Harga satuan" },
  "acctPurchases.common.expenseAccount": { en: "Expense account", id: "Akun beban" },
  "acctPurchases.common.itemPlaceholder": { en: "Item…", id: "Barang…" },
  "acctPurchases.common.warehousePlaceholder": { en: "Warehouse…", id: "Gudang…" },
  "acctPurchases.common.employee": { en: "Employee", id: "Karyawan" },
  "acctPurchases.common.chooseEmployee": { en: "Choose employee…", id: "Pilih karyawan…" },
  "acctPurchases.common.claimDate": { en: "Claim date", id: "Tanggal klaim" },
  "acctPurchases.common.paidFrom": { en: "Paid from", id: "Dibayar dari" },
  "acctPurchases.common.amountUpTo": { en: "Amount (up to {amount})", id: "Jumlah (maks. {amount})" },
  "acctPurchases.common.remaining": { en: "{amount} remaining", id: "Sisa {amount}" },
  "acctPurchases.common.paymentMeta": { en: "{date} · {amount} from {account}", id: "{date} · {amount} dari {account}" },
  "acctPurchases.common.receivesInventory": {
    en: "Receives inventory item (instead of an expense account)",
    id: "Menerima barang persediaan (bukan akun beban)",
  },
  "acctPurchases.common.includePpn": { en: "Include PPN (VAT Input)", id: "Sertakan PPN (PPN Masukan)" },
  "acctPurchases.common.ppnRate": { en: "PPN rate (%)", id: "Tarif PPN (%)" },
  "acctPurchases.common.void": { en: "Void", id: "Batalkan" },
  "acctPurchases.common.send": { en: "Send", id: "Kirim" },
  "acctPurchases.common.noExpenseAccount": {
    en: "No Expense account found on your Chart of Accounts.",
    id: "Akun beban tidak ditemukan di Bagan Akun Anda.",
  },

  // ---------- Receipt scanner pre-fill text ----------
  "acctPurchases.scan.scannedDescription": { en: "Scanned receipt", id: "Struk hasil pindai" },
  "acctPurchases.scan.scannedMemo": { en: "Scanned from receipt photo", id: "Dipindai dari foto struk" },
  "acctPurchases.scan.descriptionFromVendor": { en: "Receipt — {vendor}", id: "Struk — {vendor}" },
  "acctPurchases.scan.vendorNotFound": {
    en: 'Detected vendor "{vendor}" wasn\'t found in your vendor list — add it above or choose it manually.',
    id: 'Pemasok "{vendor}" yang terdeteksi tidak ditemukan di daftar pemasok Anda — tambahkan di atas atau pilih secara manual.',
  },

  // ---------- Contacts panel (vendors) ----------
  "acctPurchases.vendors.title": { en: "Vendors", id: "Pemasok" },
  "acctPurchases.vendors.empty": { en: "No vendors yet — add one above.", id: "Belum ada pemasok — tambahkan di atas." },

  // ---------- Shared errors ----------
  "acctPurchases.error.notAuthorized": {
    en: "You don't have permission to do this.",
    id: "Anda tidak memiliki izin untuk melakukan ini.",
  },
  "acctPurchases.error.readOnly": {
    en: "Your role is read-only in Accounting — ask a Client Admin, Accountant, or Bookkeeper to make this change.",
    id: "Peran Anda hanya dapat membaca di Akuntansi — minta Admin Klien, Akuntan, atau Juru Buku untuk melakukan perubahan ini.",
  },
  "acctPurchases.error.notLinked": {
    en: "Your account isn't linked to a company.",
    id: "Akun Anda belum tertaut ke perusahaan.",
  },
  "acctPurchases.error.invalidRequest": { en: "Invalid request.", id: "Permintaan tidak valid." },
  "acctPurchases.error.chooseVendor": { en: "Choose a vendor.", id: "Pilih pemasok." },
  "acctPurchases.error.vendorNotFound": { en: "Vendor not found.", id: "Pemasok tidak ditemukan." },
  "acctPurchases.error.billDateRequired": { en: "Bill date is required.", id: "Tanggal tagihan wajib diisi." },
  "acctPurchases.error.dueDateRequired": { en: "Due date is required.", id: "Tanggal jatuh tempo wajib diisi." },
  "acctPurchases.error.paymentDateRequired": { en: "Payment date is required.", id: "Tanggal pembayaran wajib diisi." },
  "acctPurchases.error.choosePaidFrom": {
    en: "Choose which account this was paid from.",
    id: "Pilih akun yang dipakai untuk membayar.",
  },
  "acctPurchases.error.choosePaidFromPlural": {
    en: "Choose which account these were paid from.",
    id: "Pilih akun yang dipakai untuk membayar tagihan-tagihan ini.",
  },
  "acctPurchases.error.invalidAmount": {
    en: "Enter a valid, positive amount.",
    id: "Masukkan jumlah yang valid dan lebih dari nol.",
  },
  "acctPurchases.error.overRemaining": {
    en: "That's more than the remaining balance of {amount}.",
    id: "Jumlah itu melebihi sisa saldo {amount}.",
  },
  "acctPurchases.error.paidFromNotFound": { en: "Paid-from account not found.", id: "Akun pembayaran tidak ditemukan." },
  "acctPurchases.error.accountNotFound": { en: "Account not found.", id: "Akun tidak ditemukan." },
  "acctPurchases.error.unsupportedCurrency": { en: "Unsupported currency.", id: "Mata uang tidak didukung." },
  "acctPurchases.error.noExchangeRate": {
    en: "No exchange rate on file for {currency} on or before {date} — add one on the Exchange Rates tab first.",
    id: "Belum ada kurs untuk {currency} pada atau sebelum {date} — tambahkan dulu di tab Kurs.",
  },
  "acctPurchases.error.noApAccount": {
    en: 'No "Accounts Payable" account found on your Chart of Accounts (code 2101).',
    id: 'Akun "Utang Usaha" tidak ditemukan di Bagan Akun Anda (kode 2101).',
  },
  "acctPurchases.error.noApAccountShort": {
    en: 'No "Accounts Payable" account found (code 2101).',
    id: 'Akun "Utang Usaha" tidak ditemukan (kode 2101).',
  },
  "acctPurchases.error.noVatInputAccount": {
    en: 'No "VAT Input (PPN Masukan)" account found on your Chart of Accounts (code 1107).',
    id: 'Akun "PPN Masukan" tidak ditemukan di Bagan Akun Anda (kode 1107).',
  },
  "acctPurchases.error.noPph23Account": {
    en: 'No "Income Tax Payable — Art. 23" account found on your Chart of Accounts (code 2105).',
    id: 'Akun "Utang Pajak Penghasilan — Pasal 23" tidak ditemukan di Bagan Akun Anda (kode 2105).',
  },
  "acctPurchases.error.noReimbursementPayableAccount": {
    en: "No reimbursement-payable account found (code 2108).",
    id: "Akun utang penggantian biaya tidak ditemukan (kode 2108).",
  },

  // ---------- Line and line-item validation ----------
  "acctPurchases.line.error.description": { en: "Line {line}: enter a description.", id: "Baris {line}: masukkan deskripsi." },
  "acctPurchases.line.error.claimDescription": {
    en: "Line {line}: enter a description (e.g. what the receipt was for).",
    id: "Baris {line}: masukkan deskripsi (mis. untuk apa struknya).",
  },
  "acctPurchases.line.error.quantity": {
    en: "Line {line}: enter a valid quantity.",
    id: "Baris {line}: masukkan jumlah yang valid.",
  },
  "acctPurchases.line.error.unitPrice": {
    en: "Line {line}: enter a valid unit price.",
    id: "Baris {line}: masukkan harga satuan yang valid.",
  },
  "acctPurchases.line.error.amount": { en: "Line {line}: enter a valid amount.", id: "Baris {line}: masukkan jumlah yang valid." },
  "acctPurchases.line.error.item": { en: "Line {line}: invalid inventory item.", id: "Baris {line}: barang persediaan tidak valid." },
  "acctPurchases.line.error.warehouse": {
    en: "Line {line}: choose a warehouse to receive this item into.",
    id: "Baris {line}: pilih gudang untuk menerima barang ini.",
  },
  "acctPurchases.line.error.expenseAccount": {
    en: "Line {line}: choose an expense account.",
    id: "Baris {line}: pilih akun beban.",
  },
  "acctPurchases.line.error.noLines": { en: "Add at least one line item.", id: "Tambahkan setidaknya satu baris." },
  "acctPurchases.line.error.itemNotFound": {
    en: "One of the selected inventory items wasn't found.",
    id: "Salah satu barang persediaan yang dipilih tidak ditemukan.",
  },

  // ---------- Bills ----------
  "acctPurchases.bill.empty": {
    en: "No bills yet — enter the first one above.",
    id: "Belum ada tagihan — masukkan yang pertama di atas.",
  },
  "acctPurchases.bill.new": { en: "New bill", id: "Tagihan baru" },
  "acctPurchases.bill.enter": { en: "Enter bill", id: "Masukkan tagihan" },
  "acctPurchases.bill.status.Unpaid": { en: "Unpaid", id: "Belum dibayar" },
  "acctPurchases.bill.status.PartiallyPaid": { en: "Partially paid", id: "Dibayar sebagian" },
  "acctPurchases.bill.status.Paid": { en: "Paid", id: "Lunas" },
  "acctPurchases.bill.status.Voided": { en: "Voided", id: "Dibatalkan" },
  "acctPurchases.bill.status.Overdue": { en: "Overdue", id: "Lewat jatuh tempo" },
  "acctPurchases.bill.meta.billed": { en: "Billed {date}", id: "Ditagihkan {date}" },
  "acctPurchases.bill.meta.due": { en: "Due {date}", id: "Jatuh tempo {date}" },
  "acctPurchases.bill.meta.pph23": {
    en: "PPh 23 withheld {withheld} · payable {payable}",
    id: "PPh 23 dipotong {withheld} · dibayarkan {payable}",
  },
  "acctPurchases.bill.pph23Line": {
    en: "PPh 23 withheld (Income Tax Payable — Art. 23)",
    id: "PPh 23 dipotong (Utang Pajak Penghasilan — Pasal 23)",
  },
  "acctPurchases.bill.netPayable": { en: "Net payable to vendor", id: "Jumlah bersih yang dibayarkan ke pemasok" },
  "acctPurchases.bill.paymentsMade": { en: "Payments made", id: "Pembayaran yang dilakukan" },
  "acctPurchases.bill.recordPayment": { en: "Record payment", id: "Catat pembayaran" },
  "acctPurchases.bill.noVendor": {
    en: "Add a vendor above before entering a bill.",
    id: "Tambahkan pemasok di atas sebelum memasukkan tagihan.",
  },
  "acctPurchases.bill.noExpenseAccount": {
    en: "No Expense account found on your Chart of Accounts — add one before entering bills.",
    id: "Akun beban tidak ditemukan di Bagan Akun Anda — tambahkan dulu sebelum memasukkan tagihan.",
  },
  "acctPurchases.bill.rateHint": {
    en: "Defaults to the bill date. Uses the most recent rate on or before this date.",
    id: "Bawaannya mengikuti tanggal tagihan. Memakai kurs terbaru pada atau sebelum tanggal ini.",
  },
  "acctPurchases.bill.memoPlaceholder": { en: "e.g. October internet bill", id: "misalnya Tagihan internet Oktober" },
  "acctPurchases.bill.descriptionPlaceholder": { en: "e.g. Internet service", id: "misalnya Layanan internet" },
  "acctPurchases.bill.pph23Applicable": {
    en: "Subject to PPh 23 withholding (services — withhold from the vendor payment)",
    id: "Tunduk pada pemotongan PPh 23 (jasa — dipotong dari pembayaran pemasok)",
  },
  "acctPurchases.bill.pph23Rate": { en: "Withholding rate (%)", id: "Tarif pemotongan (%)" },
  "acctPurchases.bill.pph23Hint": {
    en: "Standard rate is 2% of the subtotal — enter the rate as a whole percent (e.g. 2 for 2%).",
    id: "Tarif standar adalah 2% dari subtotal — masukkan tarif dalam persen bulat (mis. 2 untuk 2%).",
  },
  "acctPurchases.bill.success.entered": { en: "Bill entered.", id: "Tagihan berhasil dimasukkan." },
  "acctPurchases.bill.success.paymentRecorded": {
    en: "Payment recorded.",
    id: "Pembayaran berhasil dicatat.",
  },
  "acctPurchases.bill.success.voided": { en: "Bill voided.", id: "Tagihan berhasil dibatalkan." },
  "acctPurchases.bill.error.createFailed": { en: "Could not create this bill.", id: "Tagihan tidak dapat dibuat." },
  "acctPurchases.bill.error.billNotFound": { en: "Bill not found.", id: "Tagihan tidak ditemukan." },
  "acctPurchases.bill.error.voided": { en: "This bill was voided.", id: "Tagihan ini sudah dibatalkan." },
  "acctPurchases.bill.error.fullyPaid": { en: "This bill is already fully paid.", id: "Tagihan ini sudah lunas." },
  "acctPurchases.bill.error.paymentFailed": {
    en: "Could not record this payment.",
    id: "Pembayaran tidak dapat dicatat.",
  },
  "acctPurchases.bill.error.voidForbidden": {
    en: "Forbidden: voiding a bill requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: membatalkan tagihan memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctPurchases.bill.error.alreadyVoided": {
    en: "This bill is already voided.",
    id: "Tagihan ini sudah dibatalkan.",
  },
  "acctPurchases.bill.error.paymentsExist": {
    en: "This bill has payments recorded — void those first.",
    id: "Tagihan ini memiliki pembayaran tercatat — batalkan pembayaran tersebut terlebih dahulu.",
  },
  "acctPurchases.bill.error.voidFailed": { en: "Could not void this bill.", id: "Tagihan tidak dapat dibatalkan." },

  // ---------- Batch bill payments ----------
  "acctPurchases.batch.heading": { en: "Pay multiple bills at once", id: "Bayar beberapa tagihan sekaligus" },
  "acctPurchases.batch.pay.one": { en: "Pay 1 bill", id: "Bayar 1 tagihan" },
  "acctPurchases.batch.pay.other": { en: "Pay {count} bills", id: "Bayar {count} tagihan" },
  "acctPurchases.batch.payWithTotal.one": { en: "Pay 1 bill — {amount}", id: "Bayar 1 tagihan — {amount}" },
  "acctPurchases.batch.payWithTotal.other": { en: "Pay {count} bills — {amount}", id: "Bayar {count} tagihan — {amount}" },
  "acctPurchases.batch.success.one": { en: "Paid 1 bill, {amount} total.", id: "1 tagihan dibayar, total {amount}." },
  "acctPurchases.batch.success.other": { en: "Paid {count} bills, {amount} total.", id: "{count} tagihan dibayar, total {amount}." },
  "acctPurchases.batch.error.forbidden": {
    en: "Forbidden: batch bill payments require the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: pembayaran tagihan massal memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctPurchases.batch.error.noSelection": {
    en: "Select at least one bill to pay.",
    id: "Pilih setidaknya satu tagihan untuk dibayar.",
  },
  "acctPurchases.batch.error.billsNotFound": {
    en: "One or more selected bills weren't found.",
    id: "Satu atau lebih tagihan yang dipilih tidak ditemukan.",
  },
  "acctPurchases.batch.error.isVoided": {
    en: "{billNumber} is voided — deselect it.",
    id: "{billNumber} sudah dibatalkan — hapus pilihannya.",
  },
  "acctPurchases.batch.error.isPaid": {
    en: "{billNumber} is already fully paid — deselect it.",
    id: "{billNumber} sudah lunas — hapus pilihannya.",
  },
  "acctPurchases.batch.error.nothingToPay": {
    en: "{billNumber} has nothing left to pay — deselect it.",
    id: "{billNumber} tidak memiliki sisa untuk dibayar — hapus pilihannya.",
  },
  "acctPurchases.batch.error.failed": {
    en: "Could not record this batch payment.",
    id: "Pembayaran massal tidak dapat dicatat.",
  },

  // ---------- Purchase orders ----------
  "acctPurchases.po.empty": {
    en: "No purchase orders yet — create the first one above.",
    id: "Belum ada pesanan pembelian — buat yang pertama di atas.",
  },
  "acctPurchases.po.new": { en: "New purchase order", id: "Pesanan pembelian baru" },
  "acctPurchases.po.save": { en: "Save purchase order", id: "Simpan pesanan pembelian" },
  "acctPurchases.po.convert": { en: "Convert to bill", id: "Konversi ke tagihan" },
  "acctPurchases.po.status.Draft": { en: "Draft", id: "Draf" },
  "acctPurchases.po.status.Sent": { en: "Sent", id: "Terkirim" },
  "acctPurchases.po.status.ConvertedToBill": { en: "Converted to bill", id: "Dikonversi ke tagihan" },
  "acctPurchases.po.status.Voided": { en: "Voided", id: "Dibatalkan" },
  "acctPurchases.po.meta.issued": { en: "Issued {date}", id: "Diterbitkan {date}" },
  "acctPurchases.po.meta.expected": { en: "Expected {date}", id: "Perkiraan {date}" },
  "acctPurchases.po.meta.converted": { en: "Converted to {number}", id: "Dikonversi ke {number}" },
  "acctPurchases.po.noVendor": {
    en: "Add a vendor on the Bills tab before creating a purchase order.",
    id: "Tambahkan pemasok di tab Tagihan sebelum membuat pesanan pembelian.",
  },
  "acctPurchases.po.issueDate": { en: "Issue date", id: "Tanggal terbit" },
  "acctPurchases.po.expectedDate": { en: "Expected date (optional)", id: "Tanggal perkiraan (opsional)" },
  "acctPurchases.po.memoPlaceholder": { en: "e.g. Q4 stock replenishment", id: "misalnya Pengisian stok Q4" },
  "acctPurchases.po.action.sent": { en: "sent", id: "dikirim" },
  "acctPurchases.po.action.voided": { en: "voided", id: "dibatalkan" },
  "acctPurchases.po.error.issueDateRequired": { en: "Issue date is required.", id: "Tanggal terbit wajib diisi." },
  "acctPurchases.po.error.notFound": { en: "Purchase order not found.", id: "Pesanan pembelian tidak ditemukan." },
  "acctPurchases.po.error.transition": {
    en: "This purchase order is {status} — it can't be {action}.",
    id: "Pesanan pembelian ini berstatus {status} — tidak dapat {action}.",
  },
  "acctPurchases.po.error.createFailed": {
    en: "Could not create this purchase order.",
    id: "Pesanan pembelian tidak dapat dibuat.",
  },
  "acctPurchases.po.error.updateFailed": {
    en: "Could not update this purchase order.",
    id: "Pesanan pembelian tidak dapat diperbarui.",
  },
  "acctPurchases.po.error.voidForbidden": {
    en: "Forbidden: voiding a purchase order requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: membatalkan pesanan pembelian memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctPurchases.po.error.convertForbidden": {
    en: "Forbidden: converting a purchase order to a bill requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: mengonversi pesanan pembelian menjadi tagihan memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctPurchases.po.error.notConvertible": {
    en: "This purchase order can't be converted.",
    id: "Pesanan pembelian ini tidak dapat dikonversi.",
  },
  "acctPurchases.po.error.hasNoLines": {
    en: "This purchase order has no line items.",
    id: "Pesanan pembelian ini tidak memiliki baris.",
  },
  "acctPurchases.po.error.convertFailed": {
    en: "Could not convert this purchase order.",
    id: "Pesanan pembelian tidak dapat dikonversi.",
  },
  "acctPurchases.po.success.created": { en: "Purchase order created.", id: "Pesanan pembelian berhasil dibuat." },
  "acctPurchases.po.success.sent": { en: "Purchase order sent.", id: "Pesanan pembelian berhasil dikirim." },
  "acctPurchases.po.success.voided": { en: "Purchase order voided.", id: "Pesanan pembelian berhasil dibatalkan." },
  "acctPurchases.po.success.converted": {
    en: "Purchase order converted to bill.",
    id: "Pesanan pembelian berhasil dikonversi ke tagihan.",
  },

  // ---------- Expense claims ----------
  "acctPurchases.claim.empty": { en: "No expense claims yet.", id: "Belum ada klaim biaya." },
  "acctPurchases.claim.new": { en: "New expense claim", id: "Klaim biaya baru" },
  "acctPurchases.claim.submit": { en: "Submit claim", id: "Ajukan klaim" },
  "acctPurchases.claim.noEmployee": {
    en: "Add an employee on the Payroll tab before submitting a claim.",
    id: "Tambahkan karyawan di tab Gaji sebelum mengajukan klaim.",
  },
  "acctPurchases.claim.memoPlaceholder": {
    en: "e.g. Client visit — Surabaya trip",
    id: "misalnya Kunjungan klien — perjalanan Surabaya",
  },
  "acctPurchases.claim.descriptionHeader": {
    en: "Description (what the receipt was for)",
    id: "Deskripsi (untuk apa struknya)",
  },
  "acctPurchases.claim.descriptionPlaceholder": { en: "e.g. Taxi receipt", id: "misalnya Struk taksi" },
  "acctPurchases.claim.status.Submitted": { en: "Submitted", id: "Diajukan" },
  "acctPurchases.claim.status.Approved": { en: "Approved", id: "Disetujui" },
  "acctPurchases.claim.status.Rejected": { en: "Rejected", id: "Ditolak" },
  "acctPurchases.claim.status.PartiallyReimbursed": { en: "Partially reimbursed", id: "Diganti sebagian" },
  "acctPurchases.claim.status.Reimbursed": { en: "Reimbursed", id: "Sudah diganti" },
  "acctPurchases.claim.status.Voided": { en: "Voided", id: "Dibatalkan" },
  "acctPurchases.claim.approve": { en: "Approve", id: "Setujui" },
  "acctPurchases.claim.reject": { en: "Reject", id: "Tolak" },
  "acctPurchases.claim.reimburse": { en: "Reimburse", id: "Bayar penggantian" },
  "acctPurchases.claim.error.chooseEmployee": { en: "Choose an employee.", id: "Pilih karyawan." },
  "acctPurchases.claim.error.claimDateRequired": { en: "Claim date is required.", id: "Tanggal klaim wajib diisi." },
  "acctPurchases.claim.error.employeeNotFound": { en: "Employee not found.", id: "Karyawan tidak ditemukan." },
  "acctPurchases.claim.error.createFailed": { en: "Could not submit this claim.", id: "Klaim tidak dapat diajukan." },
  "acctPurchases.claim.error.notFound": { en: "Claim not found.", id: "Klaim tidak ditemukan." },
  "acctPurchases.claim.error.status": { en: "This claim is {status}.", id: "Klaim ini berstatus {status}." },
  "acctPurchases.claim.error.noLines": { en: "This claim has no line items.", id: "Klaim ini tidak memiliki baris." },
  "acctPurchases.claim.error.approveForbidden": {
    en: "Forbidden: approving an expense claim requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: menyetujui klaim biaya memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctPurchases.claim.error.approveFailed": { en: "Could not approve this claim.", id: "Klaim tidak dapat disetujui." },
  "acctPurchases.claim.error.rejectForbidden": {
    en: "Forbidden: rejecting an expense claim requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: menolak klaim biaya memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctPurchases.claim.error.rejectFailed": { en: "Could not reject this claim.", id: "Klaim tidak dapat ditolak." },
  "acctPurchases.claim.error.reimburseForbidden": {
    en: "Forbidden: reimbursing an expense claim requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: membayar penggantian biaya klaim memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctPurchases.claim.error.notApproved": {
    en: "This claim is {status} — approve it first.",
    id: "Klaim ini berstatus {status} — setujui terlebih dahulu.",
  },
  "acctPurchases.claim.error.reimburseFailed": {
    en: "Could not record this reimbursement.",
    id: "Penggantian biaya tidak dapat dicatat.",
  },
  "acctPurchases.claim.error.voidForbidden": {
    en: "Forbidden: voiding an expense claim requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: membatalkan klaim biaya memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctPurchases.claim.error.alreadyVoided": { en: "This claim is already voided.", id: "Klaim ini sudah dibatalkan." },
  "acctPurchases.claim.error.reimbursementsExist": {
    en: "This claim has reimbursements recorded — void isn't supported once payment has started.",
    id: "Klaim ini memiliki penggantian biaya tercatat — pembatalan tidak didukung setelah pembayaran dimulai.",
  },
  "acctPurchases.claim.error.voidFailed": { en: "Could not void this claim.", id: "Klaim tidak dapat dibatalkan." },
  "acctPurchases.claim.success.submitted": { en: "Expense claim submitted.", id: "Klaim biaya berhasil diajukan." },
  "acctPurchases.claim.success.approved": { en: "Expense claim approved.", id: "Klaim biaya berhasil disetujui." },
  "acctPurchases.claim.success.rejected": { en: "Expense claim rejected.", id: "Klaim biaya berhasil ditolak." },
  "acctPurchases.claim.success.reimbursed": {
    en: "Reimbursement recorded.",
    id: "Penggantian biaya berhasil dicatat.",
  },
  "acctPurchases.claim.success.voided": { en: "Expense claim voided.", id: "Klaim biaya berhasil dibatalkan." },
};
