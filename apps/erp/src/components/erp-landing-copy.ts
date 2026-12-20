import type { Lang } from "@nalara/i18n";

/**
 * Copy for the ERP-owned landing page at erp.nalarafinansial.com.
 *
 * This page is deliberately product-led and stays in the ERP's System
 * layer: the language of the app itself, not the Signal layer used by
 * nalarafinansial.com. It never mentions a sibling product. Company
 * context links back to the apex site.
 *
 * Voice rules: clear, warm, steady, honest. One idea per sentence. Facts
 * first, hype never. One language at a time. No em dashes in customer
 * facing copy.
 */

export type ErpFeatureKey = "ledger" | "sales" | "inventory" | "tax" | "budget" | "desktop";
export type ErpModuleKey =
  | "sales"
  | "purchases"
  | "accounting"
  | "reports"
  | "inventory"
  | "payroll"
  | "tax"
  | "budgeting"
  | "sync";
export type ErpCoaKey = "umum" | "jasa" | "dagang" | "manufaktur" | "koperasi";

export type ErpLandingCopy = {
  seo: { title: string; description: string };
  nav: {
    aria: string;
    links: { label: string; href: string }[];
    login: string;
    signup: string;
    menu: string;
    close: string;
  };
  hero: {
    eyebrow: string;
    titleLead: string;
    titleAccent: string;
    body: string;
    primaryCta: string;
    secondaryCta: string;
    note: string;
  };
  preview: {
    alt: string;
    company: string;
    section: string;
    nav: string[];
    greeting: string;
    subtitle: string;
    period: string;
    cards: { label: string; value: string; detail: string; tone: "positive" | "warning" }[];
    chartTitle: string;
    chartY: string[];
    chartX: string[];
    legendActual: string;
    legendForecast: string;
    tableTitle: string;
    tableColumns: string[];
    rows: { code: string; description: string; amount: string; status: string; tone: "positive" | "warning" }[];
  };
  stats: { value: string; label: string }[];
  features: {
    label: string;
    heading: string;
    body: string;
    items: { key: ErpFeatureKey; title: string; body: string; tags: string[] }[];
  };
  workflow: {
    label: string;
    heading: string;
    body: string;
    steps: { number: string; title: string; body: string }[];
  };
  modules: {
    label: string;
    heading: string;
    body: string;
    items: { key: ErpModuleKey; title: string; body: string }[];
  };
  accounts: {
    label: string;
    heading: string;
    body: string;
    items: { key: ErpCoaKey; title: string; body: string }[];
  };
  company: {
    label: string;
    heading: string;
    body: string;
    cta: string;
    href: string;
  };
  cta: {
    heading: string;
    body: string;
    primary: string;
    secondary: string;
    note: string;
  };
  footer: {
    tagline: string;
    columns: { title: string; links: { label: string; href: string }[] }[];
    builtIn: string;
    rights: string;
  };
};

/** Copy that describes the illustrative dashboard preview. */
const idPreview: ErpLandingCopy["preview"] = {
  alt: "Pratinjau dasbor Nalara ERP dengan ringkasan kas, piutang, dan transaksi terakhir.",
  company: "CV Sumber Rejeki",
  section: "Ringkasan",
  nav: ["Ringkasan", "Akuntansi", "Anggaran", "Proyek"],
  greeting: "Selamat pagi, Rina.",
  subtitle: "Ini ringkasan bisnis Anda hari ini.",
  period: "Desember 2026",
  cards: [
    { label: "Kas tersedia", value: "Rp 284.500.000", detail: "+8,2%", tone: "positive" },
    { label: "Piutang", value: "Rp 47.300.000", detail: "3 jatuh tempo", tone: "warning" },
    { label: "Laba kotor", value: "31,4%", detail: "+1,1 poin", tone: "positive" },
  ],
  chartTitle: "Arus kas · 30 hari",
  chartY: ["Rp 300 jt", "Rp 200 jt", "Rp 100 jt", "Rp 0"],
  chartX: ["1 Des", "15 Des", "30 Des"],
  legendActual: "Kas aktual",
  legendForecast: "Proyeksi",
  tableTitle: "Transaksi terakhir",
  tableColumns: ["No. bukti", "Keterangan", "Nominal", "Status"],
  rows: [
    {
      code: "INV-2026-412",
      description: "Penjualan grosir · Toko Berkah Jaya",
      amount: "Rp 14.250.000",
      status: "Jatuh tempo",
      tone: "warning",
    },
    {
      code: "PO-2026-881",
      description: "Pembelian stok · PT Sumber Pangan",
      amount: "Rp 68.400.000",
      status: "Diterima",
      tone: "positive",
    },
    {
      code: "TRX-2026-114",
      description: "Pelunasan piutang · CV Makmur Sentosa",
      amount: "Rp 9.750.000",
      status: "Lunas",
      tone: "positive",
    },
  ],
};

const enPreview: ErpLandingCopy["preview"] = {
  alt: "Preview of the Nalara ERP dashboard with cash, receivables, and recent transactions.",
  company: "CV Sumber Rejeki",
  section: "Overview",
  nav: ["Overview", "Accounting", "Budget", "Projects"],
  greeting: "Good morning, Rina.",
  subtitle: "Here is where your business stands today.",
  period: "December 2026",
  cards: [
    { label: "Cash available", value: "Rp 284,500,000", detail: "+8.2%", tone: "positive" },
    { label: "Receivables", value: "Rp 47,300,000", detail: "3 due", tone: "warning" },
    { label: "Gross margin", value: "31.4%", detail: "+1.1 pts", tone: "positive" },
  ],
  chartTitle: "Cash flow · 30 days",
  chartY: ["Rp 300m", "Rp 200m", "Rp 100m", "Rp 0"],
  chartX: ["1 Dec", "15 Dec", "30 Dec"],
  legendActual: "Actual cash",
  legendForecast: "Forecast",
  tableTitle: "Recent transactions",
  tableColumns: ["Reference", "Description", "Amount", "Status"],
  rows: [
    {
      code: "INV-2026-412",
      description: "Wholesale sale · Toko Berkah Jaya",
      amount: "Rp 14,250,000",
      status: "Due",
      tone: "warning",
    },
    {
      code: "PO-2026-881",
      description: "Stock purchase · PT Sumber Pangan",
      amount: "Rp 68,400,000",
      status: "Received",
      tone: "positive",
    },
    {
      code: "TRX-2026-114",
      description: "Receivable settlement · CV Makmur Sentosa",
      amount: "Rp 9,750,000",
      status: "Paid",
      tone: "positive",
    },
  ],
};

export const ERP_LANDING_COPY: Record<Lang, ErpLandingCopy> = {
  id: {
    seo: {
      title: "Nalara ERP | Satu buku besar untuk seluruh bisnis Anda",
      description:
        "ERP web desktop-first untuk UMKM Indonesia. Penjualan, pembelian, stok, kas, pajak, dan laporan keuangan dalam satu buku besar berpasangan.",
    },
    nav: {
      aria: "Navigasi utama",
      links: [
        { label: "Fitur", href: "#features" },
        { label: "Alur kerja", href: "#workflow" },
        { label: "Modul", href: "#modules" },
        { label: "Bagan Akun", href: "#accounts" },
        { label: "Harga", href: "/pricing" },
      ],
      login: "Masuk",
      signup: "Mulai gratis",
      menu: "Buka menu",
      close: "Tutup menu",
    },
    hero: {
      eyebrow: "ERP web untuk UMKM Indonesia",
      titleLead: "Satu buku besar",
      titleAccent: "untuk seluruh bisnis Anda.",
      body: "Catat penjualan, pembelian, stok, kas, dan pajak di satu tempat. Setiap transaksi masuk ke buku besar, jadi laporan dan posisi kas selalu mengikuti kenyataan.",
      primaryCta: "Mulai gratis",
      secondaryCta: "Masuk ke ERP",
      note: "Bahasa Indonesia dan English. Dibuat untuk layar desktop.",
    },
    preview: idPreview,
    stats: [
      { value: "1", label: "Buku besar berpasangan" },
      { value: "5", label: "Template Bagan Akun" },
      { value: "2", label: "Bahasa antarmuka" },
      { value: "1280–1920+", label: "Lebar layar desktop" },
    ],
    features: {
      label: "Fitur",
      heading: "Dari transaksi ke laporan, dalam satu alur.",
      body: "Nalara ERP menyatukan pekerjaan harian dengan pembukuan. Tidak perlu mengetik ulang angka di spreadsheet.",
      items: [
        {
          key: "ledger",
          title: "Buku besar berpasangan",
          body: "Setiap faktur, tagihan, dan jurnal masuk ke buku besar yang sama. Laporan keuangan disusun dari data itu.",
          tags: ["Jurnal", "Buku besar", "Laporan keuangan"],
        },
        {
          key: "sales",
          title: "Penjualan dan pembelian",
          body: "Faktur, penawaran, tagihan, pesanan pembelian, dan klaim biaya tercatat rapi dengan status yang jelas.",
          tags: ["Faktur", "Tagihan", "Klaim biaya"],
        },
        {
          key: "inventory",
          title: "Persediaan yang terhubung",
          body: "Stok per gudang dan mutasi barang mengikuti transaksi. Angka persediaan tidak lagi hidup di file terpisah.",
          tags: ["Gudang", "Stok", "Mutasi"],
        },
        {
          key: "tax",
          title: "Pajak Indonesia di alur kerja",
          body: "PPN, PPh 21, PPh 23, dan PPh Final UMKM dihitung di transaksi yang sama.",
          tags: ["PPN", "PPh 21", "PPh Final"],
        },
        {
          key: "budget",
          title: "Anggaran dan proyek",
          body: "Anggaran tahunan, anggaran proyek, dan roll-up perusahaan dibaca dari buku besar yang sama.",
          tags: ["Anggaran", "Proyek", "Roll-up"],
        },
        {
          key: "desktop",
          title: "Cepat di desktop",
          body: "Dibuat untuk layar lebar, tabel multi-kolom, dan entri data dengan keyboard.",
          tags: ["Desktop-first", "Keyboard", "Tabular"],
        },
      ],
    },
    workflow: {
      label: "Alur kerja",
      heading: "Tiga langkah. Satu sumber angka.",
      body: "Setiap perubahan tercatat, diposting, dan bisa ditelusuri.",
      steps: [
        { number: "01", title: "Catat", body: "Buat faktur, tagihan, klaim biaya, atau jurnal." },
        { number: "02", title: "Posting", body: "Nalara ERP menyusun jurnal berpasangan dan memperbarui buku besar." },
        { number: "03", title: "Baca", body: "Lihat arus kas, laba rugi, neraca, dan persediaan dari data yang sama." },
      ],
    },
    modules: {
      label: "Modul",
      heading: "Ruang kerja untuk setiap bagian bisnis.",
      body: "Gunakan yang Anda butuhkan. Semua modul berbicara ke buku besar yang sama.",
      items: [
        { key: "sales", title: "Penjualan", body: "Faktur, penawaran, nota kredit, dan pelaporan Coretax." },
        { key: "purchases", title: "Pembelian", body: "Tagihan, pesanan pembelian, dan klaim biaya." },
        { key: "accounting", title: "Akuntansi", body: "Jurnal, buku besar, rekonsiliasi bank, dan aset tetap." },
        { key: "reports", title: "Laporan", body: "Laporan keuangan dan arus kas." },
        { key: "inventory", title: "Persediaan", body: "Item, gudang, stok, dan mutasi." },
        { key: "payroll", title: "Gaji", body: "Data karyawan dan proses penggajian." },
        { key: "tax", title: "Pajak & pembayaran", body: "PPh Final UMKM, pengaturan pajak, dan QRIS." },
        { key: "budgeting", title: "Anggaran & proyek", body: "Anggaran tahunan, proyek, dan roll-up perusahaan." },
        { key: "sync", title: "Sinkronisasi", body: "Penyelesaian marketplace dan pengiriman." },
      ],
    },
    accounts: {
      label: "Bagan Akun",
      heading: "Bagan Akun yang mengikuti bentuk bisnis Anda.",
      body: "Pilih template saat mendaftar. Setiap akun tetap bisa diubah atau ditambah.",
      items: [
        { key: "umum", title: "Umum", body: "Titik awal yang seimbang untuk usaha apa pun." },
        { key: "jasa", title: "Jasa", body: "Untuk konsultan, agensi, dan studio. Tanpa akun persediaan." },
        { key: "dagang", title: "Dagang", body: "Untuk toko dan distributor. Termasuk akun retur pembelian dan penjualan." },
        { key: "manufaktur", title: "Manufaktur", body: "Bahan baku, barang dalam proses, dan barang jadi dengan biaya pabrik terpisah." },
        { key: "koperasi", title: "Koperasi", body: "Simpanan pokok, simpanan wajib, dan SHU." },
      ],
    },
    company: {
      label: "Nalara Finansial",
      heading: "Kenali perusahaan di balik Nalara ERP.",
      body: "Nalara Finansial membangun perangkat keuangan yang jernih untuk UMKM Indonesia. Baca cerita, prinsip, dan standar kerja kami di situs perusahaan.",
      cta: "Kunjungi nalarafinansial.com",
      href: "https://nalarafinansial.com/",
    },
    cta: {
      heading: "Siap melihat angka yang sebenarnya?",
      body: "Mulai dari perusahaan baru atau masuk ke akun Anda.",
      primary: "Buat akun gratis",
      secondary: "Masuk",
      note: "Tanpa kartu kredit. Bahasa Indonesia dan English.",
    },
    footer: {
      tagline: "ERP web untuk UMKM Indonesia. Satu buku besar untuk penjualan, pembelian, stok, kas, dan pajak.",
      columns: [
        {
          title: "Produk",
          links: [
            { label: "Fitur", href: "#features" },
            { label: "Alur kerja", href: "#workflow" },
            { label: "Modul", href: "#modules" },
            { label: "Bagan Akun", href: "#accounts" },
            { label: "Harga", href: "/pricing" },
          ],
        },
        {
          title: "Akun",
          links: [
            { label: "Masuk", href: "/login" },
            { label: "Buat akun", href: "/signup" },
          ],
        },
        {
          title: "Perusahaan",
          links: [
            { label: "Tentang Nalara Finansial", href: "https://nalarafinansial.com/#about" },
            { label: "Kontak", href: "https://nalarafinansial.com/#contact" },
            { label: "Situs perusahaan", href: "https://nalarafinansial.com/" },
          ],
        },
      ],
      builtIn: "Dibangun di Indonesia.",
      rights: "© 2026 Nalara Finansial. The Ledger Edition.",
    },
  },
  en: {
    seo: {
      title: "Nalara ERP | One ledger for your whole business",
      description:
        "Desktop-first web ERP for Indonesian UMKM. Sales, purchases, stock, cash, tax, and financial statements in one double-entry ledger.",
    },
    nav: {
      aria: "Main navigation",
      links: [
        { label: "Features", href: "#features" },
        { label: "Workflow", href: "#workflow" },
        { label: "Modules", href: "#modules" },
        { label: "Chart of accounts", href: "#accounts" },
        { label: "Pricing", href: "/pricing" },
      ],
      login: "Sign in",
      signup: "Start free",
      menu: "Open menu",
      close: "Close menu",
    },
    hero: {
      eyebrow: "Web ERP for Indonesian UMKM",
      titleLead: "One ledger for",
      titleAccent: "your whole business.",
      body: "Record sales, purchases, stock, cash, and tax in one place. Every transaction reaches the ledger, so your reports and cash position keep up with reality.",
      primaryCta: "Start free",
      secondaryCta: "Sign in to ERP",
      note: "Bahasa Indonesia and English. Built for desktop screens.",
    },
    preview: enPreview,
    stats: [
      { value: "1", label: "Double-entry ledger" },
      { value: "5", label: "Chart of accounts templates" },
      { value: "2", label: "Interface languages" },
      { value: "1280–1920+", label: "Desktop screen width" },
    ],
    features: {
      label: "Features",
      heading: "From transaction to report, in one flow.",
      body: "Nalara ERP joins daily operations to bookkeeping. No retyping numbers in spreadsheets.",
      items: [
        {
          key: "ledger",
          title: "Double-entry ledger",
          body: "Every invoice, bill, and journal lands in the same ledger. Financial statements are built from that data.",
          tags: ["Journal", "General ledger", "Financial statements"],
        },
        {
          key: "sales",
          title: "Sales and purchases",
          body: "Invoices, quotes, bills, purchase orders, and expense claims stay organised with clear status.",
          tags: ["Invoices", "Bills", "Expense claims"],
        },
        {
          key: "inventory",
          title: "Inventory that stays connected",
          body: "Stock by warehouse and item movements follow transactions. Inventory numbers no longer live in a separate file.",
          tags: ["Warehouses", "Stock", "Movements"],
        },
        {
          key: "tax",
          title: "Indonesian tax in the workflow",
          body: "VAT, PPh 21, PPh 23, and PPh Final UMKM are calculated on the same transactions.",
          tags: ["VAT", "PPh 21", "PPh Final"],
        },
        {
          key: "budget",
          title: "Budgets and projects",
          body: "Annual budgets, project budgets, and the company-wide roll-up read from the same ledger.",
          tags: ["Budget", "Projects", "Roll-up"],
        },
        {
          key: "desktop",
          title: "Fast on the desktop",
          body: "Built for wide screens, multi-column tables, and keyboard data entry.",
          tags: ["Desktop-first", "Keyboard", "Tabular"],
        },
      ],
    },
    workflow: {
      label: "Workflow",
      heading: "Three steps. One source of numbers.",
      body: "Every change is recorded, posted, and traceable.",
      steps: [
        { number: "01", title: "Record", body: "Create an invoice, bill, expense claim, or journal." },
        { number: "02", title: "Post", body: "Nalara ERP builds the double-entry journal and updates the ledger." },
        { number: "03", title: "Read", body: "See cash flow, profit and loss, balance sheet, and inventory from the same data." },
      ],
    },
    modules: {
      label: "Modules",
      heading: "A workspace for every part of the business.",
      body: "Use what you need. Every module speaks to the same ledger.",
      items: [
        { key: "sales", title: "Sales", body: "Invoices, quotes, credit notes, and Coretax reporting." },
        { key: "purchases", title: "Purchases", body: "Bills, purchase orders, and expense claims." },
        { key: "accounting", title: "Accounting", body: "Journal entries, general ledger, bank reconciliation, and fixed assets." },
        { key: "reports", title: "Reports", body: "Financial statements and cash flow." },
        { key: "inventory", title: "Inventory", body: "Items, warehouses, stock, and movements." },
        { key: "payroll", title: "Payroll", body: "Employee data and payroll runs." },
        { key: "tax", title: "Tax & payments", body: "PPh Final UMKM, tax settings, and QRIS." },
        { key: "budgeting", title: "Budget & projects", body: "Annual budgets, projects, and the company-wide roll-up." },
        { key: "sync", title: "Sync", body: "Marketplace and delivery settlements." },
      ],
    },
    accounts: {
      label: "Chart of accounts",
      heading: "A chart of accounts that follows your business.",
      body: "Choose a template at sign-up. Every account can still be changed or added.",
      items: [
        { key: "umum", title: "General", body: "A balanced starting point for any business." },
        { key: "jasa", title: "Services", body: "For consultancies, agencies, and studios. No inventory accounts." },
        { key: "dagang", title: "Trading", body: "For shops and distributors. Includes purchase and sales return accounts." },
        { key: "manufaktur", title: "Manufacturing", body: "Raw materials, work in process, and finished goods, with factory overhead tracked separately." },
        { key: "koperasi", title: "Cooperative", body: "Member capital and SHU, with accounts built for cooperatives." },
      ],
    },
    company: {
      label: "Nalara Finansial",
      heading: "Meet the company behind Nalara ERP.",
      body: "Nalara Finansial builds clear financial tools for Indonesian small and medium businesses. Read our story, principles, and working standards on the company site.",
      cta: "Visit nalarafinansial.com",
      href: "https://nalarafinansial.com/",
    },
    cta: {
      heading: "Ready to see the real numbers?",
      body: "Start with a new company or sign in to your account.",
      primary: "Create a free account",
      secondary: "Sign in",
      note: "No credit card. Bahasa Indonesia and English.",
    },
    footer: {
      tagline: "Web ERP for Indonesian UMKM. One ledger for sales, purchases, stock, cash, and tax.",
      columns: [
        {
          title: "Product",
          links: [
            { label: "Features", href: "#features" },
            { label: "Workflow", href: "#workflow" },
            { label: "Modules", href: "#modules" },
            { label: "Chart of accounts", href: "#accounts" },
            { label: "Pricing", href: "/pricing" },
          ],
        },
        {
          title: "Account",
          links: [
            { label: "Sign in", href: "/login" },
            { label: "Create account", href: "/signup" },
          ],
        },
        {
          title: "Company",
          links: [
            { label: "About Nalara Finansial", href: "https://nalarafinansial.com/#about" },
            { label: "Contact", href: "https://nalarafinansial.com/#contact" },
            { label: "Company site", href: "https://nalarafinansial.com/" },
          ],
        },
      ],
      builtIn: "Built in Indonesia.",
      rights: "© 2026 Nalara Finansial. The Ledger Edition.",
    },
  },
};
