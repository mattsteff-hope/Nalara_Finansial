import type { Lang } from "@nalara/i18n";

/**
 * Public landing-page copy, kept in one place so the English and Bahasa
 * Indonesia versions stay aligned section by section. The About section is
 * the approved company profile from the 2026-12-17 landing-page brief, with
 * the shorter version shown at compact breakpoints as that brief instructs.
 *
 * Voice rules from Brand Book Vol. 02, "The Ledger Edition": clear, warm,
 * steady, honest. One idea per sentence. Facts first, hype never. One
 * language at a time. No em dashes in customer-facing copy.
 */

export type MarketingFeatureKey = "ledger" | "tax" | "language";
export type MarketingPillarKey = "integrity" | "excellence" | "prudence";

export type MarketingCopy = {
  seo: { title: string; description: string };
  language: { label: string; switchTo: string };
  nav: {
    links: { label: string; href: string }[];
    login: string;
    signup: string;
    openMenu: string;
    closeMenu: string;
  };
  picker: {
    titleSignup: string;
    titleLogin: string;
    subSignup: string;
    subLogin: string;
    close: string;
    erpTagline: string;
    posTagline: string;
    noteSignup: string;
    noteLogin: string;
  };
  hero: {
    eyebrow: string;
    title1: string;
    titleEm: string;
    body: string;
    primaryCta: string;
    secondaryCta: string;
    illustrationCaption: string;
  };
  products: {
    label: string;
    headline: string;
    intro: string;
    quote: string;
    erp: {
      badge: string;
      tag: string;
      name: string;
      description: string;
      bullets: string[];
      modulesLabel: string;
      modules: { name: string; detail: string }[];
      cta: string;
      host: string;
    };
    pos: {
      badge: string;
      tag: string;
      name: string;
      description: string;
      bullets: string[];
      note: string;
      cta: string;
      host: string;
    };
  };
  platform: {
    label: string;
    headline: string;
    intro: string;
    features: { key: MarketingFeatureKey; title: string; description: string }[];
  };
  pillars: {
    label: string;
    headline: string;
    intro: string;
    testLabel: string;
    inPracticeLabel: string;
    bannerLeft: string;
    bannerRight: string;
    items: {
      key: MarketingPillarKey;
      numeral: string;
      name: string;
      built: string;
      practice: string;
      test: string;
      bullets: string[];
    }[];
  };
  stats: { value: string; label: string }[];
  about: {
    label: string;
    headline: string;
    main: string[];
    short: string;
    cta: string;
  };
  cta: {
    headline: string;
    body: string;
    primary: string;
    secondary: string;
    note: string;
  };
  footer: {
    tagline: string;
    columns: { title: string; links: { label: string; href?: string }[] }[];
    builtIn: string;
    rights: string;
  };
};

/** Language names are endonyms so each version of the switch reads naturally. */
export const LANGUAGE_NAMES: Record<Lang, string> = {
  en: "English",
  id: "Bahasa Indonesia",
};

const EN: MarketingCopy = {
  seo: {
    title: "Nalara Finansial | Web ERP for Indonesian UMKM",
    description:
      "Nalara Finansial is a desktop-first web ERP for Indonesian UMKM. One double-entry ledger connects sales, purchasing, stock, cash and accounting.",
  },
  language: { label: "Language", switchTo: "Switch to" },
  nav: {
    links: [
      { label: "Products", href: "#products" },
      { label: "Pricing", href: "/pricing" },
      { label: "Platform", href: "#solutions" },
      { label: "Standards", href: "#pillars" },
      { label: "About", href: "#about" },
      { label: "Contact", href: "#contact" },
    ],
    login: "Log In",
    signup: "Sign Up",
    openMenu: "Open navigation menu",
    closeMenu: "Close navigation menu",
  },
  picker: {
    titleSignup: "Which product is this for?",
    titleLogin: "Where do you want to log in?",
    subSignup: "Nalara Finansial is two products sharing one ledger. Pick the one that matches your business.",
    subLogin: "Pick the product your account lives in.",
    close: "Close",
    erpTagline: "The main ledger: sales, purchasing, stock, cash and accounting",
    posTagline: "The counter: tables, kitchen display, menu and loyalty",
    noteSignup: "Running both? Create a company in each. Both products share one chart of accounts.",
    noteLogin: "Running both? Log in to each separately. Both products share one chart of accounts.",
  },
  hero: {
    eyebrow: "Desktop-first web ERP for Indonesian UMKM",
    title1: "Never guess your",
    titleEm: "cash position.",
    body: "Nalara Finansial is the desktop-first web ERP for Indonesian UMKM. One double-entry ledger connects sales, purchasing, stock, cash and accounting.",
    primaryCta: "Start Free Trial",
    secondaryCta: "See Products",
    illustrationCaption: "The Current",
  },
  products: {
    label: "Products",
    headline: "One ledger. Every workflow.",
    intro:
      "Nalara ERP runs sales, purchasing, stock, cash and accounting on one double-entry ledger. Nalara POS runs the counter beside it.",
    quote: "The trade changes. The truth does not.",
    erp: {
      badge: "Live",
      tag: "For the whole business",
      name: "Nalara ERP",
      description:
        "The main ledger. Sales, purchasing, stock, cash and accounting share one double-entry ledger, so owners and their teams work from the same numbers.",
      bullets: [
        "One ledger for sales, purchasing, stock, cash and accounting.",
        "Payroll, budgets and projects on the Growth plan.",
        "Indonesian tax workflows.",
        "Bahasa Indonesia with a one-click switch to English.",
      ],
      modulesLabel: "Inside Nalara ERP",
      modules: [
        { name: "Sales and invoicing", detail: "Invoices, customers and payments" },
        { name: "Purchasing and bills", detail: "Suppliers, bills and payments" },
        { name: "Inventory", detail: "Stock, movements and cost of goods" },
        { name: "Accounting and reports", detail: "One double-entry ledger and financial statements" },
        { name: "Growth modules", detail: "Payroll, budgets and projects" },
      ],
      cta: "Sign up for ERP",
      host: "erp.nalarafinansial.com",
    },
    pos: {
      badge: "Live",
      tag: "At the counter",
      name: "Nalara POS",
      description:
        "A separate point of sale for restaurants, cafes and warungs: table and floor management, a live kitchen display, menu and loyalty. Every sale posts into the same books as the ERP.",
      bullets: [
        "Table and floor management",
        "Kitchen display",
        "Menu and loyalty",
        "One ledger shared with ERP",
      ],
      note: "A separate product. The same ledger.",
      cta: "Sign up for POS",
      host: "pos.nalarafinansial.com",
    },
  },
  platform: {
    label: "Platform",
    headline: "One ledger. Local by design.",
    intro:
      "The operational work and the financial record share one system. Indonesian tax workflows and a bilingual interface are part of the platform.",
    features: [
      {
        key: "ledger",
        title: "One double-entry ledger",
        description:
          "Sales, purchasing, stock, cash and accounting share one ledger. Owners and teams work from the same numbers.",
      },
      {
        key: "tax",
        title: "Indonesian tax workflows",
        description: "Indonesian tax calculations, including PPh 21, PPh 23 and PPh 4(2).",
      },
      {
        key: "language",
        title: "Two languages. One voice.",
        description: "Bahasa Indonesia first. English is always one click away. One language at a time.",
      },
    ],
  },
  pillars: {
    label: "The operating standards",
    headline: "Three tests for every decision.",
    intro:
      "We measure every product feature, pricing tier and customer conversation against three operating standards.",
    testLabel: "The test",
    inPracticeLabel: "In practice",
    bannerLeft: "Every feature. Every price. Every conversation.",
    bannerRight: "One standard, held three ways.",
    items: [
      {
        key: "integrity",
        numeral: "I",
        name: "Integrity",
        built: "Built on",
        practice:
          "Financial data is a matter of trust. We report numbers honestly and price our software transparently.",
        test: "Can we defend this number and this price in plain language?",
        bullets: [
          "Flat, clear pricing with zero hidden fees.",
          "Indonesian tax calculations, including PPh 21, PPh 23 and PPh Final UMKM.",
        ],
      },
      {
        key: "excellence",
        numeral: "II",
        name: "Excellence",
        built: "Delivered with",
        practice: "We engineer software with the same rigor as enterprise systems, without corporate bloat.",
        test: "Does it remove friction without adding bloat?",
        bullets: [
          "Fast, desktop-first web ERP architecture.",
          "Payroll, budgets and projects on the Growth plan, on the same ledger.",
        ],
      },
      {
        key: "prudence",
        numeral: "III",
        name: "Prudence",
        built: "Guided by",
        practice:
          "We build sound judgment into daily operations. Plan for a slow month while you manage a busy one.",
        test: "What happens if next month is slower?",
        bullets: [
          "Real-time HPP (COGS) tracking.",
          "Early cash-gap warnings before shortfalls become emergencies.",
        ],
      },
    ],
  },
  stats: [
    { value: "14", label: "day Growth trial" },
    { value: "1", label: "double-entry ledger" },
    { value: "ID · EN", label: "languages, one click apart" },
    { value: "2", label: "products, one ledger" },
  ],
  about: {
    label: "About Nalara Finansial",
    headline: "Built for how your business works.",
    main: [
      "Nalara Finansial is a desktop-first web ERP for Indonesian UMKM owners who have outgrown manual ledgers and generic bookkeeping apps. It gives them the operational control and financial clarity large corporations take for granted. Sales, purchasing, stock, cash and accounting share one double-entry ledger, so owners and their teams work from the same numbers.",
      "Sales, purchasing, stock, cash and accounting share one double-entry ledger, so owners and their teams work from the same numbers. Payroll, budgets and projects are available on the Growth plan. The interface runs in Bahasa Indonesia, with a one-click switch to English.",
    ],
    short:
      "Nalara Finansial is a desktop-first web ERP for Indonesian UMKM owners who have outgrown manual ledgers and generic bookkeeping apps. One double-entry ledger connects sales, purchasing, stock, cash and accounting, with payroll, budgets and projects on the Growth plan.",
    cta: "Start Free Trial",
  },
  cta: {
    headline: "Ready to see your business clearly?",
    body: "Join Indonesian UMKM owners who stopped guessing and started reasoning about their finances. Start your free trial, no credit card required.",
    primary: "Start Free Trial",
    secondary: "Log In",
    note: "No hidden fees. What you see in your dashboard is what you pay.",
  },
  footer: {
    tagline:
      "Reasoned finance and practical ERP for Indonesian UMKM. We write it plainly. We build it precisely.",
    columns: [
      {
        title: "Products",
        links: [
      { label: "Nalara ERP", href: "#erp" },
      { label: "Nalara POS", href: "#pos" },
      { label: "Pricing", href: "/pricing" },
          { label: "Platform", href: "#solutions" },
        ],
      },
      {
        title: "Company",
        links: [
          { label: "About Nalara Finansial", href: "#about" },
          { label: "Standards", href: "#pillars" },
          { label: "Contact", href: "#contact" },
        ],
      },
      {
        title: "Resources",
        links: [
          { label: "Help Center" },
          { label: "Documentation" },
          { label: "API Reference" },
          { label: "Community" },
        ],
      },
      {
        title: "Legal",
        links: [
          { label: "Privacy Policy" },
          { label: "Terms of Service" },
          { label: "Cookie Policy" },
          { label: "Security" },
        ],
      },
    ],
    builtIn: "Built in Indonesia",
    rights: "All rights reserved.",
  },
};

const ID: MarketingCopy = {
  seo: {
    title: "Nalara Finansial | ERP web untuk UMKM Indonesia",
    description:
      "Nalara Finansial adalah ERP web yang mengutamakan desktop untuk UMKM Indonesia. Satu buku besar berpasangan menghubungkan penjualan, pembelian, stok, kas, dan akuntansi.",
  },
  language: { label: "Bahasa", switchTo: "Ganti ke" },
  nav: {
    links: [
      { label: "Produk", href: "#products" },
      { label: "Harga", href: "/pricing" },
      { label: "Platform", href: "#solutions" },
      { label: "Standar", href: "#pillars" },
      { label: "Tentang", href: "#about" },
      { label: "Kontak", href: "#contact" },
    ],
    login: "Masuk",
    signup: "Daftar",
    openMenu: "Buka menu navigasi",
    closeMenu: "Tutup menu navigasi",
  },
  picker: {
    titleSignup: "Produk mana yang Anda butuhkan?",
    titleLogin: "Di produk mana Anda ingin masuk?",
    subSignup: "Nalara Finansial adalah dua produk dengan satu buku besar. Pilih yang sesuai dengan bisnis Anda.",
    subLogin: "Pilih produk tempat akun Anda terdaftar.",
    close: "Tutup",
    erpTagline: "Buku besar utama: penjualan, pembelian, stok, kas, dan akuntansi",
    posTagline: "Konter: meja, layar dapur, menu, dan loyalitas",
    noteSignup:
      "Menjalankan keduanya? Buat satu perusahaan di masing-masing produk. Keduanya berbagi satu bagan akun.",
    noteLogin:
      "Menjalankan keduanya? Masuk ke masing-masing produk secara terpisah. Keduanya berbagi satu bagan akun.",
  },
  hero: {
    eyebrow: "ERP web yang mengutamakan desktop untuk UMKM Indonesia",
    title1: "Jangan pernah menebak",
    titleEm: "posisi kas Anda.",
    body: "Nalara Finansial adalah ERP web yang mengutamakan desktop untuk UMKM Indonesia. Satu buku besar berpasangan menghubungkan penjualan, pembelian, stok, kas, dan akuntansi.",
    primaryCta: "Mulai Uji Coba Gratis",
    secondaryCta: "Lihat Produk",
    illustrationCaption: "The Current",
  },
  products: {
    label: "Produk",
    headline: "Satu buku besar. Semua alur kerja.",
    intro:
      "Nalara ERP menjalankan penjualan, pembelian, stok, kas, dan akuntansi dalam satu buku besar berpasangan. Nalara POS melayani konter di sampingnya.",
    quote: "Bidangnya berubah. Kebenarannya tetap.",
    erp: {
      badge: "Aktif",
      tag: "Untuk seluruh bisnis",
      name: "Nalara ERP",
      description:
        "Buku besar utama. Penjualan, pembelian, stok, kas, dan akuntansi memakai satu buku besar berpasangan, jadi pemilik dan tim bekerja dari angka yang sama.",
      bullets: [
        "Satu buku besar untuk penjualan, pembelian, stok, kas, dan akuntansi.",
        "Penggajian, anggaran, dan proyek di paket Growth.",
        "Alur pajak Indonesia.",
        "Bahasa Indonesia dengan satu klik untuk beralih ke bahasa Inggris.",
      ],
      modulesLabel: "Isi Nalara ERP",
      modules: [
        { name: "Penjualan dan faktur", detail: "Faktur, pelanggan, dan pembayaran" },
        { name: "Pembelian dan tagihan", detail: "Pemasok, tagihan, dan pembayaran" },
        { name: "Persediaan", detail: "Stok, mutasi, dan harga pokok" },
        { name: "Akuntansi dan laporan", detail: "Satu buku besar berpasangan dan laporan keuangan" },
        { name: "Modul Growth", detail: "Penggajian, anggaran, dan proyek" },
      ],
      cta: "Daftar untuk ERP",
      host: "erp.nalarafinansial.com",
    },
    pos: {
      badge: "Aktif",
      tag: "Di konter",
      name: "Nalara POS",
      description:
        "Sistem POS terpisah untuk restoran, kafe, dan warung: manajemen meja dan lantai, layar dapur langsung, menu, dan loyalitas. Setiap penjualan masuk ke buku besar yang sama dengan ERP.",
      bullets: [
        "Manajemen meja dan lantai",
        "Layar dapur",
        "Menu dan loyalitas",
        "Satu buku besar dengan ERP",
      ],
      note: "Produk terpisah. Buku besar yang sama.",
      cta: "Daftar untuk POS",
      host: "pos.nalarafinansial.com",
    },
  },
  platform: {
    label: "Platform",
    headline: "Satu buku besar. Lokal sejak awal.",
    intro:
      "Pekerjaan operasional dan catatan keuangan memakai satu sistem. Alur pajak Indonesia dan antarmuka dua bahasa menjadi bagian dari platform.",
    features: [
      {
        key: "ledger",
        title: "Satu buku besar berpasangan",
        description:
          "Penjualan, pembelian, stok, kas, dan akuntansi berbagi satu buku besar. Pemilik dan tim bekerja dari angka yang sama.",
      },
      {
        key: "tax",
        title: "Alur kerja pajak Indonesia",
        description: "Perhitungan pajak Indonesia, termasuk PPh 21, PPh 23, dan PPh 4(2).",
      },
      {
        key: "language",
        title: "Dua bahasa. Satu suara.",
        description:
          "Bahasa Indonesia lebih dulu. Bahasa Inggris selalu satu klik jauhnya. Satu bahasa dalam satu waktu.",
      },
    ],
  },
  pillars: {
    label: "Standar kerja",
    headline: "Tiga uji untuk setiap keputusan.",
    intro:
      "Kami mengukur setiap fitur produk, harga, dan percakapan pelanggan dengan tiga standar kerja.",
    testLabel: "Uji",
    inPracticeLabel: "Dalam praktik",
    bannerLeft: "Setiap fitur. Setiap harga. Setiap percakapan.",
    bannerRight: "Satu standar, dipegang dengan tiga cara.",
    items: [
      {
        key: "integrity",
        numeral: "I",
        name: "Integritas",
        built: "Dibangun di atas",
        practice:
          "Data keuangan adalah soal kepercayaan. Kami melaporkan angka dengan jujur dan menetapkan harga perangkat lunak secara transparan.",
        test: "Bisakah kami mempertanggungjawabkan angka dan harga ini dengan bahasa yang lugas?",
        bullets: [
          "Harga yang datar dan jelas, tanpa biaya tersembunyi.",
          "Perhitungan pajak Indonesia, termasuk PPh 21, PPh 23, dan PPh Final UMKM.",
        ],
      },
      {
        key: "excellence",
        numeral: "II",
        name: "Keunggulan",
        built: "Dijalankan dengan",
        practice:
          "Kami membangun perangkat lunak dengan ketelitian setara sistem korporasi, tanpa beban yang tidak perlu.",
        test: "Apakah ini mengurangi hambatan tanpa menambah beban?",
        bullets: [
          "Arsitektur ERP web yang cepat dan mengutamakan desktop.",
          "Penggajian, anggaran, dan proyek di paket Growth, memakai buku besar yang sama.",
        ],
      },
      {
        key: "prudence",
        numeral: "III",
        name: "Kehati-hatian",
        built: "Dipandu oleh",
        practice:
          "Kami menanamkan pertimbangan yang matang ke operasi harian. Rencanakan bulan yang sepi saat Anda mengelola bulan yang sibuk.",
        test: "Apa yang terjadi jika bulan depan lebih sepi?",
        bullets: [
          "Pelacakan HPP (COGS) real-time.",
          "Peringatan dini kekurangan kas sebelum menjadi keadaan darurat.",
        ],
      },
    ],
  },
  stats: [
    { value: "14", label: "hari uji coba Growth" },
    { value: "1", label: "buku besar berpasangan" },
    { value: "ID · EN", label: "bahasa, satu klik" },
    { value: "2", label: "produk, satu buku besar" },
  ],
  about: {
    label: "Tentang Nalara Finansial",
    headline: "Dirancang untuk cara kerja bisnis Anda.",
    main: [
      "Nalara Finansial adalah ERP berbasis web yang mengutamakan desktop, dirancang untuk pemilik UMKM Indonesia yang sudah meninggalkan pembukuan manual dan aplikasi pembukuan generik. Nalara Finansial memberi mereka kendali operasional dan kejelasan keuangan yang biasa dinikmati perusahaan besar. Penjualan, pembelian, stok, kas, dan akuntansi memakai satu buku besar berpasangan, jadi pemilik dan tim bekerja dari angka yang sama.",
      "Penjualan, pembelian, stok, kas, dan akuntansi memakai satu buku besar berpasangan, jadi pemilik dan tim bekerja dari angka yang sama. Penggajian, anggaran, dan proyek tersedia di paket Growth. Tampilannya tersedia dalam Bahasa Indonesia, dengan satu klik untuk beralih ke bahasa Inggris.",
    ],
    short:
      "Nalara Finansial adalah ERP berbasis web yang mengutamakan desktop untuk pemilik UMKM Indonesia yang sudah meninggalkan pembukuan manual dan aplikasi pembukuan generik. Satu buku besar berpasangan menghubungkan penjualan, pembelian, stok, kas, dan akuntansi, dengan penggajian, anggaran, dan proyek di paket Growth.",
    cta: "Mulai Uji Coba Gratis",
  },
  cta: {
    headline: "Siap melihat bisnis Anda dengan jelas?",
    body: "Bergabunglah dengan pemilik UMKM Indonesia yang berhenti menebak dan mulai memakai nalar untuk keuangan mereka. Mulai uji coba gratis, tanpa kartu kredit.",
    primary: "Mulai Uji Coba Gratis",
    secondary: "Masuk",
    note: "Tanpa biaya tersembunyi. Yang Anda lihat di dasbor adalah yang Anda bayar.",
  },
  footer: {
    tagline:
      "Keuangan yang bernalar dan ERP praktis untuk UMKM Indonesia. Kami menulisnya dengan lugas. Kami membangunnya dengan presisi.",
    columns: [
      {
        title: "Produk",
        links: [
      { label: "Nalara ERP", href: "#erp" },
      { label: "Nalara POS", href: "#pos" },
      { label: "Harga", href: "/pricing" },
          { label: "Platform", href: "#solutions" },
        ],
      },
      {
        title: "Perusahaan",
        links: [
          { label: "Tentang Nalara Finansial", href: "#about" },
          { label: "Standar kerja", href: "#pillars" },
          { label: "Kontak", href: "#contact" },
        ],
      },
      {
        title: "Sumber Daya",
        links: [
          { label: "Pusat Bantuan" },
          { label: "Dokumentasi" },
          { label: "Referensi API" },
          { label: "Komunitas" },
        ],
      },
      {
        title: "Legal",
        links: [
          { label: "Kebijakan Privasi" },
          { label: "Ketentuan Layanan" },
          { label: "Kebijakan Cookie" },
          { label: "Keamanan" },
        ],
      },
    ],
    builtIn: "Dibuat di Indonesia",
    rights: "Hak cipta dilindungi.",
  },
};

export const MARKETING_COPY: Record<Lang, MarketingCopy> = { en: EN, id: ID };
