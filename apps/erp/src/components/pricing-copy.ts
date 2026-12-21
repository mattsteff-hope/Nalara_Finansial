import type { Lang } from "@nalara/i18n";

/**
 * Public pricing copy (Workstream B5). Kept in one typed file so the English
 * and Indonesian versions stay aligned. Only capabilities that are actually
 * shipped are presented as available; in-development items are called out
 * separately so the page never turns a roadmap into a purchase promise.
 */
export type PricingCopy = {
  nav: {
    signIn: string;
    startTrial: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    body: string;
    cta: string;
    billingNotice: string;
  };
  plans: {
    heading: string;
    intro: string;
    starterTagline: string;
    growthTagline: string;
    growthBadge: string;
    perMonth: string;
    excludesPpn: string;
    starterFeatures: string[];
    starterExcluded: string;
    growthLead: string;
    growthFeatures: string[];
    fairUseTitle: string;
    fairUseItems: string[];
    cardCta: string;
    plansNote: string;
  };
  capability: {
    heading: string;
    intro: string;
    groups: { title: string; items: string[] }[];
  };
  faq: {
    heading: string;
    items: { question: string; answer: string }[];
  };
  footer: {
    note: string;
    rights: string;
  };
};

export const PRICING_COPY: Record<Lang, PricingCopy> = {
  en: {
    nav: {
      signIn: "Sign in",
      startTrial: "Start trial",
    },
    hero: {
      eyebrow: "Nalara ERP pricing",
      title: "Flat pricing for your whole company.",
      body: "Two clear ERP plans for Indonesian SMEs. Every new company starts with a 14-day Growth trial, with no card required.",
      cta: "Start a 14-day Growth trial",
      billingNotice:
        "Paid activation is reviewed manually for now. New companies can start the Growth trial today, then request Starter or Growth from Billing & plan. A Nalara reviewer verifies payment before activating the plan.",
    },
    plans: {
      heading: "Two plans for how SMEs actually work",
      intro:
        "Prices are per company, per month, and exclude PPN. Monthly billing only at launch.",
      starterTagline: "The core books your team needs every day.",
      growthTagline: "Payroll, budgets and projects for a growing business.",
      growthBadge: "More modules",
      perMonth: "per month",
      excludesPpn: "Excluding PPN",
      starterFeatures: [
        "Double-entry general ledger and chart of accounts",
        "Invoices and sales documents",
        "Bills and purchase documents",
        "Tax calculations",
        "Core financial reports",
      ],
      starterExcluded: "Payroll, budgets and projects are not included.",
      growthLead: "Everything in Starter, plus:",
      growthFeatures: [
        "Payroll with PPh 21 calculations",
        "Budgets",
        "Project budgets",
      ],
      fairUseTitle: "Growth fair use",
      fairUseItems: [
        "Up to 50 active employees in Payroll",
        "Up to 25 projects",
        "Up to 3 active marketplace/delivery connections once available",
      ],
      cardCta: "Start 14-day Growth trial",
      plansNote:
        "Every new company starts on the Growth trial. Request Starter or Growth in Billing & plan; a Nalara reviewer verifies payment before the plan activates.",
    },
    capability: {
      heading: "What is available today",
      intro:
        "We only list capabilities that are shipped. Features still in development are shown separately and are not promised as part of today's purchase.",
      groups: [
        {
          title: "Available now",
          items: [
            "Core ledger, invoices, bills, tax and financial reports",
            "Growth: payroll, budgets and projects",
            "A 14-day Growth trial with no card required",
          ],
        },
        {
          title: "In development",
          items: [
            "Marketplace and delivery settlement connections",
            "AI assistant",
            "Automated self-serve checkout and renewals",
          ],
        },
        {
          title: "Separate product",
          items: [
            "Nalara POS has its own packaging and is not included in these ERP plans.",
          ],
        },
      ],
    },
    faq: {
      heading: "Pricing questions, answered plainly",
      items: [
        {
          question: "How does the 14-day trial work?",
          answer:
            "Every new company starts with a 14-day Growth trial. No card is required. You can use the currently available Growth modules during the trial.",
        },
        {
          question: "What happens when the trial ends?",
          answer:
            "Growth modules stop at the end of the trial and the core accounting features remain available. Request Starter or Growth in Billing & plan and include a payment reference. A Nalara reviewer verifies payment before activating the plan. Approval starts a one-month paid period.",
        },
        {
          question: "What are the Growth fair-use limits?",
          answer:
            "Growth includes up to 50 active employees in Payroll and 25 projects. When marketplace and delivery connections become available, Growth will allow up to 3 active connections. Deactivating an employee frees a Payroll slot. Projects are counted cumulatively and currently have no archive flow. Budgets and the future AI assistant have no numeric caps yet.",
        },
        {
          question: "Are prices monthly, and do they include PPN?",
          answer:
            "Prices are per company, per month, and exclude PPN. Monthly billing is planned first. Annual billing is not available yet. The price is not per user seat.",
        },
        {
          question: "Are marketplace integrations and the AI assistant available now?",
          answer:
            "No. Marketplace and delivery settlement connections and the AI assistant are in development. They appear in the roadmap above and will be announced when they are available.",
        },
        {
          question: "Does an ERP plan include Nalara POS?",
          answer:
            "No. Nalara POS is a separate product with its own packaging. This pricing page covers Nalara ERP only.",
        },
      ],
    },
    footer: {
      note: "Prices last updated 20 December 2026. Prices exclude PPN.",
      rights: "All rights reserved.",
    },
  },
  id: {
    nav: {
      signIn: "Masuk",
      startTrial: "Mulai uji coba",
    },
    hero: {
      eyebrow: "Harga Nalara ERP",
      title: "Harga tetap untuk seluruh perusahaan Anda.",
      body: "Dua paket ERP yang jelas untuk UMKM Indonesia. Setiap perusahaan baru memulai uji coba Growth selama 14 hari, tanpa kartu kredit.",
      cta: "Mulai uji coba Growth 14 hari",
      billingNotice:
        "Aktivasi berbayar untuk sementara ditinjau manual. Perusahaan baru dapat memulai uji coba Growth hari ini, lalu meminta Starter atau Growth di Tagihan & paket. Peninjau Nalara memverifikasi pembayaran sebelum mengaktifkan paket.",
    },
    plans: {
      heading: "Dua paket untuk cara UMKM benar-benar bekerja",
      intro:
        "Harga berlaku per perusahaan, per bulan, dan belum termasuk PPN. Hanya penagihan bulanan saat peluncuran.",
      starterTagline: "Pembukuan inti yang dibutuhkan tim Anda setiap hari.",
      growthTagline: "Penggajian, anggaran, dan proyek untuk bisnis yang bertumbuh.",
      growthBadge: "Modul lebih lengkap",
      perMonth: "per bulan",
      excludesPpn: "Belum termasuk PPN",
      starterFeatures: [
        "Buku besar berpasangan dan bagan akun",
        "Faktur dan dokumen penjualan",
        "Tagihan dan dokumen pembelian",
        "Perhitungan pajak",
        "Laporan keuangan inti",
      ],
      starterExcluded: "Penggajian, anggaran, dan proyek tidak termasuk.",
      growthLead: "Semua fitur Starter, ditambah:",
      growthFeatures: [
        "Penggajian dengan perhitungan PPh 21",
        "Anggaran",
        "Anggaran per proyek",
      ],
      fairUseTitle: "Penggunaan wajar Growth",
      fairUseItems: [
        "Hingga 50 karyawan aktif di Penggajian",
        "Hingga 25 proyek",
        "Hingga 3 koneksi marketplace/pengantaran aktif setelah tersedia",
      ],
      cardCta: "Mulai uji coba Growth 14 hari",
      plansNote:
        "Semua perusahaan baru memulai uji coba Growth. Minta Starter atau Growth di Tagihan & paket; peninjau Nalara memverifikasi pembayaran sebelum paket aktif.",
    },
    capability: {
      heading: "Yang tersedia hari ini",
      intro:
        "Kami hanya mencantumkan fitur yang sudah tersedia. Fitur yang masih dikembangkan ditampilkan terpisah dan belum dijanjikan sebagai bagian dari pembelian hari ini.",
      groups: [
        {
          title: "Tersedia sekarang",
          items: [
            "Buku besar, faktur, tagihan, pajak, dan laporan keuangan inti",
            "Growth: penggajian, anggaran, dan proyek",
            "Uji coba Growth 14 hari tanpa kartu kredit",
          ],
        },
        {
          title: "Sedang dikembangkan",
          items: [
            "Koneksi dan rekonsiliasi penyelesaian marketplace dan pengantaran",
            "Asisten AI",
            "Checkout mandiri otomatis dan perpanjangan",
          ],
        },
        {
          title: "Produk terpisah",
          items: [
            "Nalara POS memiliki paket harga sendiri dan tidak termasuk dalam paket ERP ini.",
          ],
        },
      ],
    },
    faq: {
      heading: "Pertanyaan harga, dijawab dengan jelas",
      items: [
        {
          question: "Bagaimana uji coba 14 hari bekerja?",
          answer:
            "Setiap perusahaan baru memulai uji coba Growth selama 14 hari. Tidak perlu kartu kredit. Anda dapat memakai modul Growth yang sudah tersedia selama uji coba.",
        },
        {
          question: "Apa yang terjadi setelah uji coba berakhir?",
          answer:
            "Modul Growth berhenti pada akhir uji coba dan fitur akuntansi inti tetap tersedia. Minta Starter atau Growth di Tagihan & paket dan sertakan referensi pembayaran. Peninjau Nalara memverifikasi pembayaran sebelum mengaktifkan paket. Persetujuan memulai periode berbayar satu bulan.",
        },
        {
          question: "Bagaimana batas penggunaan wajar Growth?",
          answer:
            "Growth mencakup hingga 50 karyawan aktif di Penggajian dan 25 proyek. Saat koneksi marketplace dan pengantaran tersedia, Growth akan mengizinkan hingga 3 koneksi aktif. Menonaktifkan karyawan membuka satu tempat di Penggajian. Proyek dihitung kumulatif dan saat ini belum memiliki alur arsip. Anggaran dan asisten AI mendatang belum memiliki batas angka.",
        },
        {
          question: "Apakah harga bulanan dan sudah termasuk PPN?",
          answer:
            "Harga berlaku per perusahaan, per bulan, dan belum termasuk PPN. Penagihan bulanan direncanakan lebih dulu. Penagihan tahunan belum tersedia. Harga bukan per pengguna.",
        },
        {
          question: "Apakah integrasi marketplace dan asisten AI sudah tersedia?",
          answer:
            "Belum. Koneksi dan rekonsiliasi penyelesaian marketplace serta pengantaran dan asisten AI masih dikembangkan. Keduanya tertera di peta jalan di atas dan akan diumumkan saat tersedia.",
        },
        {
          question: "Apakah paket ERP mencakup Nalara POS?",
          answer:
            "Tidak. Nalara POS adalah produk terpisah dengan paket harga sendiri. Halaman harga ini hanya untuk Nalara ERP.",
        },
      ],
    },
    footer: {
      note: "Harga terakhir diperbarui 20 Desember 2026. Harga belum termasuk PPN.",
      rights: "Hak cipta dilindungi.",
    },
  },
};
