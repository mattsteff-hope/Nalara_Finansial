import type { Dict } from "../types";

/** New ERP localization keys in this namespace (see LOCALIZATION.md). */
export const settingsAuth: Dict = {
  // ---------- Shared ----------
  "settingsAuth.saving": { en: "Saving…", id: "Menyimpan…" },
  "settingsAuth.error.notLinked": {
    en: "Your account isn't linked to a company.",
    id: "Akun Anda belum tertaut ke perusahaan.",
  },

  // ---------- Settings page (Server Component) ----------
  "settingsAuth.teammates.title": { en: "Teammates", id: "Anggota tim" },
  "settingsAuth.teammates.description": {
    en: "Everyone on {company}'s account.",
    id: "Semua anggota tim di akun {company}.",
  },
  "settingsAuth.profile.title": { en: "Company profile", id: "Profil perusahaan" },
  "settingsAuth.profile.description": {
    en: "Address, phone, and contact email — shown on invoice & bill PDFs.",
    id: "Alamat, telepon, dan email kontak — ditampilkan pada PDF faktur & tagihan.",
  },
  "settingsAuth.profile.noAddress": { en: "No address on file yet.", id: "Belum ada alamat tersimpan." },
  "settingsAuth.profile.readOnly": {
    en: "Only a Client Admin can update the company profile.",
    id: "Hanya Admin Klien yang dapat memperbarui profil perusahaan.",
  },
  "settingsAuth.loyalty.title": { en: "Loyalty program", id: "Program loyalitas" },
  "settingsAuth.loyalty.description": {
    en: "Points earned per sale, and their value when redeemed as a discount.",
    id: "Poin yang diperoleh per penjualan, dan nilainya saat ditukar sebagai diskon.",
  },
  "settingsAuth.loyalty.summary": {
    en: "1 point per {earn} spent, worth {value} per point redeemed.",
    id: "1 poin untuk setiap {earn} belanja, bernilai {value} per poin yang ditukar.",
  },
  "settingsAuth.loyalty.disabled": {
    en: "The loyalty program isn't enabled for this company.",
    id: "Program loyalitas belum diaktifkan untuk perusahaan ini.",
  },
  "settingsAuth.loyalty.readOnly": {
    en: "Only a Client Admin can change loyalty program settings.",
    id: "Hanya Admin Klien yang dapat mengubah pengaturan program loyalitas.",
  },
  "settingsAuth.logo.cardDescription": {
    en: "Shown in the sidebar and on documents issued from {company}.",
    id: "Ditampilkan di bilah samping dan pada dokumen yang diterbitkan oleh {company}.",
  },
  "settingsAuth.backup.title": { en: "Data backup", id: "Cadangan data" },
  "settingsAuth.backup.description": {
    en: "Download a full logical SQL backup of {company}: every company table plus its users, in restore order. Run it into an empty database (psql/Supabase SQL editor) when you need it.",
    id: "Unduh cadangan SQL logis lengkap untuk {company}: setiap tabel perusahaan beserta penggunanya, dalam urutan pemulihan. Jalankan ke basis data kosong (psql/editor SQL Supabase) saat Anda membutuhkannya.",
  },
  "settingsAuth.backup.download": { en: "Download backup (.sql)", id: "Unduh cadangan (.sql)" },
  "settingsAuth.backup.hint": {
    en: "Generated on demand — keep the file somewhere safe (cloud drive or external disk).",
    id: "Dibuat sesuai permintaan — simpan file di tempat yang aman (penyimpanan cloud atau disk eksternal).",
  },

  // ---------- Company profile form ----------
  "settingsAuth.profileForm.address": { en: "Address", id: "Alamat" },
  "settingsAuth.profileForm.addressPlaceholder": {
    en: "Jl. Sudirman Kav. 52-53\nJakarta Selatan, DKI Jakarta 12190",
    id: "Jl. Sudirman Kav. 52-53\nJakarta Selatan, DKI Jakarta 12190",
  },
  "settingsAuth.profileForm.phone": { en: "Phone", id: "Telepon" },
  "settingsAuth.profileForm.phonePlaceholder": { en: "+62 21 5555 0100", id: "+62 21 5555 0100" },
  "settingsAuth.profileForm.contactEmail": { en: "Contact email", id: "Email kontak" },
  "settingsAuth.profileForm.contactEmailPlaceholder": {
    en: "finance@yourcompany.co.id",
    id: "keuangan@perusahaananda.co.id",
  },
  "settingsAuth.profileForm.hint": {
    en: "Shown on invoice and bill PDFs sent to your customers and vendors.",
    id: "Ditampilkan pada PDF faktur dan tagihan yang dikirim ke pelanggan dan pemasok Anda.",
  },
  "settingsAuth.profileForm.save": { en: "Save profile", id: "Simpan profil" },

  // ---------- Loyalty settings form ----------
  "settingsAuth.loyaltyForm.enable": { en: "Enable the loyalty program", id: "Aktifkan program loyalitas" },
  "settingsAuth.loyaltyForm.earnLabel": {
    en: "Customer earns 1 point per Rp spent",
    id: "Pelanggan mendapat 1 poin per Rp belanja",
  },
  "settingsAuth.loyaltyForm.redeemLabel": {
    en: "Each point is worth Rp off when redeemed",
    id: "Setiap poin bernilai potongan Rp saat ditukar",
  },
  "settingsAuth.loyaltyForm.hint": {
    en: "Customers are looked up by phone or name at checkout from your existing customer records, and redeemed points apply as a flat discount on the sale, no separate rewards catalog.",
    id: "Pelanggan dicari berdasarkan nomor telepon atau nama saat pembayaran dari catatan pelanggan yang sudah ada, dan poin yang ditukar berlaku sebagai potongan tetap pada penjualan, tanpa katalog hadiah terpisah.",
  },
  "settingsAuth.loyaltyForm.save": { en: "Save loyalty settings", id: "Simpan pengaturan loyalitas" },

  // ---------- Teammate role picker ----------
  "settingsAuth.roleForm.chooseOutlet": { en: "Choose outlet", id: "Pilih outlet" },
  "settingsAuth.roleForm.noOutlet": { en: "No outlet", id: "Tanpa outlet" },

  // ---------- Invite teammate form ----------
  "settingsAuth.invite.label": { en: "Invite a teammate", id: "Undang anggota tim" },
  "settingsAuth.invite.emailPlaceholder": { en: "teammate@company.com", id: "rekan@perusahaan.com" },
  "settingsAuth.invite.roleLabel": { en: "Role", id: "Peran" },
  "settingsAuth.invite.send": { en: "Send invite", id: "Kirim undangan" },
  "settingsAuth.invite.sending": { en: "Sending…", id: "Mengirim…" },
  "settingsAuth.invite.sent": {
    en: "Invite sent to {email} as {role}.",
    id: "Undangan dikirim ke {email} sebagai {role}.",
  },

  // ---------- Role capability descriptions ----------
  "settingsAuth.roleDescription.clientAdmin": {
    en: "Everything, plus Settings, branding, and inviting/managing teammates.",
    id: "Semuanya, ditambah Pengaturan, identitas merek, dan mengundang/mengelola anggota tim.",
  },
  "settingsAuth.roleDescription.accountant": {
    en: "Full accounting access. Can also void, approve, reconcile, run payroll, and batch-pay.",
    id: "Akses akuntansi penuh. Juga dapat membatalkan, menyetujui, merekonsiliasi, menjalankan penggajian, dan membayar massal.",
  },
  "settingsAuth.roleDescription.bookkeeper": {
    en: "Day-to-day data entry: invoices, bills, quotes, journal entries. Can't void, approve, or reconcile.",
    id: "Entri data harian: faktur, tagihan, penawaran, jurnal. Tidak dapat membatalkan, menyetujui, atau merekonsiliasi.",
  },
  "settingsAuth.roleDescription.viewer": {
    en: "Read-only everywhere in Accounting.",
    id: "Hanya baca di seluruh Akuntansi.",
  },
  "settingsAuth.roleDescription.waiter": {
    en: "POS only, one outlet: open a table, take an order, send it to the kitchen, settle the bill.",
    id: "Hanya POS, satu outlet: buka meja, ambil pesanan, kirim ke dapur, selesaikan tagihan.",
  },
  "settingsAuth.roleDescription.kitchen": {
    en: "POS only, one outlet: the Kitchen Display only, nothing else in the app.",
    id: "Hanya POS, satu outlet: hanya Tampilan Dapur, tidak ada yang lain di aplikasi.",
  },

  // ---------- Logo uploader ----------
  "settingsAuth.logo.alt": { en: "{company} logo", id: "Logo {company}" },
  "settingsAuth.logo.uploadAria": { en: "Upload your company logo", id: "Unggah logo perusahaan Anda" },
  "settingsAuth.logo.upload": { en: "Upload logo", id: "Unggah logo" },
  "settingsAuth.logo.description": {
    en: "Shown in the sidebar and on documents. Use a square mark on a transparent or white background. The product chrome stays on the Nalara palette.",
    id: "Ditampilkan di bilah samping dan pada dokumen. Gunakan tanda berbentuk persegi dengan latar transparan atau putih. Antarmuka produk tetap memakai palet Nalara.",
  },
  "settingsAuth.logo.saved": { en: "Logo saved.", id: "Logo tersimpan." },
  "settingsAuth.logo.chooseImage": { en: "Please choose an image file.", id: "Pilih file gambar." },
  "settingsAuth.logo.readError": { en: "Couldn't read that image.", id: "Gambar tersebut tidak dapat dibaca." },
  "settingsAuth.logo.canvasUnsupported": {
    en: "Canvas isn't supported in this browser.",
    id: "Canvas tidak didukung di peramban ini.",
  },

  // ---------- Server action errors ----------
  "settingsAuth.error.chooseRole": { en: "Choose a role.", id: "Pilih peran." },
  "settingsAuth.error.chooseValidRole": { en: "Choose a valid role.", id: "Pilih peran yang valid." },
  "settingsAuth.error.emailExists": {
    en: "That email already has an account.",
    id: "Email tersebut sudah memiliki akun.",
  },
  "settingsAuth.error.companyNotFound": { en: "Company not found.", id: "Perusahaan tidak ditemukan." },
  "settingsAuth.error.emailFailed": {
    en: "Invite created, but the email couldn't be sent. Share this link directly: {url}",
    id: "Undangan dibuat, tetapi email gagal dikirim. Bagikan tautan ini langsung: {url}",
  },
  "settingsAuth.error.invalidRequest": { en: "Invalid request.", id: "Permintaan tidak valid." },
  "settingsAuth.error.ownRole": {
    en: "You can't change your own role, ask another Client Admin.",
    id: "Anda tidak dapat mengubah peran Anda sendiri, minta Admin Klien lain.",
  },
  "settingsAuth.error.invalidOutlet": { en: "Invalid outlet.", id: "Outlet tidak valid." },
  "settingsAuth.error.outletNotFound": { en: "Outlet not found.", id: "Outlet tidak ditemukan." },
  "settingsAuth.error.chooseOutletForRole": {
    en: "Choose which outlet this {role} belongs to.",
    id: "Pilih outlet tempat {role} ini bertugas.",
  },
  "settingsAuth.error.teammateNotFound": { en: "Teammate not found.", id: "Anggota tim tidak ditemukan." },
  "settingsAuth.error.addressTooLong": { en: "Address is too long.", id: "Alamat terlalu panjang." },
  "settingsAuth.error.phoneTooLong": { en: "Phone number is too long.", id: "Nomor telepon terlalu panjang." },
  "settingsAuth.error.contactEmailInvalid": {
    en: "That doesn't look like a valid email address.",
    id: "Alamat email tersebut tidak valid.",
  },
  "settingsAuth.error.nothingToSave": { en: "Nothing to save.", id: "Tidak ada yang perlu disimpan." },
  "settingsAuth.error.invalidImage": {
    en: "That doesn't look like an image file.",
    id: "File tersebut bukan file gambar.",
  },
  "settingsAuth.error.logoTooLarge": {
    en: "That logo is too large. Try a smaller image (under ~700KB).",
    id: "Logo tersebut terlalu besar. Coba gambar yang lebih kecil (di bawah ~700 KB).",
  },
  "settingsAuth.error.invalidEarnRate": {
    en: "Enter a valid spend amount for the earn rate.",
    id: "Masukkan jumlah belanja yang valid untuk tarif perolehan.",
  },
  "settingsAuth.error.invalidRedeemValue": {
    en: "Enter a valid Rupiah value for each point.",
    id: "Masukkan nilai Rupiah yang valid untuk setiap poin.",
  },
  "settingsAuth.error.negativeAmount": { en: "Amounts can't be negative.", id: "Jumlah tidak boleh negatif." },
  "settingsAuth.error.ratesRequired": {
    en: "Set both an earn rate and a redeem value before turning the loyalty program on.",
    id: "Atur tarif perolehan dan nilai penukaran sebelum mengaktifkan program loyalitas.",
  },

  // ---------- Server action success messages ----------
  "settingsAuth.success.profileSaved": { en: "Company profile updated.", id: "Profil perusahaan diperbarui." },
  "settingsAuth.success.brandingSaved": { en: "Branding updated.", id: "Identitas merek diperbarui." },
  "settingsAuth.success.loyaltySaved": {
    en: "Loyalty program settings saved.",
    id: "Pengaturan program loyalitas disimpan.",
  },
  "settingsAuth.success.roleUpdated": {
    en: "Role updated to {role}.",
    id: "Peran diperbarui menjadi {role}.",
  },
  "settingsAuth.success.alreadyRole": { en: "Already {role}.", id: "Sudah {role}." },

  // ---------- Billing & plan (Workstream B2) ----------
  "billing.title": { en: "Billing & plan", id: "Tagihan & paket" },
  "billing.description": {
    en: "Your current plan, trial status, included modules and fair-use limits.",
    id: "Paket, status uji coba, modul yang termasuk, dan batas penggunaan wajar.",
  },
  "billing.currentPlan": { en: "Current plan", id: "Paket saat ini" },
  "billing.statusLabel": { en: "Status", id: "Status" },
  "billing.status.trialing": { en: "Trial", id: "Uji coba" },
  "billing.status.active": { en: "Active", id: "Aktif" },
  "billing.status.past_due": { en: "Payment due", id: "Menunggu pembayaran" },
  "billing.status.cancelled": { en: "Cancelled", id: "Dibatalkan" },
  "billing.plan.starter": { en: "Starter", id: "Starter" },
  "billing.plan.growth": { en: "Growth", id: "Growth" },
  "billing.plan.legacy": { en: "Founding access", id: "Akses awal" },
  "billing.trialEnds": { en: "Trial ends {date}", id: "Uji coba berakhir {date}" },
  "billing.periodEnds": { en: "Current period ends {date}", id: "Periode saat ini berakhir {date}" },
  "billing.nextDate": { en: "Next date", id: "Tanggal berikutnya" },
  "billing.pricePerMonth": { en: "{price} / month", id: "{price} / bulan" },
  "billing.priceExcludingTax": { en: "Excluding PPN", id: "Belum termasuk PPN" },
  "billing.trialNote": {
    en: "New companies start with a 14-day Growth trial, no card required.",
    id: "Perusahaan baru memulai uji coba Growth 14 hari tanpa kartu kredit.",
  },
  "billing.legacyNote": {
    en: "This company keeps access to every current module under founding access, with no Growth fair-use limits.",
    id: "Perusahaan ini tetap memiliki akses ke semua modul saat ini sebagai akses awal, tanpa batas penggunaan wajar Growth.",
  },
  "billing.includedFeatures": { en: "Included modules", id: "Modul yang termasuk" },
  "billing.included": { en: "Included", id: "Termasuk" },
  "billing.inDevelopment": { en: "In development", id: "Sedang dikembangkan" },
  "billing.notIncluded": { en: "Not included", id: "Tidak termasuk" },
  "billing.noSubscription": { en: "No plan is attached to this company yet.", id: "Belum ada paket yang terlampir ke perusahaan ini." },
  "billing.noSubscriptionBody": {
    en: "Please contact Nalara support so access can be restored.",
    id: "Silakan hubungi dukungan Nalara agar akses dapat dipulihkan.",
  },
  "billing.upgradePending": {
    en: "Paid activation is not available yet. Checkout will be enabled here when billing launches.",
    id: "Aktivasi berbayar belum tersedia. Pembayaran akan diaktifkan di sini setelah layanan penagihan diluncurkan.",
  },
  "billing.checkout.title": { en: "Choose a plan", id: "Pilih paket" },
  "billing.checkout.description": {
    en: "Select the plan to activate with checkout. Monthly billing, excluding PPN.",
    id: "Pilih paket yang akan diaktifkan lewat checkout. Penagihan bulanan, belum termasuk PPN.",
  },
  "billing.checkout.choosePlan": { en: "Choose {plan}", id: "Pilih {plan}" },
  "billing.checkout.testMode": {
    en: "Test mode: this checkout uses a local mock provider. No real charge is made.",
    id: "Mode uji: checkout ini memakai penyedia tiruan lokal. Tidak ada tagihan nyata.",
  },
  "billing.checkout.mockTitle": { en: "Test checkout", id: "Checkout uji" },
  "billing.checkout.mockDescription": {
    en: "No real payment will be taken. Complete this simulated payment to activate {plan}.",
    id: "Tidak ada pembayaran nyata. Selesaikan pembayaran simulasi ini untuk mengaktifkan {plan}.",
  },
  "billing.checkout.amount": { en: "Amount due", id: "Jumlah tagihan" },
  "billing.checkout.simulated": {
    en: "Complete test payment",
    id: "Selesaikan pembayaran uji",
  },
  "billing.checkout.cancel": { en: "Cancel", id: "Batalkan" },
  "billing.checkout.success": {
    en: "Test payment complete. Your plan is now active.",
    id: "Pembayaran uji selesai. Paket Anda sekarang aktif.",
  },
  "billing.checkout.cancelled": {
    en: "Test checkout cancelled.",
    id: "Checkout uji dibatalkan.",
  },
  "billing.checkout.error": {
    en: "Checkout could not be completed. Try again.",
    id: "Checkout tidak dapat diselesaikan. Coba lagi.",
  },
  "billing.checkout.adminOnly": {
    en: "Only a Client Admin can change the plan.",
    id: "Hanya Client Admin yang dapat mengubah paket.",
  },
  "billing.manual.reviewTitle": { en: "Manual billing review", id: "Tinjauan penagihan manual" },
  "billing.manual.reviewDescription": {
    en: "Pending plan requests from all companies. Verify payment before approving; approval activates the plan for one month.",
    id: "Permintaan paket yang menunggu dari semua perusahaan. Verifikasi pembayaran sebelum menyetujui; persetujuan mengaktifkan paket selama satu bulan.",
  },
  "billing.manual.noPending": {
    en: "No manual billing requests are waiting.",
    id: "Tidak ada permintaan penagihan manual yang menunggu.",
  },
  "billing.manual.reviewRequest": {
    en: "Request #{id} · {plan} · submitted {date}",
    id: "Permintaan #{id} · {plan} · dikirim {date}",
  },
  "billing.manual.paymentReferenceLabel": {
    en: "Payment reference (optional)",
    id: "Referensi pembayaran (opsional)",
  },
  "billing.manual.decisionNote": { en: "Review note (optional)", id: "Catatan tinjauan (opsional)" },
  "billing.manual.decisionNotePlaceholder": {
    en: "Visible only in the audit record",
    id: "Hanya terlihat di catatan audit",
  },
  "billing.manual.approve": { en: "Approve and activate", id: "Setujui dan aktifkan" },
  "billing.manual.reject": { en: "Reject", id: "Tolak" },
  "billing.manual.submitted": {
    en: "Request submitted. A Nalara reviewer will verify your payment and update your plan.",
    id: "Permintaan dikirim. Peninjau Nalara akan memverifikasi pembayaran Anda dan memperbarui paket.",
  },
  "billing.manual.withdrawn": {
    en: "Request withdrawn. Your plan was not changed.",
    id: "Permintaan ditarik. Paket Anda tidak berubah.",
  },
  "billing.manual.reviewApproved": {
    en: "Request approved. The plan is now active for one month.",
    id: "Permintaan disetujui. Paket sekarang aktif selama satu bulan.",
  },
  "billing.manual.reviewRejected": {
    en: "Request rejected. The plan was not changed.",
    id: "Permintaan ditolak. Paket tidak berubah.",
  },
  "billing.manual.error.pendingExists": {
    en: "A manual billing request is already pending for this company.",
    id: "Permintaan penagihan manual sudah menunggu untuk perusahaan ini.",
  },
  "billing.manual.error.forbidden": {
    en: "You do not have permission to do that.",
    id: "Anda tidak memiliki izin untuk tindakan itu.",
  },
  "billing.manual.error.invalidReference": {
    en: "The payment reference is too long.",
    id: "Referensi pembayaran terlalu panjang.",
  },
  "billing.manual.error.invalidNote": {
    en: "The review note is too long.",
    id: "Catatan tinjauan terlalu panjang.",
  },
  "billing.manual.error.generic": {
    en: "The manual billing request could not be completed. Try again.",
    id: "Permintaan penagihan manual tidak dapat diselesaikan. Coba lagi.",
  },
  "billing.manual.pendingTitle": { en: "Manual review pending", id: "Menunggu tinjauan manual" },
  "billing.manual.pendingDescription": {
    en: "A Nalara reviewer will check your payment and activate your plan. Your current access does not change until it is approved.",
    id: "Peninjau Nalara akan memeriksa pembayaran Anda dan mengaktifkan paket. Akses saat ini tidak berubah sampai disetujui.",
  },
  "billing.manual.planLabel": { en: "Requested plan", id: "Paket yang diminta" },
  "billing.manual.amount": { en: "Amount", id: "Jumlah" },
  "billing.manual.submittedLabel": { en: "Submitted", id: "Dikirim" },
  "billing.manual.withdraw": { en: "Withdraw request", id: "Tarik permintaan" },
  "billing.manual.planTitle": { en: "Choose a plan", id: "Pilih paket" },
  "billing.manual.planDescription": {
    en: "Submit a request for a paid plan. A Nalara reviewer will verify payment before activating it.",
    id: "Kirim permintaan untuk paket berbayar. Peninjau Nalara akan memverifikasi pembayaran sebelum mengaktifkannya.",
  },
  "billing.manual.paymentReferencePlaceholder": {
    en: "Bank transfer ID or note (optional)",
    id: "ID transfer bank atau catatan (opsional)",
  },
  "billing.manual.requestPlan": { en: "Request {plan}", id: "Minta {plan}" },
  "billing.manual.planNote": {
    en: "Requests are reviewed manually. Your plan does not change until a reviewer approves it. Access continues through the trial until then.",
    id: "Permintaan ditinjau manual. Paket tidak berubah sampai peninjau menyetujuinya. Akses tetap berjalan selama uji coba sampai saat itu.",
  },
  "billing.manual.adminOnly": {
    en: "Only a Client Admin can request a plan change.",
    id: "Hanya Client Admin yang dapat meminta perubahan paket.",
  },
  "billing.view": { en: "Open Billing & plan", id: "Buka Tagihan & paket" },
  "billing.settings.description": {
    en: "View your plan, trial status and included modules.",
    id: "Lihat paket, status uji coba, dan modul yang termasuk.",
  },
  "billing.feature.payroll": { en: "Payroll", id: "Penggajian" },
  "billing.feature.budgets": { en: "Budgets", id: "Anggaran" },
  "billing.feature.projects": { en: "Projects", id: "Proyek" },
  "billing.feature.integrations": { en: "Integrations", id: "Integrasi" },
  "billing.feature.ai": { en: "AI assistant", id: "Asisten AI" },
  "billing.error.featureNotIncluded": {
    en: "The {feature} module is not included in your current plan. Open Billing & plan to review it.",
    id: "Modul {feature} tidak termasuk dalam paket Anda saat ini. Buka Tagihan & paket untuk meninjaunya.",
  },
  "billing.limits.title": { en: "Fair-use limits", id: "Batas penggunaan wajar" },
  "billing.limits.description": {
    en: "Growth guardrails keep Nalara reliable for growing SMEs. Current usage:",
    id: "Perlindungan penggunaan wajar Growth menjaga Nalara tetap andal untuk UKM yang bertumbuh. Penggunaan saat ini:",
  },
  "billing.limits.employees": { en: "Active employees", id: "Karyawan aktif" },
  "billing.limits.projects": { en: "Projects", id: "Proyek" },
  "billing.limits.connectors": {
    en: "Active marketplace/delivery connectors",
    id: "Konektor marketplace/pengantaran aktif",
  },
  "billing.limits.usage": { en: "{used} of {limit}", id: "{used} dari {limit}" },
  "billing.limit.employees": {
    en: "The fair-use limit of {limit} active employees has been reached. Deactivate an employee or contact Nalara support to raise the limit.",
    id: "Batas penggunaan wajar sebesar {limit} karyawan aktif telah tercapai. Nonaktifkan karyawan atau hubungi dukungan Nalara untuk menaikkan batas.",
  },
  "billing.limit.projects": {
    en: "The fair-use limit of {limit} projects has been reached. Contact Nalara support if you need to raise the limit.",
    id: "Batas penggunaan wajar sebesar {limit} proyek telah tercapai. Hubungi dukungan Nalara jika perlu menaikkan batas.",
  },
  "billing.limit.connectors": {
    en: "The fair-use limit of {limit} active marketplace/delivery connectors has been reached. Deactivate a connector or contact Nalara support to raise the limit.",
    id: "Batas penggunaan wajar sebesar {limit} konektor marketplace/pengantaran aktif telah tercapai. Nonaktifkan konektor atau hubungi dukungan Nalara untuk menaikkan batas.",
  },
  "billing.gate.title": {
    en: "{feature} is not included in your current plan",
    id: "{feature} tidak termasuk dalam paket Anda saat ini",
  },
  "billing.gate.description": {
    en: "Billing & plan shows what your current plan includes.",
    id: "Tagihan & paket menunjukkan apa yang termasuk dalam paket Anda saat ini.",
  },
  "billing.gate.cta": { en: "Open Billing & plan", id: "Buka Tagihan & paket" },

  // ---------- Platform-admin subscription administration (Workstream B2) ----------
  "billing.admin.title": { en: "Subscription administration", id: "Administrasi langganan" },
  "billing.admin.description": {
    en: "Change this company's plan, status or trial end, or apply audited feature overrides.",
    id: "Ubah paket, status, atau akhir uji coba perusahaan ini, atau terapkan penimpaan fitur yang tercatat.",
  },
  "billing.admin.plan": { en: "Plan", id: "Paket" },
  "billing.admin.status": { en: "Status", id: "Status" },
  "billing.admin.trialEnd": { en: "Trial end (UTC)", id: "Akhir uji coba (UTC)" },
  "billing.admin.reason": { en: "Reason", id: "Alasan" },
  "billing.admin.reasonPlaceholder": {
    en: "Why is this change being made?",
    id: "Mengapa perubahan ini dilakukan?",
  },
  "billing.admin.save": { en: "Save subscription", id: "Simpan langganan" },
  "billing.admin.override.title": { en: "Feature overrides", id: "Penimpaan fitur" },
  "billing.admin.override.description": {
    en: "Support/commercial exceptions for this company. Each change is audited.",
    id: "Pengecualian dukungan/komersial untuk perusahaan ini. Setiap perubahan dicatat.",
  },
  "billing.admin.override.feature": { en: "Feature", id: "Fitur" },
  "billing.admin.override.mode": { en: "Action", id: "Tindakan" },
  "billing.admin.override.mode.grant": { en: "Grant", id: "Berikan" },
  "billing.admin.override.mode.revoke": { en: "Revoke", id: "Cabut" },
  "billing.admin.override.mode.clear": { en: "Clear override", id: "Hapus penimpaan" },
  "billing.admin.override.expires": { en: "Expires (UTC)", id: "Kedaluwarsa (UTC)" },
  "billing.admin.override.apply": { en: "Apply override", id: "Terapkan penimpaan" },
  "billing.admin.override.existing": { en: "Existing overrides", id: "Penimpaan yang ada" },
  "billing.admin.override.none": {
    en: "No overrides for this company.",
    id: "Tidak ada penimpaan untuk perusahaan ini.",
  },
  "billing.admin.override.granted": { en: "Granted", id: "Diberikan" },
  "billing.admin.override.revoked": { en: "Revoked", id: "Dicabut" },
  "billing.admin.override.expiresAt": { en: "Expires {date}", id: "Kedaluwarsa {date}" },
  "billing.admin.override.updatedAt": { en: "Updated {date}", id: "Diperbarui {date}" },
  "billing.admin.error.companyNotFound": { en: "Company not found.", id: "Perusahaan tidak ditemukan." },
  "billing.admin.error.plan": { en: "Choose a valid plan.", id: "Pilih paket yang valid." },
  "billing.admin.error.status": { en: "Choose a valid subscription status.", id: "Pilih status langganan yang valid." },
  "billing.admin.error.trialDate": { en: "Enter a valid trial end date.", id: "Masukkan tanggal akhir uji coba yang valid." },
  "billing.admin.error.trialDateRequired": {
    en: "A trial subscription needs a trial end date.",
    id: "Langganan uji coba memerlukan tanggal akhir uji coba.",
  },
  "billing.admin.error.reason": {
    en: "Enter a reason of at least 5 characters.",
    id: "Masukkan alasan minimal 5 karakter.",
  },
  "billing.admin.error.feature": { en: "Choose a valid feature.", id: "Pilih fitur yang valid." },
  "billing.admin.error.mode": { en: "Choose a valid override action.", id: "Pilih tindakan penimpaan yang valid." },
  "billing.admin.error.expiresAt": { en: "Enter a valid expiry date.", id: "Masukkan tanggal kedaluwarsa yang valid." },
  "billing.admin.audit.subscriptionAction": {
    en: "Subscription updated by platform admin",
    id: "Langganan diubah oleh admin platform",
  },
  "billing.admin.audit.subscriptionDetail": {
    en: "Plan {plan}; status {status}; reason: {reason}",
    id: "Paket {plan}; status {status}; alasan: {reason}",
  },
  "billing.admin.audit.overrideAction": {
    en: "Feature override changed by platform admin",
    id: "Penimpaan fitur diubah oleh admin platform",
  },
  "billing.admin.audit.overrideDetail": {
    en: "{mode} {feature}; reason: {reason}; expires: {expires}",
    id: "{mode} {feature}; alasan: {reason}; kedaluwarsa: {expires}",
  },
  "billing.admin.audit.overrideClearAction": {
    en: "Feature override cleared by platform admin",
    id: "Penimpaan fitur dihapus oleh admin platform",
  },
  "billing.admin.audit.overrideClearDetail": {
    en: "Cleared {feature}; reason: {reason}",
    id: "Menghapus {feature}; alasan: {reason}",
  },
  "auth.viewPricing": { en: "See plans and pricing", id: "Lihat paket dan harga" },
  "desk.eyebrow": { en: "Your operating desk", id: "Meja kerja Anda" },
  "desk.greetingLead": { en: "Welcome back,", id: "Selamat datang kembali," },
  "desk.heroDescription": {
    en: "Here is the shape of your books today — what is moving, what is clear, and what deserves a closer look.",
    id: "Inilah gambaran pembukuan Anda hari ini — apa yang bergerak, apa yang sudah beres, dan apa yang perlu dilihat lebih dekat.",
  },
  "desk.quickJournal": { en: "Record a journal", id: "Catat jurnal" },
  "desk.quickInvoice": { en: "Create invoice", id: "Buat faktur" },
  "desk.quickBudget": { en: "Set a budget", id: "Atur anggaran" },
  "quickCreate.button": { en: "Create", id: "Buat" },
  "quickCreate.title": { en: "Quick create", id: "Buat cepat" },
  "shell.quickFind.titleAll": { en: "Command palette", id: "Palet perintah" },
  "shell.quickFind.placeholderAll": {
    en: "Search actions, invoices, customers...",
    id: "Cari aksi, faktur, pelanggan...",
  },
  "shell.quickFind.invoiceSection": { en: "Invoices", id: "Faktur" },
  "shell.quickFind.customerSection": { en: "Customers", id: "Pelanggan" },
  "shell.quickFind.searching": {
    en: "Searching invoices and customers...",
    id: "Mencari faktur dan pelanggan...",
  },
  "shell.quickFind.emptyRecords": {
    en: "No invoices or customers match that search.",
    id: "Tidak ada faktur atau pelanggan yang cocok.",
  },
  "shell.nav.toggle": {
    en: "Toggle workspace navigation",
    id: "Tampilkan atau sembunyikan navigasi ruang kerja",
  },
  "shell.sidebar.recent": { en: "Recent", id: "Terbaru" },
  "shell.sidebar.hintTitle": {
    en: "Hover the icon rail to see labels",
    id: "Arahkan kursor ke rel ikon untuk melihat label",
  },
  "shell.sidebar.hintBody": {
    en: "The sidebar expands on hover. Pin it open when you want labels to stay visible.",
    id: "Sidebar terbuka saat kursor diarahkan. Sematkan agar label tetap terlihat.",
  },
  "shell.sidebar.hintDismiss": { en: "Got it", id: "Mengerti" },
  "shell.sidebar.pin": { en: "Pin sidebar", id: "Sematkan sidebar" },
  "shell.sidebar.unpin": { en: "Unpin sidebar", id: "Lepas sematan sidebar" },
  "desk.today": { en: "Today", id: "Hari ini" },
  "desk.todaySummary": {
    en: "{open} invoices open · {overdue} overdue",
    id: "{open} faktur terbuka · {overdue} lewat jatuh tempo",
  },
  "desk.kpi.netIncome": { en: "Net income · {year}", id: "Laba bersih · {year}" },
  "desk.kpi.revenue": { en: "Revenue {amount}", id: "Pendapatan {amount}" },
  "desk.kpi.expense": { en: "Expenses {amount}", id: "Beban {amount}" },
  "desk.kpi.remainingBudget": { en: "Budget remaining", id: "Anggaran tersisa" },
  "desk.kpi.spent": { en: "{percent}% used of {total}", id: "{percent}% terpakai dari {total}" },
  "desk.kpi.noBudget": { en: "No annual budget set yet", id: "Belum ada anggaran tahunan" },
  "desk.kpi.openInvoices": { en: "Open invoices", id: "Faktur terbuka" },
  "desk.kpi.overdue": { en: "{count} overdue", id: "{count} lewat jatuh tempo" },
  "desk.kpi.allPaid": { en: "Nothing overdue", id: "Tidak ada yang lewat jatuh tempo" },
  "desk.kpi.journalPosted": { en: "Journals posted", id: "Jurnal diposting" },
  "desk.kpi.thisMonth": { en: "{count} this month", id: "{count} bulan ini" },
  "desk.rhythm.title": { en: "Bookkeeping rhythm", id: "Ritme pembukuan" },
  "desk.rhythm.description": {
    en: "Journals posted over the last six months.",
    id: "Jurnal yang diposting dalam enam bulan terakhir.",
  },
  "desk.rhythm.total": { en: "{count} in six months", id: "{count} dalam enam bulan" },
  "desk.rhythm.empty": {
    en: "Your posting activity will appear here.",
    id: "Aktivitas posting Anda akan muncul di sini.",
  },
  "desk.attention.title": { en: "On your radar", id: "Perlu perhatian" },
  "desk.attention.description": {
    en: "A few things worth checking before you move on.",
    id: "Beberapa hal yang perlu dicek sebelum lanjut.",
  },
  "desk.attention.allClear": { en: "You're all caught up.", id: "Semua beres untuk saat ini." },
  "desk.attention.allClearHint": {
    en: "Nothing needs a nudge right now.",
    id: "Tidak ada yang perlu diingatkan saat ini.",
  },
  "desk.attention.overdue": { en: "{count} overdue invoices", id: "{count} faktur lewat jatuh tempo" },
  "desk.attention.overdueHint": {
    en: "A gentle follow-up can keep cash moving.",
    id: "Tindak lanjut singkat bisa menjaga arus kas tetap bergerak.",
  },
  "desk.attention.openInvoices": {
    en: "{count} invoices awaiting payment",
    id: "{count} faktur menunggu pembayaran",
  },
  "desk.attention.openInvoicesHint": {
    en: "Keep an eye on them as they approach their due dates.",
    id: "Pantau saat mendekati tanggal jatuh tempo.",
  },
  "desk.attention.setup": {
    en: "{done} of {total} setup steps complete",
    id: "{done} dari {total} langkah pengaturan selesai",
  },
  "desk.attention.setupHint": {
    en: "Finish the basics so your workspace works the way you do.",
    id: "Selesaikan dasar-dasarnya agar ruang kerja sesuai cara kerja Anda.",
  },
  "desk.recent.title": { en: "Recent activity", id: "Aktivitas terbaru" },
  "desk.recent.description": {
    en: "The latest journals. Open one to see its lines.",
    id: "Jurnal terbaru. Buka untuk melihat barisnya.",
  },
  "desk.recent.empty": { en: "No journals posted yet.", id: "Belum ada jurnal yang diposting." },
  "desk.recent.viewAll": { en: "Open accounting", id: "Buka akuntansi" },
  "desk.recent.lines": { en: "{count} lines", id: "{count} baris" },
  "desk.workspace.title": { en: "Your workspace", id: "Ruang kerja Anda" },
  "desk.workspace.description": {
    en: "Jump back into the tools you use every day.",
    id: "Lanjutkan ke alat yang Anda pakai sehari-hari.",
  },
  "desk.drawer.eyebrow": { en: "Journal entry #{id}", id: "Jurnal #{id}" },
  "desk.drawer.hint": {
    en: "Debits and credits balance. Close this sheet to return to your desk.",
    id: "Debit dan kredit seimbang. Tutup panel ini untuk kembali ke meja kerja.",
  },
  "journalFlow.eyebrow": { en: "Journal entry", id: "Jurnal umum" },
  "journalFlow.stepDetails": { en: "Transaction", id: "Transaksi" },
  "journalFlow.helperDetails": {
    en: "Start with the date and a clear description.",
    id: "Mulai dari tanggal dan keterangan yang jelas.",
  },
  "journalFlow.stepLines": { en: "Journal lines", id: "Baris jurnal" },
  "journalFlow.helperLines": {
    en: "Search for an account, choose debit or credit, then enter the amount.",
    id: "Cari akun, pilih debit atau kredit, lalu masukkan nominal.",
  },
  "journalFlow.summaryTitle": { en: "Review & post", id: "Periksa & posting" },
  "journalFlow.summaryHelp": {
    en: "Debits and credits need to meet before the journal can be posted.",
    id: "Debit dan kredit harus bertemu sebelum jurnal dapat diposting.",
  },
  "journalFlow.reviewButton": { en: "Review journal", id: "Tinjau jurnal" },
  "journalFlow.guideButton": { en: "Quick guide", id: "Panduan singkat" },
  "journalFlow.difference": { en: "Difference", id: "Selisih" },
  "journalFlow.balanceReady": { en: "Ready to post", id: "Siap diposting" },
  "journalFlow.balanceEmpty": {
    en: "Add amounts to see the balance come together.",
    id: "Tambahkan nominal untuk melihat keseimbangannya.",
  },
  "journalFlow.balanceGap": {
    en: "Add {amount} more on the lighter side.",
    id: "Tambahkan {amount} lagi di sisi yang lebih kecil.",
  },
  "journalFlow.error.incomplete": {
    en: "Complete the date, description, account and amount on every line.",
    id: "Lengkapi tanggal, keterangan, akun, dan nominal di setiap baris.",
  },
  "journalFlow.error.unbalanced": {
    en: "Debits and credits must be equal before you can review and post.",
    id: "Debit dan kredit harus sama sebelum Anda dapat meninjau dan memposting.",
  },
  "journalValidation.title": {
    en: "Please complete these fields before reviewing:",
    id: "Lengkapi kolom berikut sebelum meninjau:",
  },
  "journalValidation.entryDate": { en: "Choose a journal date.", id: "Pilih tanggal jurnal." },
  "journalValidation.memo": {
    en: "Add a description for this journal.",
    id: "Tambahkan keterangan untuk jurnal ini.",
  },
  "journalValidation.amount": {
    en: "Enter an amount greater than zero.",
    id: "Masukkan nominal lebih dari nol.",
  },
  "journalValidation.amountLine": {
    en: "Line {line}: enter an amount greater than zero.",
    id: "Baris {line}: masukkan nominal lebih dari nol.",
  },
  "journalValidation.account": {
    en: "Line {line}: choose an account.",
    id: "Baris {line}: pilih akun.",
  },
  "journalValidation.accountNamed": {
    en: "{label}: choose an account.",
    id: "{label}: pilih akun.",
  },
  "journalValidation.unbalanced": {
    en: "Debits {debit} and credits {credit} differ by {difference}. Adjust the amounts so they match.",
    id: "Debit {debit} dan kredit {credit} berselisih {difference}. Sesuaikan nominal agar seimbang.",
  },
  "journalFlow.reviewEyebrow": { en: "Review before posting", id: "Tinjau sebelum posting" },
  "journalFlow.reviewTitle": {
    en: "Ready to post this journal?",
    id: "Siap memposting jurnal ini?",
  },
  "journalFlow.reviewDescription": {
    en: "Take one last look at the date, description and lines. Nothing is recorded until you confirm.",
    id: "Periksa sekali lagi tanggal, keterangan, dan barisnya. Belum ada yang dicatat sampai Anda mengonfirmasi.",
  },
  "journalFlow.back": { en: "Go back", id: "Kembali" },
  "journalFlow.posting": { en: "Posting…", id: "Memposting…" },
  "journalFlow.confirmPost": { en: "Post journal", id: "Posting jurnal" },
  "journalFlow.searchAccount": {
    en: "Search account by code or name",
    id: "Cari akun dengan kode atau nama",
  },
  "journalFlow.accountList": { en: "Account list", id: "Daftar akun" },
  "journalFlow.noAccountResults": {
    en: "No account matches this search.",
    id: "Tidak ada akun yang cocok.",
  },
  "journalFlow.lineLabel": { en: "Line {number}", id: "Baris {number}" },
  "journalFlow.guideEyebrow": { en: "A small reminder", id: "Pengingat singkat" },
  "journalFlow.guideTitle": { en: "Journal entries, gently", id: "Jurnal, dengan mudah" },
  "journalFlow.guideIntro": {
    en: "Three quick ideas make double-entry feel natural.",
    id: "Tiga ide singkat membuat jurnal berpasangan terasa alami.",
  },
  "journalFlow.guideStep1Title": { en: "Start with the story", id: "Mulai dari ceritanya" },
  "journalFlow.guideStep1": {
    en: "Date and a short memo tell you what happened, months from now.",
    id: "Tanggal dan memo singkat memberi tahu apa yang terjadi, berbulan-bulan kemudian.",
  },
  "journalFlow.guideStep2Title": { en: "Debit and credit", id: "Debit dan kredit" },
  "journalFlow.guideStep2": {
    en: "Assets and expenses grow on the debit side. Liabilities, equity and revenue grow on the credit side.",
    id: "Aset dan beban bertambah di sisi debit. Liabilitas, modal, dan pendapatan bertambah di sisi kredit.",
  },
  "journalFlow.guideStep3Title": { en: "Let it balance", id: "Seimbangkan" },
  "journalFlow.guideStep3": {
    en: "Total debit must equal total credit. The summary on the right updates as you type.",
    id: "Total debit harus sama dengan total kredit. Ringkasan di samping diperbarui saat Anda mengetik.",
  },
  "journalFlow.guideTip": {
    en: "Tip: add a line on the lighter side to close the gap, then include a short memo when it helps explain the entry.",
    id: "Tips: tambahkan baris di sisi yang lebih kecil untuk menutup selisih, lalu sertakan memo singkat bila membantu menjelaskan jurnal.",
  },
  "journalList.searchPlaceholder": {
    en: "Search journal, account or memo",
    id: "Cari jurnal, akun, atau memo",
  },
  "journalList.filterLabel": { en: "Filter journal status", id: "Saring status jurnal" },
  "journalList.filter.all": { en: "All", id: "Semua" },
  "journalList.filter.posted": { en: "Posted", id: "Diposting" },
  "journalList.filter.voided": { en: "Voided", id: "Dibatalkan" },
  "journalList.removeView": {
    en: "Remove saved view {name}",
    id: "Hapus tampilan tersimpan {name}",
  },
  "journalList.viewNamePlaceholder": { en: "Name this view…", id: "Beri nama tampilan ini…" },
  "journalList.save": { en: "Save", id: "Simpan" },
  "journalList.cancel": { en: "Cancel", id: "Batal" },
  "journalList.count": {
    en: "Showing {shown} of {total} journals",
    id: "Menampilkan {shown} dari {total} jurnal",
  },
  "journalList.saveView": { en: "Save this view", id: "Simpan tampilan ini" },
  "journalList.reset": { en: "Reset view", id: "Atur ulang tampilan" },
  "journalList.emptyFilter": {
    en: "No journals match this view.",
    id: "Tidak ada jurnal yang cocok dengan tampilan ini.",
  },
  "journalList.drawerEyebrow": { en: "Journal #{id}", id: "Jurnal #{id}" },
  "journalList.close": { en: "Close", id: "Tutup" },
  "journalList.voidedNotice": {
    en: "Voided — a reversing entry was posted.",
    id: "Dibatalkan — jurnal balik sudah diposting.",
  },
  "journalList.total": { en: "Journal total", id: "Total jurnal" },
  "journalList.drawerHint": {
    en: "The original entry stays in the ledger. Voiding creates a reversing entry; nothing is deleted.",
    id: "Jurnal asli tetap di buku besar. Pembatalan membuat jurnal balik; tidak ada yang dihapus.",
  },
  "journalSimple.modeLabel": { en: "Journal entry mode", id: "Mode input jurnal" },
  "journalSimple.simple": { en: "Simple", id: "Sederhana" },
  "journalSimple.accountant": { en: "Accountant", id: "Akuntan" },
  "journalSimple.simpleHint": {
    en: "Choose a common transaction. One amount fills both sides.",
    id: "Pilih transaksi umum. Satu nominal mengisi kedua sisi.",
  },
  "journalSimple.accountantHint": {
    en: "Full debit and credit lines, with additional lines when needed.",
    id: "Baris debit dan kredit lengkap, dengan tambahan baris bila perlu.",
  },
  "journalSimple.simpleUnavailable": {
    en: "Simple mode supports one debit line and one credit line with the same amount. Remove extra lines or match the amounts first.",
    id: "Mode sederhana mendukung satu baris debit dan satu baris kredit dengan nominal yang sama. Hapus baris tambahan atau samakan nominalnya dulu.",
  },
  "journalSimple.chooseTransaction": { en: "What kind of transaction?", id: "Transaksi apa ini?" },
  "journalSimple.chooseTransactionHint": {
    en: "Pick a preset or change the accounts below.",
    id: "Pilih salah satu preset atau ubah akun di bawah.",
  },
  "journalSimple.preset.collection": {
    en: "Receive a customer payment",
    id: "Terima pembayaran pelanggan",
  },
  "journalSimple.preset.income": {
    en: "Receive sales or service income",
    id: "Terima pendapatan usaha",
  },
  "journalSimple.preset.capital": { en: "Add owner capital", id: "Setor modal" },
  "journalSimple.preset.rent": { en: "Pay rent", id: "Bayar sewa" },
  "journalSimple.preset.utilities": {
    en: "Pay utilities",
    id: "Bayar listrik & telepon",
  },
  "journalSimple.preset.supplies": {
    en: "Buy office supplies",
    id: "Beli perlengkapan kantor",
  },
  "journalSimple.memo.collection": { en: "Customer payment", id: "Pembayaran pelanggan" },
  "journalSimple.memo.income": { en: "Sales income", id: "Pendapatan usaha" },
  "journalSimple.memo.capital": { en: "Owner capital", id: "Setoran modal" },
  "journalSimple.memo.rent": { en: "Rent payment", id: "Pembayaran sewa" },
  "journalSimple.memo.utilities": {
    en: "Utilities",
    id: "Listrik, air, dan telepon",
  },
  "journalSimple.memo.supplies": { en: "Office supplies", id: "Perlengkapan kantor" },
  "journalSimple.recent": {
    en: "Recently used account pairs",
    id: "Pasangan akun yang sering dipakai",
  },
  "journalSimple.recentAria": {
    en: "Use {debit} to {credit}, used {count} times",
    id: "Gunakan {debit} ke {credit}, dipakai {count} kali",
  },
  "journalSimple.recentCount": { en: "{count}x used", id: "{count}x dipakai" },
  "journalSimple.amount": { en: "Amount", id: "Nominal" },
  "journalSimple.amountHint": {
    en: "The same amount is posted to both accounts.",
    id: "Nominal yang sama dicatat pada kedua akun.",
  },
  "journalSimple.accounts": { en: "Accounts used", id: "Akun yang dipakai" },
  "journalSimple.chooseAccounts": { en: "Change accounts", id: "Ubah akun" },
  "journalSimple.hideAccounts": { en: "Done changing accounts", id: "Selesai ubah akun" },
  "journalSimple.noAccount": { en: "Not chosen yet", id: "Belum dipilih" },
  "journalSimple.debitIn": { en: "Money goes into", id: "Uang masuk ke" },
  "journalSimple.creditIn": { en: "Source of funds", id: "Sumber dana" },
  "journalSimple.debitOut": { en: "Used for", id: "Digunakan untuk" },
  "journalSimple.creditOut": { en: "Paid from", id: "Dibayar dari" },
  "journalSimple.debitOther": { en: "Destination account", id: "Akun tujuan" },
  "journalSimple.creditOther": { en: "Source account", id: "Akun sumber" },
  "draft.autosaved": {
    en: "This draft saves automatically in this browser.",
    id: "Draf ini disimpan otomatis di browser ini.",
  },
  "draft.restored": {
    en: "Draft restored. Continue editing or discard it.",
    id: "Draf dipulihkan. Lanjutkan atau buang draf ini.",
  },
  "draft.recentEyebrow": { en: "Saved drafts", id: "Draf tersimpan" },
  "draft.recentTitle": { en: "Continue where you left off", id: "Lanjutkan pekerjaan Anda" },
  "draft.invoiceTitle": { en: "Invoice draft", id: "Draf faktur" },
  "draft.journalTitle": { en: "Journal draft", id: "Draf jurnal" },
  "draft.noCustomer": { en: "No customer selected yet", id: "Pelanggan belum dipilih" },
  "draft.savedAt": { en: "Saved {time}", id: "Disimpan {time}" },
  "draft.resume": { en: "Continue", id: "Lanjutkan" },
  "draft.discard": { en: "Discard draft", id: "Buang draf" },
  "draft.discardConfirm": {
    en: "Discard this draft? This cannot be undone.",
    id: "Buang draf ini? Tindakan ini tidak bisa dibatalkan.",
  },
  "draft.leaveConfirm": {
    en: "You still have an unposted draft. Leave anyway? Your draft stays saved in this browser.",
    id: "Masih ada draf yang belum diposting. Tetap tinggalkan? Draf tetap tersimpan di browser ini.",
  },
  "invoiceFlow.next.issued": {
    en: "Invoice {number} is ready.",
    id: "Faktur {number} sudah siap.",
  },
  "invoiceFlow.next.view": { en: "View invoice", id: "Lihat faktur" },
  "invoiceFlow.next.payment": { en: "Record payment", id: "Catat pembayaran" },
  "invoiceFlow.next.new": { en: "Create another", id: "Buat lagi" },
  "invoiceFlow.newCustomer": { en: "New customer", id: "Pelanggan baru" },
  "invoiceFlow.newCustomerEyebrow": { en: "Quick add", id: "Tambah cepat" },
  "invoiceFlow.newCustomerTitle": { en: "New customer", id: "Pelanggan baru" },
  "invoiceFlow.newCustomerDescription": {
    en: "Add them now and they will be selected automatically on this invoice.",
    id: "Tambahkan sekarang dan pelanggan akan otomatis dipilih di faktur ini.",
  },
  "invoiceFlow.newCustomerSave": { en: "Save customer", id: "Simpan pelanggan" },
  "invoiceFlow.newCustomerSaving": { en: "Saving...", id: "Menyimpan..." },
  "invoiceFlow.termLabel": { en: "Payment term", id: "Tempo pembayaran" },
  "invoiceFlow.termDays": { en: "{days} days", id: "{days} hari" },
  "invoiceFlow.customDueDate": { en: "Custom due date", id: "Tanggal khusus" },
  "invoiceFlow.suggestions": {
    en: "Products & services you've used",
    id: "Produk & jasa yang pernah dipakai",
  },
  "invoiceFlow.suggestionsHint": {
    en: "Click to add a line. Everything stays editable.",
    id: "Klik untuk menambah baris. Semua masih bisa diubah.",
  },
  "invoiceFlow.suggestionAdd": {
    en: "Add {description} at {price}",
    id: "Tambahkan {description} seharga {price}",
  },
  "invoiceFlow.usedCount": { en: "{count}x used", id: "{count}x dipakai" },
  "invoiceFlow.stockItem": { en: "Stock", id: "Stok" },
  "invoiceFlow.eyebrow": { en: "Sales invoice", id: "Faktur penjualan" },
  "invoiceFlow.stepCustomer": { en: "Customer & dates", id: "Pelanggan & tanggal" },
  "invoiceFlow.helperCustomer": {
    en: "Choose who you are billing and when it is due.",
    id: "Pilih pelanggan yang ditagih dan kapan jatuh temponya.",
  },
  "invoiceFlow.stepLines": { en: "Invoice lines", id: "Baris faktur" },
  "invoiceFlow.helperLines": {
    en: "Describe what you sold, then set quantity, price and revenue account.",
    id: "Jelaskan yang Anda jual, lalu isi jumlah, harga, dan akun pendapatan.",
  },
  "invoiceFlow.lineLabel": { en: "Line {number}", id: "Baris {number}" },
  "invoiceFlow.stepReview": { en: "Review & issue", id: "Periksa & terbitkan" },
  "invoiceFlow.summaryHelp": {
    en: "Check the totals and PPN before the invoice is issued.",
    id: "Periksa total dan PPN sebelum faktur diterbitkan.",
  },
  "invoiceFlow.subtotal": { en: "Subtotal", id: "Subtotal" },
  "invoiceFlow.ppn": { en: "PPN", id: "PPN" },
  "invoiceFlow.total": { en: "Total", id: "Total" },
  "invoiceFlow.reviewButton": { en: "Review invoice", id: "Tinjau faktur" },
  "invoiceFlow.reviewEyebrow": { en: "Review before issuing", id: "Tinjau sebelum menerbitkan" },
  "invoiceFlow.reviewTitle": { en: "Ready to issue this invoice?", id: "Siap menerbitkan faktur ini?" },
  "invoiceFlow.reviewDescription": {
    en: "Check the customer, dates and lines. The invoice and its journal are recorded only when you confirm.",
    id: "Periksa pelanggan, tanggal, dan barisnya. Faktur dan jurnalnya dicatat hanya setelah Anda mengonfirmasi.",
  },
  "invoiceFlow.posting": { en: "Issuing...", id: "Menerbitkan..." },
  "invoiceFlow.error.incomplete": {
    en: "Complete the customer, dates and every line's quantity, price and revenue account.",
    id: "Lengkapi pelanggan, tanggal, serta jumlah, harga, dan akun pendapatan di setiap baris.",
  },
  "invoiceFlow.foreignNote": {
    en: "Foreign-currency amounts are converted to IDR when the invoice is issued.",
    id: "Nominal mata uang asing dikonversi ke IDR saat faktur diterbitkan.",
  },
  "invoiceFlow.dueDateHint": {
    en: "Shown on the invoice. It becomes overdue after this date.",
    id: "Tercantum di faktur. Faktur dianggap lewat jatuh tempo setelah tanggal ini.",
  },
  "invoiceFlow.ppnHint": {
    en: "PPN is calculated from the subtotal at this rate.",
    id: "PPN dihitung dari subtotal dengan tarif ini.",
  },
  "invoiceFlow.rateHint": {
    en: "Line prices stay in the chosen currency. IDR totals use the rate effective on this date.",
    id: "Harga baris tetap dalam mata uang pilihan. Total IDR memakai kurs yang berlaku pada tanggal ini.",
  },
  "invoiceValidation.title": {
    en: "Please complete these fields before reviewing:",
    id: "Lengkapi kolom berikut sebelum meninjau:",
  },
  "invoiceValidation.customer": { en: "Choose a customer.", id: "Pilih pelanggan." },
  "invoiceValidation.issueDate": { en: "Choose an issue date.", id: "Pilih tanggal terbit." },
  "invoiceValidation.dueDate": { en: "Choose a due date.", id: "Pilih tanggal jatuh tempo." },
  "invoiceValidation.dueDateAfterIssue": {
    en: "The due date cannot be earlier than the issue date.",
    id: "Tanggal jatuh tempo tidak boleh lebih awal dari tanggal terbit.",
  },
  "invoiceValidation.ppnRate": {
    en: "Enter a PPN rate greater than 0 and no more than 100.",
    id: "Masukkan tarif PPN lebih dari 0 dan tidak lebih dari 100.",
  },
  "invoiceValidation.noLines": {
    en: "Add at least one invoice line.",
    id: "Tambahkan minimal satu baris faktur.",
  },
  "invoiceValidation.description": {
    en: "Line {line}: add a description.",
    id: "Baris {line}: isi deskripsi.",
  },
  "invoiceValidation.quantity": {
    en: "Line {line}: quantity must be a whole number greater than zero.",
    id: "Baris {line}: jumlah harus bilangan bulat lebih dari nol.",
  },
  "invoiceValidation.unitPrice": {
    en: "Line {line}: enter a unit price greater than zero.",
    id: "Baris {line}: masukkan harga satuan lebih dari nol.",
  },
  "invoiceValidation.revenueAccount": {
    en: "Line {line}: choose a revenue account.",
    id: "Baris {line}: pilih akun pendapatan.",
  },
  "invoiceValidation.item": {
    en: "Line {line}: choose an inventory item.",
    id: "Baris {line}: pilih barang persediaan.",
  },
  "invoiceValidation.warehouse": {
    en: "Line {line}: choose a warehouse.",
    id: "Baris {line}: pilih gudang.",
  },
  "acctSales.reminder.send": { en: "Send reminder", id: "Kirim pengingat" },
  "acctSales.reminder.sending": { en: "Sending...", id: "Mengirim..." },
  "acctSales.reminder.sent": {
    en: "Reminder sent to {count} customer(s).",
    id: "Pengingat terkirim ke {count} pelanggan.",
  },
  "acctSales.reminder.skipped": {
    en: "{count} invoice(s) skipped: the customer has no valid email or the invoice is no longer open.",
    id: "{count} faktur dilewati: email pelanggan tidak valid atau faktur sudah tidak terbuka.",
  },
  "acctSales.reminder.noneSent": {
    en: "No reminder was sent. Check the customer email and invoice status.",
    id: "Tidak ada pengingat yang terkirim. Periksa email pelanggan dan status faktur.",
  },
  "acctSales.reminder.noEmail": {
    en: "Add a customer email before sending a reminder.",
    id: "Tambahkan email pelanggan sebelum mengirim pengingat.",
  },
  "acctSales.reminder.error.noInvoices": {
    en: "Choose at least one invoice.",
    id: "Pilih setidaknya satu faktur.",
  },
  "acctSales.reminder.message": {
    en: "Please arrange payment for invoice {number} for {amount}. The due date is {dueDate}. The invoice PDF is attached.",
    id: "Mohon segera melakukan pembayaran untuk faktur {number} sebesar {amount}. Tanggal jatuh tempo {dueDate}. Faktur dalam format PDF terlampir.",
  },
  "invoiceList.overdueReminder.title": {
    en: "{count} invoices are overdue",
    id: "{count} faktur lewat jatuh tempo",
  },
  "invoiceList.overdueReminder.hint": {
    en: "Send a reminder with the invoice PDF attached.",
    id: "Kirim pengingat dengan lampiran PDF faktur.",
  },
  "invoiceList.overdueReminder.sendAll": {
    en: "Send reminders to all",
    id: "Kirim pengingat ke semua",
  },
  "invoiceList.overdueReminder.confirm": {
    en: "Send payment reminders for {count} overdue invoices?",
    id: "Kirim pengingat pembayaran untuk {count} faktur yang lewat jatuh tempo?",
  },
  "invoiceList.markPaid": { en: "Mark as paid", id: "Tandai lunas" },
  "invoiceList.quickPayTitle": { en: "Record a payment", id: "Catat pembayaran" },
  "invoiceList.quickMarkPaidTitle": {
    en: "Mark invoice {number} as paid",
    id: "Tandai faktur {number} lunas",
  },
  "invoiceList.searchPlaceholder": {
    en: "Search invoice, customer or item",
    id: "Cari faktur, pelanggan, atau item",
  },
  "invoiceList.filterLabel": { en: "Filter invoice status", id: "Saring status faktur" },
  "invoiceList.filter.all": { en: "All", id: "Semua" },
  "invoiceList.filter.open": { en: "Open", id: "Terbuka" },
  "invoiceList.filter.overdue": { en: "Overdue", id: "Lewat jatuh tempo" },
  "invoiceList.filter.paid": { en: "Paid", id: "Lunas" },
  "invoiceList.filter.voided": { en: "Voided", id: "Dibatalkan" },
  "invoiceList.count": {
    en: "Showing {shown} of {total} invoices",
    id: "Menampilkan {shown} dari {total} faktur",
  },
  "invoiceList.saveView": { en: "Save this view", id: "Simpan tampilan ini" },
  "invoiceList.viewNamePlaceholder": { en: "Name this view…", id: "Beri nama tampilan ini…" },
  "invoiceList.save": { en: "Save", id: "Simpan" },
  "invoiceList.cancel": { en: "Cancel", id: "Batal" },
  "invoiceList.removeView": {
    en: "Remove saved view {name}",
    id: "Hapus tampilan tersimpan {name}",
  },
  "invoiceList.reset": { en: "Reset view", id: "Atur ulang tampilan" },
  "invoiceList.emptyFilter": {
    en: "No invoices match this view.",
    id: "Tidak ada faktur yang cocok dengan tampilan ini.",
  },
};
