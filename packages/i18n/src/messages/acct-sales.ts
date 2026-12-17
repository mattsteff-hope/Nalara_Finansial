import type { Dict } from "../types";

/** New ERP localization keys in this namespace (see LOCALIZATION.md). */
export const acctSales: Dict = {
  // ---------- Shared action messages ----------
  "acctSales.error.notAuthorized": {
    en: "You don't have permission to do this.",
    id: "Anda tidak memiliki izin untuk melakukan ini.",
  },
  "acctSales.error.companyNotLinked": {
    en: "Your account isn't linked to a company.",
    id: "Akun Anda belum tertaut ke perusahaan.",
  },
  "acctSales.error.readOnly": {
    en: "Your role is read-only in Accounting — ask a Client Admin, Accountant, or Bookkeeper to make this change.",
    id: "Peran Anda hanya dapat membaca di Akuntansi — minta Admin Klien, Akuntan, atau Juru Buku untuk melakukan perubahan ini.",
  },
  "acctSales.error.invalidRequest": { en: "Invalid request.", id: "Permintaan tidak valid." },
  "acctSales.error.chooseCustomer": { en: "Choose a customer.", id: "Pilih pelanggan." },
  "acctSales.error.issueDateRequired": { en: "Issue date is required.", id: "Tanggal terbit wajib diisi." },
  "acctSales.error.dueDateRequired": { en: "Due date is required.", id: "Tanggal jatuh tempo wajib diisi." },
  "acctSales.error.paymentDateRequired": { en: "Payment date is required.", id: "Tanggal pembayaran wajib diisi." },
  "acctSales.error.dateRequired": { en: "Date is required.", id: "Tanggal wajib diisi." },
  "acctSales.error.invalidAmount": {
    en: "Enter a valid, positive amount.",
    id: "Masukkan jumlah yang valid dan lebih dari nol.",
  },
  "acctSales.error.customerNotFound": { en: "Customer not found.", id: "Pelanggan tidak ditemukan." },
  "acctSales.error.invoiceNotFound": { en: "Invoice not found.", id: "Faktur tidak ditemukan." },
  "acctSales.error.quoteNotFound": { en: "Quote not found.", id: "Penawaran tidak ditemukan." },
  "acctSales.error.creditNoteNotFound": { en: "Credit note not found.", id: "Nota kredit tidak ditemukan." },
  "acctSales.error.accountNotFound": { en: "Account not found.", id: "Akun tidak ditemukan." },
  "acctSales.error.depositAccountNotFound": { en: "Deposit account not found.", id: "Akun setoran tidak ditemukan." },
  "acctSales.error.documentNotFound": { en: "That document couldn't be found.", id: "Dokumen itu tidak dapat ditemukan." },
  "acctSales.error.unknownDocumentType": { en: "Unknown document type.", id: "Jenis dokumen tidak dikenal." },
  "acctSales.error.unknownDocument": { en: "Unknown document.", id: "Dokumen tidak dikenal." },
  "acctSales.error.noLines": { en: "Add at least one line item.", id: "Tambahkan setidaknya satu baris." },
  "acctSales.error.unsupportedCurrency": { en: "Unsupported currency.", id: "Mata uang tidak didukung." },
  "acctSales.error.exchangeRateMissing": {
    en: "No exchange rate on file for {currency} on or before {date} — add one on the Exchange Rates tab first.",
    id: "Belum ada kurs untuk {currency} pada atau sebelum {date} — tambahkan dulu di tab Kurs.",
  },
  "acctSales.error.noVatOutputAccount": {
    en: 'No "VAT Output (PPN Keluaran)" account found on your Chart of Accounts (code 2103).',
    id: 'Akun "PPN Keluaran" tidak ditemukan di Bagan Akun Anda (kode 2103).',
  },
  "acctSales.error.noArAccount": {
    en: 'No "Accounts Receivable" account found on your Chart of Accounts (code 1103).',
    id: 'Akun "Piutang Usaha" tidak ditemukan di Bagan Akun Anda (kode 1103).',
  },
  "acctSales.error.noArAccountShort": {
    en: 'No "Accounts Receivable" account found (code 1103).',
    id: 'Akun "Piutang Usaha" tidak ditemukan (kode 1103).',
  },
  "acctSales.error.inventoryItemNotFound": {
    en: "Inventory item not found.",
    id: "Barang persediaan tidak ditemukan.",
  },
  "acctSales.error.insufficientStock": {
    en: "Not enough stock for {sku} ({onHand} on hand, {requested} requested).",
    id: "Stok {sku} tidak cukup (tersedia {onHand}, diminta {requested}).",
  },
  "acctSales.error.chooseDepositAccount": {
    en: "Choose which account this was deposited into.",
    id: "Pilih akun tujuan setoran.",
  },

  // ---------- Line item validation ----------
  "acctSales.line.description": { en: "Line {line}: enter a description.", id: "Baris {line}: masukkan deskripsi." },
  "acctSales.line.quantity": {
    en: "Line {line}: enter a valid quantity.",
    id: "Baris {line}: masukkan jumlah yang valid.",
  },
  "acctSales.line.unitPrice": {
    en: "Line {line}: enter a valid unit price.",
    id: "Baris {line}: masukkan harga satuan yang valid.",
  },
  "acctSales.line.revenueAccount": {
    en: "Line {line}: choose a revenue account.",
    id: "Baris {line}: pilih akun pendapatan.",
  },
  "acctSales.line.invalidItem": {
    en: "Line {line}: invalid inventory item.",
    id: "Baris {line}: barang persediaan tidak valid.",
  },
  "acctSales.line.chooseWarehouse": {
    en: "Line {line}: choose a warehouse to sell this item from.",
    id: "Baris {line}: pilih gudang untuk menjual barang ini.",
  },

  // ---------- Shared form fields and placeholders ----------
  "acctSales.field.customer": { en: "Customer", id: "Pelanggan" },
  "acctSales.field.issueDate": { en: "Issue date", id: "Tanggal terbit" },
  "acctSales.field.dueDate": { en: "Due date", id: "Tanggal jatuh tempo" },
  "acctSales.field.expiryDate": { en: "Expiry date (optional)", id: "Tanggal kedaluwarsa (opsional)" },
  "acctSales.field.currency": { en: "Currency", id: "Mata uang" },
  "acctSales.field.rateDate": { en: "Exchange rate date", id: "Tanggal kurs" },
  "acctSales.field.memoOptional": { en: "Memo (optional)", id: "Memo (opsional)" },
  "acctSales.field.description": { en: "Description", id: "Deskripsi" },
  "acctSales.field.qty": { en: "Qty", id: "Jumlah" },
  "acctSales.field.unitPrice": { en: "Unit price", id: "Harga satuan" },
  "acctSales.field.revenueAccount": { en: "Revenue account", id: "Akun pendapatan" },
  "acctSales.field.ppnRate": { en: "PPN rate (%)", id: "Tarif PPN (%)" },
  "acctSales.ppn.include": { en: "Include PPN (VAT Output)", id: "Sertakan PPN (PPN Keluaran)" },
  "acctSales.field.amountUpTo": { en: "Amount (up to {amount})", id: "Jumlah (maks. {amount})" },
  "acctSales.field.depositTo": { en: "Deposit to", id: "Setor ke" },
  "acctSales.field.relatedInvoice": { en: "Related invoice (optional)", id: "Faktur terkait (opsional)" },
  "acctSales.field.applyToInvoice": { en: "Apply to invoice", id: "Terapkan ke faktur" },
  "acctSales.field.refundFrom": { en: "Refund from", id: "Kembalikan dari" },
  "acctSales.field.invoiceIssueDate": { en: "Invoice issue date", id: "Tanggal terbit faktur" },
  "acctSales.field.name": { en: "Name", id: "Nama" },
  "acctSales.field.email": { en: "Email", id: "Email" },
  "acctSales.field.phone": { en: "Phone", id: "Telepon" },
  "acctSales.field.notes": { en: "Notes", id: "Catatan" },
  "acctSales.placeholder.chooseCustomer": { en: "Choose customer…", id: "Pilih pelanggan…" },
  "acctSales.placeholder.item": { en: "Item…", id: "Barang…" },
  "acctSales.placeholder.warehouse": { en: "Warehouse…", id: "Gudang…" },
  "acctSales.placeholder.choose": { en: "Choose…", id: "Pilih…" },
  "acctSales.placeholder.optional": { en: "Optional", id: "Opsional" },
  "acctSales.placeholder.invoiceMemo": { en: "e.g. October retainer", id: "misalnya Jasa bulanan Oktober" },
  "acctSales.placeholder.invoiceLine": {
    en: "e.g. Consulting services",
    id: "misalnya Jasa konsultasi",
  },
  "acctSales.placeholder.quoteMemo": {
    en: "e.g. Website redesign proposal",
    id: "misalnya Proposal desain ulang situs web",
  },
  "acctSales.placeholder.quoteLine": { en: "e.g. Design services", id: "misalnya Jasa desain" },
  "acctSales.placeholder.creditNoteMemo": { en: "e.g. Returned goods", id: "misalnya Barang dikembalikan" },
  "acctSales.placeholder.rateDateHint": {
    en: "Defaults to the issue date. Uses the most recent rate on or before this date.",
    id: "Bawaan mengikuti tanggal terbit. Memakai kurs terbaru pada atau sebelum tanggal ini.",
  },
  "acctSales.placeholder.npwp": { en: "99.999.999.9-999.999", id: "99.999.999.9-999.999" },
  "acctSales.placeholder.nik": { en: "16-digit national ID", id: "NIK 16 digit" },
  "acctSales.customers.empty": {
    en: "No customers yet — add one above.",
    id: "Belum ada pelanggan — tambahkan satu di atas.",
  },
  "acctSales.customers.title": { en: "Customers", id: "Pelanggan" },

  // ---------- Invoices ----------
  "acctSales.invoice.title": { en: "New invoice", id: "Faktur baru" },
  "acctSales.invoice.submit": { en: "Issue invoice", id: "Terbitkan faktur" },
  "acctSales.invoice.empty": {
    en: "No invoices yet — issue the first one above.",
    id: "Belum ada faktur — terbitkan yang pertama di atas.",
  },
  "acctSales.invoice.noCustomer": {
    en: "Add a customer above before issuing an invoice.",
    id: "Tambahkan pelanggan di atas sebelum menerbitkan faktur.",
  },
  "acctSales.invoice.noRevenueAccount": {
    en: "No Revenue account found on your Chart of Accounts — add one before issuing invoices.",
    id: "Akun pendapatan tidak ditemukan di Bagan Akun Anda — tambahkan dulu sebelum menerbitkan faktur.",
  },
  "acctSales.invoice.issuedOn": { en: "Issued {date}", id: "Diterbitkan {date}" },
  "acctSales.invoice.dueOn": { en: "Due {date}", id: "Jatuh tempo {date}" },
  "acctSales.invoice.remaining": { en: "{amount} remaining", id: "Sisa {amount}" },
  "acctSales.invoice.paymentsReceived": { en: "Payments received", id: "Pembayaran diterima" },
  "acctSales.invoice.paymentLine": {
    en: "{date} · {amount} to {account}",
    id: "{date} · {amount} ke {account}",
  },
  "acctSales.invoice.pay": { en: "Record payment", id: "Catat pembayaran" },
  "acctSales.invoice.void": { en: "Void", id: "Batalkan" },
  "acctSales.invoice.sellsInventory": { en: "Sells inventory item", id: "Jual barang persediaan" },
  "acctSales.invoice.status.Unpaid": { en: "Unpaid", id: "Belum dibayar" },
  "acctSales.invoice.status.PartiallyPaid": { en: "Partially paid", id: "Dibayar sebagian" },
  "acctSales.invoice.status.Paid": { en: "Paid", id: "Lunas" },
  "acctSales.invoice.status.Voided": { en: "Voided", id: "Dibatalkan" },
  "acctSales.invoice.status.Overdue": { en: "Overdue", id: "Lewat jatuh tempo" },
  "acctSales.invoice.error.create": { en: "Could not create this invoice.", id: "Faktur tidak dapat dibuat." },
  "acctSales.invoice.error.recordPayment": {
    en: "Could not record this payment.",
    id: "Pembayaran tidak dapat dicatat.",
  },
  "acctSales.invoice.error.void": { en: "Could not void this invoice.", id: "Faktur tidak dapat dibatalkan." },
  "acctSales.invoice.error.voided": { en: "This invoice was voided.", id: "Faktur ini sudah dibatalkan." },
  "acctSales.invoice.error.fullyPaid": {
    en: "This invoice is already fully paid.",
    id: "Faktur ini sudah lunas.",
  },
  "acctSales.invoice.error.amountExceedsRemaining": {
    en: "That's more than the remaining balance of {amount}.",
    id: "Jumlah itu melebihi sisa saldo {amount}.",
  },
  "acctSales.invoice.error.alreadyVoided": {
    en: "This invoice is already voided.",
    id: "Faktur ini sudah dibatalkan.",
  },
  "acctSales.invoice.error.hasPayments": {
    en: "This invoice has payments or an allocated credit note recorded — void/unallocate those first.",
    id: "Faktur ini memiliki pembayaran atau alokasi nota kredit — batalkan atau lepaskan alokasinya terlebih dahulu.",
  },
  "acctSales.invoice.error.forbiddenVoid": {
    en: "Forbidden: voiding an invoice requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: membatalkan faktur memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctSales.invoice.success.created": { en: "Invoice issued.", id: "Faktur berhasil diterbitkan." },
  "acctSales.invoice.success.paymentRecorded": {
    en: "Payment recorded.",
    id: "Pembayaran berhasil dicatat.",
  },
  "acctSales.invoice.success.voided": { en: "Invoice voided.", id: "Faktur berhasil dibatalkan." },

  // ---------- Quotes ----------
  "acctSales.quote.title": { en: "New quote", id: "Penawaran baru" },
  "acctSales.quote.submit": { en: "Save quote", id: "Simpan penawaran" },
  "acctSales.quote.empty": {
    en: "No quotes yet — create the first one above.",
    id: "Belum ada penawaran — buat yang pertama di atas.",
  },
  "acctSales.quote.noCustomer": {
    en: "Add a customer above before creating a quote.",
    id: "Tambahkan pelanggan di atas sebelum membuat penawaran.",
  },
  "acctSales.quote.noRevenueAccount": {
    en: "No Revenue account found on your Chart of Accounts — add one before creating quotes.",
    id: "Akun pendapatan tidak ditemukan di Bagan Akun Anda — tambahkan dulu sebelum membuat penawaran.",
  },
  "acctSales.quote.issuedOn": { en: "Issued {date}", id: "Diterbitkan {date}" },
  "acctSales.quote.expiresOn": { en: "Expires {date}", id: "Kedaluwarsa {date}" },
  "acctSales.quote.convertedTo": { en: "Converted to {number}", id: "Dikonversi ke {number}" },
  "acctSales.quote.send": { en: "Send", id: "Kirim" },
  "acctSales.quote.accept": { en: "Accept", id: "Terima" },
  "acctSales.quote.decline": { en: "Decline", id: "Tolak" },
  "acctSales.quote.void": { en: "Void", id: "Batalkan" },
  "acctSales.quote.convert": { en: "Convert to invoice", id: "Konversi ke faktur" },
  "acctSales.quote.sellsInventory": { en: "Sells inventory item", id: "Jual barang persediaan" },
  "acctSales.quote.status.Draft": { en: "Draft", id: "Draf" },
  "acctSales.quote.status.Sent": { en: "Sent", id: "Terkirim" },
  "acctSales.quote.status.Accepted": { en: "Accepted", id: "Diterima" },
  "acctSales.quote.status.Declined": { en: "Declined", id: "Ditolak" },
  "acctSales.quote.status.ConvertedToInvoice": { en: "Converted to invoice", id: "Dikonversi ke faktur" },
  "acctSales.quote.status.Voided": { en: "Voided", id: "Dibatalkan" },
  "acctSales.quote.action.sent": { en: "sent", id: "dikirim" },
  "acctSales.quote.action.accepted": { en: "accepted", id: "diterima" },
  "acctSales.quote.action.declined": { en: "declined", id: "ditolak" },
  "acctSales.quote.action.voided": { en: "voided", id: "dibatalkan" },
  "acctSales.quote.error.create": { en: "Could not create this quote.", id: "Penawaran tidak dapat dibuat." },
  "acctSales.quote.error.transition": {
    en: "This quote is {status} — it can't be {action}.",
    id: "Penawaran ini berstatus {status} — tidak dapat {action}.",
  },
  "acctSales.quote.error.forbiddenVoid": {
    en: "Forbidden: voiding a quote requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: membatalkan penawaran memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctSales.quote.error.forbiddenConvert": {
    en: "Forbidden: converting a quote to an invoice requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: mengonversi penawaran menjadi faktur memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctSales.quote.error.onlyAccepted": {
    en: "Only an Accepted quote can be converted to an invoice.",
    id: "Hanya penawaran berstatus Diterima yang dapat dikonversi menjadi faktur.",
  },
  "acctSales.quote.error.noLines": { en: "This quote has no line items.", id: "Penawaran ini tidak memiliki baris." },
  "acctSales.quote.error.convert": { en: "Could not convert this quote.", id: "Penawaran tidak dapat dikonversi." },
  "acctSales.quote.success.created": { en: "Quote created.", id: "Penawaran berhasil dibuat." },
  "acctSales.quote.success.sent": { en: "Quote sent.", id: "Penawaran berhasil dikirim." },
  "acctSales.quote.success.accepted": { en: "Quote accepted.", id: "Penawaran berhasil diterima." },
  "acctSales.quote.success.declined": { en: "Quote declined.", id: "Penawaran berhasil ditolak." },
  "acctSales.quote.success.voided": { en: "Quote voided.", id: "Penawaran berhasil dibatalkan." },
  "acctSales.quote.success.converted": {
    en: "Quote converted to invoice.",
    id: "Penawaran berhasil dikonversi menjadi faktur.",
  },

  // ---------- Credit notes ----------
  "acctSales.creditNote.title": { en: "New credit note", id: "Nota kredit baru" },
  "acctSales.creditNote.submit": { en: "Issue credit note", id: "Terbitkan nota kredit" },
  "acctSales.creditNote.empty": { en: "No credit notes yet.", id: "Belum ada nota kredit." },
  "acctSales.creditNote.noCustomer": {
    en: "Add a customer on the Invoices tab first.",
    id: "Tambahkan pelanggan di tab Faktur terlebih dahulu.",
  },
  "acctSales.creditNote.noRevenueAccount": {
    en: "No Revenue account found on your Chart of Accounts.",
    id: "Akun pendapatan tidak ditemukan di Bagan Akun Anda.",
  },
  "acctSales.creditNote.none": { en: "None", id: "Tidak ada" },
  "acctSales.creditNote.issuedOn": { en: "Issued {date}", id: "Diterbitkan {date}" },
  "acctSales.creditNote.re": { en: "Re: {number}", id: "Terkait: {number}" },
  "acctSales.creditNote.allocatedTo": {
    en: "{date} · {amount} allocated to {invoice}",
    id: "{date} · {amount} dialokasikan ke {invoice}",
  },
  "acctSales.creditNote.refundedFrom": {
    en: "{date} · {amount} refunded from {account}",
    id: "{date} · {amount} dikembalikan dari {account}",
  },
  "acctSales.creditNote.void": { en: "Void", id: "Batalkan" },
  "acctSales.creditNote.allocate": { en: "Allocate", id: "Alokasikan" },
  "acctSales.creditNote.refundCash": { en: "Refund cash", id: "Kembalikan tunai" },
  "acctSales.creditNote.status.Open": { en: "Open", id: "Terbuka" },
  "acctSales.creditNote.status.Closed": { en: "Closed", id: "Ditutup" },
  "acctSales.creditNote.status.Voided": { en: "Voided", id: "Dibatalkan" },
  "acctSales.creditNote.error.create": {
    en: "Could not create this credit note.",
    id: "Nota kredit tidak dapat dibuat.",
  },
  "acctSales.creditNote.error.status": { en: "This credit note is {status}.", id: "Nota kredit ini berstatus {status}." },
  "acctSales.creditNote.error.invalidRelatedInvoice": {
    en: "Invalid related invoice.",
    id: "Faktur terkait tidak valid.",
  },
  "acctSales.creditNote.error.invoiceOtherCustomer": {
    en: "That invoice doesn't belong to this customer.",
    id: "Faktur itu bukan milik pelanggan ini.",
  },
  "acctSales.creditNote.error.invoiceBelongsToOther": {
    en: "This invoice belongs to a different customer.",
    id: "Faktur ini milik pelanggan lain.",
  },
  "acctSales.creditNote.error.invoiceStatus": {
    en: "This invoice is already {status}.",
    id: "Faktur ini sudah berstatus {status}.",
  },
  "acctSales.creditNote.error.creditRemaining": {
    en: "That's more than the credit note's remaining balance of {amount}.",
    id: "Jumlah itu melebihi sisa saldo nota kredit {amount}.",
  },
  "acctSales.creditNote.error.invoiceRemaining": {
    en: "That's more than the invoice's remaining balance of {amount}.",
    id: "Jumlah itu melebihi sisa saldo faktur {amount}.",
  },
  "acctSales.creditNote.error.allocate": {
    en: "Could not allocate this credit note.",
    id: "Nota kredit tidak dapat dialokasikan.",
  },
  "acctSales.creditNote.error.refund": {
    en: "Could not refund this credit note.",
    id: "Nota kredit tidak dapat dikembalikan dananya.",
  },
  "acctSales.creditNote.error.void": { en: "Could not void this credit note.", id: "Nota kredit tidak dapat dibatalkan." },
  "acctSales.creditNote.error.forbiddenRefund": {
    en: "Forbidden: refunding a credit note requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: mengembalikan dana nota kredit memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctSales.creditNote.error.forbiddenVoid": {
    en: "Forbidden: voiding a credit note requires the Accountant or Client Admin role (your role is {role}).",
    id: "Tidak diizinkan: membatalkan nota kredit memerlukan peran Akuntan atau Admin Klien (peran Anda: {role}).",
  },
  "acctSales.creditNote.error.chooseRefundAccount": {
    en: "Choose which account this was refunded from.",
    id: "Pilih akun sumber pengembalian dana.",
  },
  "acctSales.creditNote.error.alreadyVoided": {
    en: "This credit note is already voided.",
    id: "Nota kredit ini sudah dibatalkan.",
  },
  "acctSales.creditNote.error.partiallyUsed": {
    en: "This credit note has been partially or fully allocated/refunded — unallocate that first.",
    id: "Nota kredit ini sudah dialokasikan atau dikembalikan sebagian/seluruhnya — lepaskan alokasinya terlebih dahulu.",
  },
  "acctSales.creditNote.success.created": { en: "Credit note issued.", id: "Nota kredit berhasil diterbitkan." },
  "acctSales.creditNote.success.allocated": { en: "Credit note allocated.", id: "Nota kredit berhasil dialokasikan." },
  "acctSales.creditNote.success.refunded": { en: "Refund recorded.", id: "Pengembalian dana berhasil dicatat." },
  "acctSales.creditNote.success.voided": { en: "Credit note voided.", id: "Nota kredit berhasil dibatalkan." },

  // ---------- Customers and vendors ----------
  "acctSales.contact.add": { en: "Add", id: "Tambah" },
  "acctSales.contact.npwpLabel": { en: "NPWP (optional — for e-Faktur)", id: "NPWP (opsional — untuk e-Faktur)" },
  "acctSales.contact.nikLabel": { en: "NIK (if no NPWP)", id: "NIK (jika tidak ada NPWP)" },
  "acctSales.contact.error.nameRequired": { en: "Name is required.", id: "Nama wajib diisi." },
  "acctSales.contact.error.invalid": {
    en: "Check the contact details and try again.",
    id: "Periksa kembali data kontak dan coba lagi.",
  },
  "acctSales.contact.error.vendorNotFound": { en: "Vendor not found.", id: "Pemasok tidak ditemukan." },
  "acctSales.contact.success.customerAdded": { en: "Customer added.", id: "Pelanggan berhasil ditambahkan." },
  "acctSales.contact.success.vendorAdded": { en: "Vendor added.", id: "Pemasok berhasil ditambahkan." },

  // ---------- Attachments ----------
  "acctSales.attachments.title": { en: "Attachments", id: "Lampiran" },
  "acctSales.attachments.attachFile": { en: "+ Attach file", id: "+ Lampirkan berkas" },
  "acctSales.attachments.loading": { en: "Loading…", id: "Memuat…" },
  "acctSales.attachments.empty": {
    en: "No files attached yet — receipts, signed copies, or supporting documents.",
    id: "Belum ada berkas terlampir — kuitansi, salinan bertanda tangan, atau dokumen pendukung.",
  },
  "acctSales.attachments.remove": { en: "Remove", id: "Hapus" },
  "acctSales.attachments.uploadedBy": {
    en: "{fileName} — uploaded by {name}",
    id: "{fileName} — diunggah oleh {name}",
  },
  "acctSales.attachments.error.load": { en: "Couldn't load attachments.", id: "Lampiran tidak dapat dimuat." },
  "acctSales.attachments.error.upload": { en: "Couldn't upload that file.", id: "Berkas itu tidak dapat diunggah." },
  "acctSales.attachments.error.read": { en: "Couldn't read that file.", id: "Berkas itu tidak dapat dibaca." },
  "acctSales.attachments.error.tooLarge": { en: "Files must be 5 MB or smaller.", id: "Ukuran berkas maksimal 5 MB." },
  "acctSales.attachments.error.noName": { en: "That file has no name.", id: "Berkas itu tidak memiliki nama." },
  "acctSales.attachments.error.emptyFile": { en: "That file appears to be empty.", id: "Berkas itu tampaknya kosong." },
  "acctSales.attachments.error.invalidTarget": {
    en: "Invalid attachment target.",
    id: "Target lampiran tidak valid.",
  },
  "acctSales.attachments.error.targetNotFound": {
    en: "Attachment target not found.",
    id: "Target lampiran tidak ditemukan.",
  },
  "acctSales.attachments.error.prepare": { en: "Could not prepare the upload.", id: "Unggahan tidak dapat disiapkan." },
  "acctSales.attachments.error.invalidUpload": { en: "Invalid upload.", id: "Unggahan tidak valid." },
  "acctSales.attachments.error.save": { en: "Could not save this attachment.", id: "Lampiran tidak dapat disimpan." },
  "acctSales.attachments.error.remove": { en: "Could not remove this file.", id: "Berkas ini tidak dapat dihapus." },
  "acctSales.attachments.error.notFound": { en: "Attachment not found.", id: "Lampiran tidak ditemukan." },
  "acctSales.attachments.success.attached": { en: "Attached.", id: "Lampiran berhasil ditambahkan." },
  "acctSales.attachments.success.removed": { en: "Removed.", id: "Lampiran berhasil dihapus." },

  // ---------- Document PDF and email ----------
  "acctSales.document.invoice": { en: "invoice", id: "faktur" },
  "acctSales.document.bill": { en: "bill", id: "tagihan" },
  "acctSales.document.expenseClaim": { en: "expense claim", id: "klaim biaya" },
  "acctSales.document.downloadPdf": { en: "Download PDF", id: "Unduh PDF" },
  "acctSales.document.emailTo": { en: "Email to {name}", id: "Kirim email ke {name}" },
  "acctSales.document.sending": { en: "Sending…", id: "Mengirim…" },
  "acctSales.document.send": { en: "Send {document}", id: "Kirim {document}" },
  "acctSales.placeholder.recipientEmail": { en: "recipient@example.com", id: "recipient@example.com" },
  "acctSales.placeholder.emailNote": {
    en: "Optional note to include in the email",
    id: "Catatan opsional untuk disertakan dalam email",
  },
  "acctSales.document.error.invalidRecipient": {
    en: "Enter a valid recipient email address.",
    id: "Masukkan alamat email penerima yang valid.",
  },
  "acctSales.document.error.notFound": {
    en: "That document couldn't be found.",
    id: "Dokumen itu tidak dapat ditemukan.",
  },
  "acctSales.document.error.generatePdf": {
    en: "Couldn't generate the PDF. Please try again.",
    id: "PDF tidak dapat dibuat. Silakan coba lagi.",
  },
  "acctSales.document.error.send": {
    en: "Couldn't send the {document} email.",
    id: "Email {document} tidak dapat dikirim.",
  },
  "acctSales.document.success.sent": { en: "Sent to {email}.", id: "Terkirim ke {email}." },

  // ---------- Receipt scanner ----------
  "acctSales.receipt.scan": { en: "Scan receipt", id: "Pindai struk" },
  "acctSales.receipt.scanning": { en: "Reading receipt…", id: "Membaca struk…" },
  "acctSales.receipt.hint": {
    en: "Photograph or upload a receipt to pre-fill the fields below — extraction runs locally (Tesseract.js, no external service) and is a starting draft, not guaranteed accurate. Review everything before saving.",
    id: "Foto atau unggah struk untuk mengisi kolom di bawah secara otomatis — ekstraksi berjalan lokal (Tesseract.js, tanpa layanan eksternal) dan hanya berupa draf awal, belum tentu akurat. Periksa semuanya sebelum menyimpan.",
  },
  "acctSales.receipt.error.read": { en: "Could not read this receipt.", id: "Struk ini tidak dapat dibaca." },
  "acctSales.receipt.error.choosePhoto": {
    en: "Choose a receipt photo first.",
    id: "Pilih foto struk terlebih dahulu.",
  },
  "acctSales.receipt.error.tooLarge": {
    en: "That photo is too large — try a smaller image (under 8 MB).",
    id: "Foto itu terlalu besar — coba gambar yang lebih kecil (di bawah 8 MB).",
  },
  "acctSales.receipt.detected": {
    en: "Detected: {vendor} · {date} · {amount} — fields below pre-filled, please check them.",
    id: "Terdeteksi: {vendor} · {date} · {amount} — kolom di bawah sudah terisi otomatis, mohon periksa.",
  },
  "acctSales.receipt.noVendor": { en: "(no vendor found)", id: "(pemasok tidak ditemukan)" },
  "acctSales.receipt.noDate": { en: "(no date found)", id: "(tanggal tidak ditemukan)" },
  "acctSales.receipt.noAmount": { en: "(no amount found)", id: "(jumlah tidak ditemukan)" },

  // ---------- Bea Meterai (stamp duty) ----------
  "acctSales.stampDuty.badge.stamped": { en: "Stamp duty ✓", id: "Meterai ✓" },
  "acctSales.stampDuty.badge.required": { en: "Stamp duty required", id: "Meterai diperlukan" },
  "acctSales.stampDuty.panelText": {
    en: "This document's value ({amount}) is above the {threshold} Bea Meterai threshold — a {duty} stamp duty applies (UU No. 10/2020). Affix an e-meterai (via Peruri) or a physical stamp, then mark it here.",
    id: "Nilai dokumen ini ({amount}) berada di atas ambang Bea Meterai {threshold} — dikenakan bea meterai {duty} (UU No. 10/2020). Tempelkan e-meterai (melalui Peruri) atau meterai fisik, lalu tandai di sini.",
  },
  "acctSales.stampDuty.stamped": { en: "Stamped", id: "Sudah bermeterai" },
  "acctSales.stampDuty.stampedOn": { en: "Stamped on {date}", id: "Bermeterai pada {date}" },
  "acctSales.stampDuty.markStamped": { en: "Mark as stamped", id: "Tandai sudah bermeterai" },
  "acctSales.stampDuty.error.belowThreshold": {
    en: "This document is below the Rp 5,000,000 Bea Meterai threshold — no stamp duty is required.",
    id: "Nilai dokumen ini di bawah ambang Bea Meterai Rp 5.000.000 — tidak diperlukan meterai.",
  },
  "acctSales.stampDuty.success.already": {
    en: "Already marked as stamped.",
    id: "Sudah ditandai sebagai bermeterai.",
  },
  "acctSales.stampDuty.success.marked": { en: "Marked as stamped.", id: "Berhasil ditandai sebagai bermeterai." },

  // ---------- Coretax e-Faktur ----------
  "acctSales.efaktur.status.Draft": { en: "Draft", id: "Draf" },
  "acctSales.efaktur.status.ReadyToFile": { en: "Ready to file", id: "Siap dilaporkan" },
  "acctSales.efaktur.status.Filed": { en: "Filed", id: "Dilaporkan" },
  "acctSales.efaktur.status.Replaced": { en: "Replaced", id: "Diganti" },
  "acctSales.efaktur.status.Cancelled": { en: "Cancelled", id: "Dibatalkan" },
  "acctSales.efaktur.code.01": { en: "01 — Domestic sale to a PKP buyer", id: "01 — Penjualan dalam negeri kepada pembeli PKP" },
  "acctSales.efaktur.code.02": {
    en: "02 — To a government treasury (Bendaharawan)",
    id: "02 — Kepada bendahara pemerintah (Bendaharawan)",
  },
  "acctSales.efaktur.code.03": {
    en: "03 — To government, other than Bendaharawan",
    id: "03 — Kepada pemerintah selain Bendaharawan",
  },
  "acctSales.efaktur.code.04": { en: "04 — Uses DPP Nilai Lain", id: "04 — Menggunakan DPP Nilai Lain" },
  "acctSales.efaktur.code.06": { en: "06 — To a non-PKP end consumer", id: "06 — Kepada konsumen akhir non-PKP" },
  "acctSales.efaktur.code.07": { en: "07 — Export / VAT facility (0%)", id: "07 — Ekspor / fasilitas PPN (0%)" },
  "acctSales.efaktur.code.08": { en: "08 — VAT-exempt facility", id: "08 — Fasilitas pembebasan PPN" },
  "acctSales.efaktur.code.09": { en: "09 — Leased-asset transfer", id: "09 — Pengalihan aset sewa" },
  "acctSales.efaktur.title": { en: "Coretax e-Faktur", id: "Coretax e-Faktur" },
  "acctSales.efaktur.generate": { en: "Generate e-Faktur", id: "Buat e-Faktur" },
  "acctSales.efaktur.file": { en: "File to Coretax (simulated)", id: "Laporkan ke Coretax (simulasi)" },
  "acctSales.efaktur.cancel": { en: "Cancel", id: "Batalkan" },
  "acctSales.efaktur.replace": {
    en: "File a replacement (Faktur Pengganti)",
    id: "Laporkan pengganti (Faktur Pengganti)",
  },
  "acctSales.efaktur.payload.show": {
    en: "View generated Coretax payload",
    id: "Lihat payload Coretax yang dihasilkan",
  },
  "acctSales.efaktur.payload.hide": {
    en: "Hide generated Coretax payload",
    id: "Sembunyikan payload Coretax yang dihasilkan",
  },
  "acctSales.efaktur.payload.note": {
    en: "MOCK payload — generated locally for demo/UI purposes only, never transmitted to DJP or an ASP.",
    id: "Payload MOCK — dibuat secara lokal hanya untuk demo/UI, tidak pernah dikirim ke DJP atau ASP.",
  },
  "acctSales.efaktur.payload.npwpMissing": {
    en: "(not set — add your company NPWP in Tax Settings)",
    id: "(belum diatur — tambahkan NPWP perusahaan di Pengaturan Pajak)",
  },
  "acctSales.efaktur.buyerNoTaxId": {
    en: "Buyer has no NPWP/NIK on file — add one before filing.",
    id: "Pembeli belum memiliki NPWP/NIK — tambahkan sebelum melaporkan.",
  },
  "acctSales.efaktur.error.voidedInvoice": {
    en: "Can't generate an e-Faktur for a voided invoice.",
    id: "e-Faktur tidak dapat dibuat untuk faktur yang dibatalkan.",
  },
  "acctSales.efaktur.error.unfiledExists": {
    en: "An unfiled e-Faktur already exists for this invoice — file or cancel it before generating another.",
    id: "Sudah ada e-Faktur yang belum dilaporkan untuk faktur ini — laporkan atau batalkan sebelum membuat yang baru.",
  },
  "acctSales.efaktur.error.filedExists": {
    en: "This invoice already has a Filed e-Faktur — use “File a replacement (Faktur Pengganti)” instead.",
    id: "Faktur ini sudah memiliki e-Faktur berstatus Dilaporkan — gunakan “Laporkan pengganti (Faktur Pengganti)”.",
  },
  "acctSales.efaktur.error.generate": { en: "Could not generate the e-Faktur.", id: "e-Faktur tidak dapat dibuat." },
  "acctSales.efaktur.success.generated": {
    en: "e-Faktur generated — ready to file.",
    id: "e-Faktur berhasil dibuat — siap dilaporkan.",
  },
  "acctSales.efaktur.error.notFound": { en: "e-Faktur document not found.", id: "Dokumen e-Faktur tidak ditemukan." },
  "acctSales.efaktur.error.cannotFileStatus": {
    en: "Can't file a document that's already {status}.",
    id: "Dokumen yang sudah berstatus {status} tidak dapat dilaporkan.",
  },
  "acctSales.efaktur.error.buyerNoTaxId": {
    en: "Buyer has no NPWP or NIK on file — add one to the customer record before filing.",
    id: "Pembeli belum memiliki NPWP atau NIK — tambahkan ke data pelanggan sebelum melaporkan.",
  },
  "acctSales.efaktur.error.file": { en: "Could not file this e-Faktur.", id: "e-Faktur ini tidak dapat dilaporkan." },
  "acctSales.efaktur.success.filed": {
    en: "Filed as {fakturNumber} (simulated — not submitted to DJP).",
    id: "Dilaporkan sebagai {fakturNumber} (simulasi — tidak dikirim ke DJP).",
  },
  "acctSales.efaktur.error.alreadyStatus": { en: "Already {status}.", id: "Sudah berstatus {status}." },
  "acctSales.efaktur.error.cancel": { en: "Could not cancel this e-Faktur.", id: "e-Faktur ini tidak dapat dibatalkan." },
  "acctSales.efaktur.success.cancelled": { en: "Cancelled.", id: "Dibatalkan." },
  "acctSales.efaktur.error.onlyFiledReplace": {
    en: "Only a Filed e-Faktur can be replaced.",
    id: "Hanya e-Faktur berstatus Dilaporkan yang dapat diganti.",
  },
  "acctSales.efaktur.error.replace": { en: "Could not create the replacement.", id: "Pengganti tidak dapat dibuat." },
  "acctSales.efaktur.success.replacement": {
    en: "Replacement (Faktur Pengganti) created — ready to file.",
    id: "Pengganti (Faktur Pengganti) berhasil dibuat — siap dilaporkan.",
  },

  // ---------- Coretax filing page ----------
  "acctSales.coretax.title": { en: "Coretax Filing", id: "Pelaporan Coretax" },
  "acctSales.coretax.subtitle": {
    en: "Every generated e-Faktur across all invoices. Generate and file from the invoice itself, on the Invoices tab.",
    id: "Semua e-Faktur yang dihasilkan dari seluruh faktur. Buat dan laporkan langsung dari faktur masing-masing, di tab Faktur.",
  },
  "acctSales.coretax.allStatuses": { en: "All statuses", id: "Semua status" },
  "acctSales.coretax.searchPlaceholder": {
    en: "Search invoice, customer, NSFP…",
    id: "Cari faktur, pelanggan, NSFP…",
  },
  "acctSales.coretax.empty": {
    en: "No e-Faktur documents generated yet — generate one from an invoice on the Invoices tab.",
    id: "Belum ada dokumen e-Faktur — buat dari faktur di tab Faktur.",
  },
  "acctSales.coretax.noMatches": { en: "No documents match this filter.", id: "Tidak ada dokumen yang cocok dengan filter ini." },
  "acctSales.coretax.col.invoice": { en: "Invoice", id: "Faktur" },
  "acctSales.coretax.col.customer": { en: "Customer", id: "Pelanggan" },
  "acctSales.coretax.col.nsfp": { en: "NSFP", id: "NSFP" },
  "acctSales.coretax.col.status": { en: "Status", id: "Status" },
  "acctSales.coretax.col.dpp": { en: "DPP", id: "DPP" },
  "acctSales.coretax.col.ppn": { en: "PPN", id: "PPN" },
  "acctSales.coretax.col.filed": { en: "Filed", id: "Dilaporkan" },
  "acctSales.coretax.totalPpn": {
    en: "Total PPN Output on Filed documents: {amount}.",
    id: "Total PPN Keluaran pada dokumen berstatus Dilaporkan: {amount}.",
  },

  // ---------- QRIS payments ----------
  "acctSales.qris.pay": { en: "Pay via QRIS", id: "Bayar melalui QRIS" },
  "acctSales.qris.simulate": { en: "Simulate payment received", id: "Simulasikan pembayaran diterima" },
  "acctSales.qris.cancel": { en: "Cancel", id: "Batalkan" },
  "acctSales.qris.status.Pending": { en: "Awaiting payment", id: "Menunggu pembayaran" },
  "acctSales.qris.status.Paid": { en: "Paid", id: "Lunas" },
  "acctSales.qris.status.Expired": { en: "Expired", id: "Kedaluwarsa" },
  "acctSales.qris.status.Cancelled": { en: "Cancelled", id: "Dibatalkan" },
  "acctSales.qris.sandbox": {
    en: "sandbox — not a real payment gateway",
    id: "sandbox — bukan gateway pembayaran sungguhan",
  },
  "acctSales.qris.qrAlt": { en: "QRIS payment QR code", id: "Kode QR pembayaran QRIS" },
  "acctSales.qris.error.invoiceNotAwaiting": {
    en: "This invoice isn't awaiting payment.",
    id: "Faktur ini tidak sedang menunggu pembayaran.",
  },
  "acctSales.qris.error.nothingToPay": {
    en: "Nothing left to pay on this invoice.",
    id: "Tidak ada lagi yang perlu dibayar pada faktur ini.",
  },
  "acctSales.qris.error.providerDisabled": {
    en: "Payment provider is turned off in Settings.",
    id: "Penyedia pembayaran dinonaktifkan di Pengaturan.",
  },
  "acctSales.qris.error.providerUnavailable": {
    en: "Payment provider not available.",
    id: "Penyedia pembayaran tidak tersedia.",
  },
  "acctSales.qris.error.create": {
    en: "Could not create the payment request.",
    id: "Permintaan pembayaran tidak dapat dibuat.",
  },
  "acctSales.qris.success.created": { en: "QR code generated.", id: "Kode QR berhasil dibuat." },
  "acctSales.qris.error.requestNotFound": {
    en: "Payment request not found.",
    id: "Permintaan pembayaran tidak ditemukan.",
  },
  "acctSales.qris.error.alreadyStatus": { en: "Already {status}.", id: "Sudah berstatus {status}." },
  "acctSales.qris.error.cancel": {
    en: "Could not cancel this payment request.",
    id: "Permintaan pembayaran ini tidak dapat dibatalkan.",
  },
  "acctSales.qris.success.cancelled": { en: "Cancelled.", id: "Dibatalkan." },
  "acctSales.qris.error.simulateOnlyMock": {
    en: "Simulated confirmation is only available for the mock provider.",
    id: "Konfirmasi simulasi hanya tersedia untuk penyedia mock.",
  },
  "acctSales.qris.error.expired": {
    en: "This QR code has expired — generate a new one.",
    id: "Kode QR ini sudah kedaluwarsa — buat yang baru.",
  },
  "acctSales.qris.error.invoiceNotAwaitingAnymore": {
    en: "This invoice isn't awaiting payment anymore.",
    id: "Faktur ini tidak lagi menunggu pembayaran.",
  },
  "acctSales.qris.error.noDepositAccount": {
    en: "No deposit account configured — set one in Tax & Payments Settings, or add a Bank Accounts account (code 1102).",
    id: "Akun setoran belum dikonfigurasi — atur di Pengaturan Pajak & Pembayaran, atau tambahkan akun Rekening Bank (kode 1102).",
  },
  "acctSales.qris.error.recordPayment": {
    en: "Could not record this payment.",
    id: "Pembayaran ini tidak dapat dicatat.",
  },
  "acctSales.qris.success.simulated": {
    en: "Payment received (simulated) — invoice updated.",
    id: "Pembayaran diterima (simulasi) — faktur diperbarui.",
  },
};
