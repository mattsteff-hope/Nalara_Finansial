"use client";

/**
 * Public marketing homepage — Signal layer (Brand Book Vol. 02, "The
 * Ledger Edition," §12 Governance: Instrument Serif, Paper, Signal
 * Red, Cobalt, glass — "where the story is told"). Replaces the old
 * Brand Bible v2.0 skin (Indigo/Gold/Cream) wholesale; the underlying
 * structure, copy, product-picker routing and i18n-free content are
 * kept from the prior version (itself a Phase 8 port of the standalone
 * corporate site, extended 2026-12-15 with a Products + Roadmap
 * section and the product picker) — this pass is a re-skin, not a
 * rewrite of what the page says.
 *
 * Colors are intentionally literal brand hex (sampled directly from
 * the brand book's own pages, see globals.css's header comment)
 * rather than the System-layer --primary/--background tokens: this
 * page is a fixed brand surface that should render identically
 * regardless of the dashboard's .dark mode or any per-company --brand
 * override. The one display face used here — Instrument Serif — is
 * loaded globally in layout.tsx but used ONLY on this page's two
 * "moments that deserve a pause" (the hero headline and the closing
 * CTA headline), per §09 Typography: "Literature, not interface...
 * Never in product UI." Everywhere else on this page uses Sora
 * (headlines/labels/nav) and IBM Plex Sans (body), same as the ERP
 * product itself — the book names both as the shared System faces,
 * and keeping them here too is what makes the apex and the dashboard
 * still read as one brand up close.
 */

import { useState, useEffect, useRef, type ReactNode } from "react";
import { motion, useInView, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ClipboardList,
  Clock,
  CreditCard,
  LayoutGrid,
  Menu,
  PieChart,
  Shield,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
  X,
  Check,
} from "lucide-react";
import { CompassLogo, CompassMark } from "@/components/compass-mark";

/* ── Brand tokens (Signal layer, literal — see file header) ── */
const COBALT = "#0A58A5";
const COBALT_DEEP = "#073E78";
const RED = "#DE3126";
const AMBER = "#C88A2E";
const JADE = "#165B49";
const PAPER = "#EAE6DC";
const INK = "#101C18";
const PINE = "#4A5D56";

/* ── "The Current" — the brand book's cover illustration, drawn as a
   ring (never closed at the top, same rule as the Compass Mark) with
   a needle passing through it. Used once, big, as the hero's visual
   anchor — the single most ownable image in the brand book. ── */
function TheCurrent({ size = 420, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <filter id="current-shadow" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#073E78" floodOpacity="0.35" />
        </filter>
      </defs>
      <g filter="url(#current-shadow)">
        <path d="M 72,27 A 36,36 0 1 1 28,27" fill="none" stroke={RED} strokeWidth={17} strokeLinecap="round" />
        <circle cx={50} cy={52} r={27} fill={PAPER} />
        <path
          d="M 50,10 C 61,30 70,46 70,60 C 70,73 61,82 50,82 C 39,82 30,73 30,60 C 30,46 39,30 50,10 Z"
          fill={AMBER}
        />
        <circle cx={50} cy={76} r={6.5} fill={JADE} />
      </g>
    </svg>
  );
}

/* ── Fade-in on scroll ── */
function FadeIn({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 28 }}
      animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
      transition={{ duration: 0.55, ease: [0.25, 0.1, 0.25, 1], delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* ── Product picker ── */
type PickerMode = "signup" | "login";

const PRODUCT_DESTINATIONS = [
  {
    key: "erp",
    name: "Nalara ERP",
    tagline: "Run the office — accounting, budgeting, AP/AR, tax",
    icon: LayoutGrid,
    host: "erp.nalarafinansial.com",
  },
  {
    key: "pos",
    name: "Nalara POS",
    tagline: "Run the floor — tables, kitchen display, menu, loyalty",
    icon: UtensilsCrossed,
    host: "pos.nalarafinansial.com",
  },
] as const;

function ProductPicker({ mode, onClose }: { mode: PickerMode; onClose: () => void }) {
  const title = mode === "signup" ? "Which product is this for?" : "Where do you want to log in?";
  const sub =
    mode === "signup"
      ? "Nalara Finansial is two products sharing one ledger. Pick the one that matches your business."
      : "Pick the product your account lives in.";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <AnimatePresence>
      <motion.div
        key="picker-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-[100] flex items-center justify-center px-5 backdrop-blur-sm"
        style={{ background: `${INK}99` }}
        onClick={onClose}
      >
        <motion.div
          key="picker-panel"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-2xl p-7 shadow-2xl sm:p-8"
          style={{ background: PAPER }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-heading text-xl font-bold" style={{ color: INK }}>
                {title}
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.6]" style={{ color: `${INK}8c` }}>
                {sub}
              </p>
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/[0.06]"
              style={{ color: `${INK}80` }}
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-6 flex flex-col gap-3">
            {PRODUCT_DESTINATIONS.map((p) => (
              <a
                key={p.key}
                href={`https://${p.host}/${mode}`}
                className="group flex items-center gap-4 rounded-xl border bg-white p-4 text-left transition-all hover:shadow-[0_2px_16px_rgba(10,88,165,0.1)]"
                style={{ borderColor: `${JADE}15` }}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg" style={{ background: `${COBALT}10`, color: COBALT }}>
                  <p.icon className="h-5 w-5" strokeWidth={1.8} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-heading text-[15px] font-semibold" style={{ color: INK }}>
                    {p.name}
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-[1.5]" style={{ color: `${INK}80` }}>
                    {p.tagline}
                  </p>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                  style={{ color: `${INK}40` }}
                />
              </a>
            ))}
          </div>

          <p className="mt-5 text-center text-[12px]" style={{ color: `${INK}66` }}>
            Running both? {mode === "signup" ? "Create a company in each" : "Log in to each separately"} — they
            share one chart of accounts behind the scenes.
          </p>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

/* ── Navbar ── */
const NAV_LINKS = [
  { label: "Products", href: "#products" },
  { label: "Solutions", href: "#solutions" },
  { label: "Pillars", href: "#pillars" },
  { label: "About", href: "#about" },
  { label: "Contact", href: "#contact" },
];

function Navbar({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  useEffect(() => {
    const fn = () => {
      if (window.innerWidth >= 768) setMobileOpen(false);
    };
    window.addEventListener("resize", fn);
    return () => window.removeEventListener("resize", fn);
  }, []);

  return (
    <header
      className="fixed top-0 right-0 left-0 z-50 transition-all duration-300 ease-out"
      style={{
        background: scrolled ? `${COBALT_DEEP}f7` : "transparent",
        boxShadow: scrolled ? "0 1px 0 rgba(234,230,220,0.08), 0 4px 20px rgba(7,62,120,0.25)" : "none",
      }}
    >
      <nav className="mx-auto flex max-w-[1200px] items-center justify-between px-5 py-4 sm:px-8">
        <CompassLogo variant="reversed" />

        <div className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} className="nav-link text-[13px] font-medium tracking-wide transition-colors" style={{ color: `${PAPER}cc` }}>
              {l.label}
            </a>
          ))}
          <button onClick={onLogin} className="text-[13px] font-medium transition-colors hover:opacity-100" style={{ color: `${PAPER}b3` }}>
            Log In
          </button>
          <button onClick={onSignup} className="btn-red ml-2 inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[13px] font-semibold">
            Sign Up
          </button>
        </div>

        <button
          className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-white/10 md:hidden"
          style={{ color: PAPER }}
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden border-t px-5 pb-5 md:hidden"
            style={{ borderColor: "rgba(234,230,220,0.08)", background: COBALT_DEEP }}
          >
            <div className="flex flex-col gap-1 pt-2">
              {NAV_LINKS.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-white/[0.06]"
                  style={{ color: `${PAPER}cc` }}
                >
                  {l.label}
                </a>
              ))}
              <button
                onClick={() => {
                  setMobileOpen(false);
                  onLogin();
                }}
                className="mt-2 block rounded-lg px-4 py-2.5 text-center text-sm font-medium transition-colors hover:bg-white/[0.06]"
                style={{ color: `${PAPER}b3` }}
              >
                Log In
              </button>
              <button
                onClick={() => {
                  setMobileOpen(false);
                  onSignup();
                }}
                className="btn-red mt-1 block rounded-lg px-4 py-2.5 text-center text-sm font-semibold"
              >
                Sign Up
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

/* ── Hero ── */
function HeroSection({ onSignup }: { onSignup: () => void }) {
  return (
    <section className="relative flex min-h-screen items-center overflow-hidden" style={{ background: COBALT }}>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -right-40 -top-40 h-[600px] w-[600px] rounded-full opacity-30 blur-[120px]" style={{ background: COBALT_DEEP }} />
        <div className="absolute -bottom-60 -left-32 h-[500px] w-[500px] rounded-full opacity-[0.08] blur-[100px]" style={{ background: RED }} />
      </div>

      <div className="relative mx-auto w-full max-w-[1200px] px-5 pt-32 pb-20 sm:px-8 lg:pb-32">
        <div className="grid items-center gap-16 lg:grid-cols-[1fr_440px]">
          <div className="max-w-xl">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1] }}>
              <span
                className="mb-8 inline-flex items-center gap-2.5 rounded-full border px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] uppercase"
                style={{ borderColor: `${RED}55`, background: `${RED}18`, color: "#ff9d93" }}
              >
                <CompassMark size={14} variant="reversed" />
                Built for Indonesian UMKM
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1], delay: 0.1 }}
              className="text-[clamp(2.5rem,5.4vw,4.2rem)] leading-[1.05] font-normal tracking-[-0.01em]"
              style={{ color: PAPER, fontFamily: "var(--font-serif-display), Georgia, serif" }}
            >
              Reasoned finance for the <em className="not-italic" style={{ color: AMBER }}>businesses that run</em> Indonesia
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1], delay: 0.2 }}
              className="mt-6 max-w-md text-[17px] leading-[1.7]"
              style={{ color: `${PAPER}99` }}
            >
              Enterprise-grade financial clarity, structure, and foresight, priced and scaled for every warung,
              workshop, and small manufacturer in the country.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1], delay: 0.35 }}
              className="mt-10 flex flex-wrap gap-3.5"
            >
              <button onClick={onSignup} className="btn-red inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-semibold">
                Start Free Trial
                <ArrowRight className="h-4 w-4" />
              </button>
              <a href="#products" className="btn-outline-light inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-medium">
                See Products
              </a>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1], delay: 0.3 }}
            className="hidden justify-self-center lg:flex"
          >
            <TheCurrent size={420} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/* ── Products ── */
const PRODUCTS = [
  {
    key: "erp",
    name: "Nalara ERP",
    tag: "For the office",
    desc: "The core ledger: chart of accounts, journal entries, AP/AR, budgeting, fixed assets, and Indonesian tax (PPN, PPh 21/23/25/29, PP 23/2018). Every other product posts into this same ledger.",
    bullets: ["General ledger & journal entries", "Budgeting & cash flow", "AP, AR & invoicing", "PSAK-structured chart of accounts"],
    icon: LayoutGrid,
    host: "erp.nalarafinansial.com",
  },
  {
    key: "pos",
    name: "Nalara POS",
    tag: "For the floor",
    desc: "A real point-of-sale for restaurants, cafés, and warungs — table and floor management, a live kitchen display, menu and loyalty — and every sale posts straight into the same books as the ERP.",
    bullets: ["Floor & table management", "Kitchen display system", "Menu, loyalty & delivery sync", "One ledger shared with ERP"],
    icon: UtensilsCrossed,
    host: "pos.nalarafinansial.com",
  },
] as const;

const ROADMAP = [
  { name: "Service Industry", status: "Next up", desc: "Milestone/progress billing, timesheets, and PPh 23 withholding-credit tracking for consultants, workshops, and field services." },
  { name: "Trading / Selling Products", status: "Planned", desc: "Enhanced purchasing, inventory, landed cost, and marketplace sync for businesses built around moving goods." },
  { name: "Manufacturing", status: "Planned", desc: "Bill of materials, work orders, and WIP valuation inside the same ERP core." },
  { name: "Company Group", status: "Planned", desc: "One combined view across several companies — ERP and POS alike — for owners running more than one business." },
] as const;

function ProductsSection({ onSignup }: { onSignup: () => void }) {
  return (
    <section id="products" className="py-24 sm:py-28" style={{ background: PAPER }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn className="max-w-2xl">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: RED }}>
            Products
          </p>
          <h2 className="font-heading mt-3 text-[clamp(1.9rem,3.4vw,2.6rem)] font-bold leading-tight" style={{ color: INK }}>
            Two products, one shared ledger.
          </h2>
          <p className="mt-4 text-[16px] leading-[1.7]" style={{ color: PINE }}>
            Run one, or run both — every sale and every entry lands in the same set of books.
          </p>
        </FadeIn>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {PRODUCTS.map((p, i) => (
            <FadeIn key={p.key} delay={i * 0.08}>
              <div className="solution-card flex h-full flex-col rounded-2xl border bg-white p-7" style={{ borderColor: `${JADE}18` }}>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl" style={{ background: `${COBALT}0f`, color: COBALT }}>
                    <p.icon className="h-6 w-6" strokeWidth={1.8} />
                  </div>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold tracking-[0.08em] uppercase"
                    style={{ background: "#E6F4EE", color: "#15694B" }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#15694B" }} /> Live
                  </span>
                </div>

                <p className="mt-5 text-[11px] font-bold tracking-[0.1em] uppercase" style={{ color: AMBER }}>
                  {p.tag}
                </p>
                <h3 className="font-heading mt-1 text-xl font-bold" style={{ color: INK }}>
                  {p.name}
                </h3>
                <p className="mt-3 text-[14.5px] leading-[1.65]" style={{ color: PINE }}>
                  {p.desc}
                </p>

                <ul className="mt-5 flex flex-col gap-2.5">
                  {p.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2.5 text-[13.5px]" style={{ color: INK }}>
                      <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: JADE }} strokeWidth={2.5} />
                      {b}
                    </li>
                  ))}
                </ul>

                <div className="mt-auto flex items-center justify-between gap-4 pt-7">
                  <button
                    onClick={onSignup}
                    className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[13px] font-semibold text-white transition-colors"
                    style={{ background: JADE }}
                  >
                    Sign up for {p.key === "erp" ? "ERP" : "POS"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-[12px]" style={{ color: `${PINE}99` }}>
                    {p.host}
                  </span>
                </div>
              </div>
            </FadeIn>
          ))}
        </div>

        <FadeIn delay={0.15} className="mt-16">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: PINE }}>
            Roadmap — not yet available
          </p>
          <p className="mt-2 max-w-2xl text-[14.5px] leading-[1.65]" style={{ color: `${INK}80` }}>
            Every new module plugs into the same core ledger above — none of this is live yet, so it isn't
            something you can sign up for today.
          </p>

          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ROADMAP.map((r) => (
              <div key={r.name} className="rounded-xl border border-dashed p-5" style={{ borderColor: `${INK}22` }}>
                <span
                  className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-[0.08em] uppercase"
                  style={{ background: r.status === "Next up" ? `${AMBER}1f` : `${INK}0d`, color: r.status === "Next up" ? "#9A5B13" : PINE }}
                >
                  {r.status}
                </span>
                <p className="font-heading mt-3 text-[15px] font-semibold" style={{ color: INK }}>
                  {r.name}
                </p>
                <p className="mt-2 text-[13px] leading-[1.6]" style={{ color: `${INK}80` }}>
                  {r.desc}
                </p>
              </div>
            ))}
          </div>
        </FadeIn>
      </div>
    </section>
  );
}

/* ── Solutions ── */
const SOLUTIONS = [
  { icon: BookOpen, title: "Automated Bookkeeping", desc: "Transactions recorded, categorized, and reconciled automatically. Stop losing hours every week to manual spreadsheets and memory." },
  { icon: TrendingUp, title: "Cash Flow Forecasting", desc: "See what your cash flow looks like next month, and one thing you can do about it today. Built into the everyday product, not a separate report." },
  { icon: CreditCard, title: "Expense Tracking", desc: "Every rupiah accounted for. Real-time expense categorization gives you the visibility that used to require a dedicated finance team." },
  { icon: PieChart, title: "Financial Reports", desc: "Income statements, balance sheets, and cash flow reports in seconds. Clear enough to act on, detailed enough for bank submissions." },
  { icon: ClipboardList, title: "Invoice Management", desc: "Create, send, and track invoices from one place. Know who owes you, when, and get gentle reminders so nothing falls through the cracks." },
  { icon: BarChart3, title: "ERP Integration", desc: "Inventory, purchasing, and sales data flow directly into your financials. No double-entry or copying numbers between apps." },
] as const;

function SolutionsSection() {
  return (
    <section id="solutions" className="py-24 sm:py-28" style={{ background: "#F6F3EC" }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn className="max-w-2xl">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: RED }}>
            Solutions
          </p>
          <h2 className="font-heading mt-3 text-[clamp(1.9rem,3.4vw,2.6rem)] font-bold leading-tight" style={{ color: INK }}>
            Everything your business needs to see clearly.
          </h2>
          <p className="mt-4 text-[16px] leading-[1.7]" style={{ color: PINE }}>
            Enterprise-grade tools built for UMKM scale and UMKM price. No hidden fees. No jargon. Just clarity.
          </p>
        </FadeIn>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SOLUTIONS.map((s, i) => (
            <FadeIn key={s.title} delay={i * 0.05}>
              <div className="solution-card h-full rounded-2xl border bg-white p-7" style={{ borderColor: `${JADE}15` }}>
                <div className="flex h-11 w-11 items-center justify-center rounded-lg" style={{ background: `${JADE}0f`, color: JADE }}>
                  <s.icon className="h-5 w-5" strokeWidth={1.8} />
                </div>
                <h3 className="font-heading mt-5 text-[16px] font-semibold" style={{ color: INK }}>
                  {s.title}
                </h3>
                <p className="mt-2.5 text-[14px] leading-[1.65]" style={{ color: PINE }}>
                  {s.desc}
                </p>
              </div>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Three Pillars — Red/Blue/Jade, Roman numerals, matching the brand
   book's own treatment (p.5, "Three tests for every decision") ── */
const PILLARS = [
  {
    numeral: "I",
    name: "Integrity",
    color: RED,
    title: "Honesty you can count on",
    desc: "Handling someone else's business finances is an act of trust, not a transaction. Every number the platform shows is one you can act on without a second guess. Transparent pricing, no hidden fees.",
  },
  {
    numeral: "II",
    name: "Excellent",
    color: COBALT,
    title: "Enterprise-grade, UMKM-scaled",
    desc: 'UMKM owners have historically been offered "good enough." Excellence rejects that: your financial infrastructure should be as reliable and well-designed as anything a large corporation runs.',
  },
  {
    numeral: "III",
    name: "Prudent",
    color: JADE,
    title: "Reasoning, made operational",
    desc: "Cash flow alerts before a shortfall becomes a crisis. Forecasting that surfaces risk early. Conservative defaults that protect you from your own optimism when the numbers say otherwise.",
  },
] as const;

function PillarsSection() {
  return (
    <section id="pillars" className="py-24 sm:py-28" style={{ background: INK }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn className="max-w-2xl">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: AMBER }}>
            The Three Pillars
          </p>
          <h2 className="font-heading mt-3 text-[clamp(1.9rem,3.4vw,2.6rem)] font-bold leading-tight" style={{ color: PAPER }}>
            Every decision we make is measured against these.
          </h2>
          <p className="mt-4 text-[16px] leading-[1.7]" style={{ color: `${PAPER}80` }}>
            Not aspirational language, the operating standard.
          </p>
        </FadeIn>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PILLARS.map((p, i) => (
            <FadeIn key={p.name} delay={i * 0.08}>
              <div className="pillar-card h-full rounded-2xl p-7" style={{ background: p.color }}>
                <span className="font-heading text-[40px] leading-none font-bold italic" style={{ color: "#ffffff" }}>
                  {p.numeral}
                </span>
                <h3 className="font-heading mt-4 text-[22px] font-bold" style={{ color: "#ffffff" }}>
                  {p.name}
                </h3>
                <p className="mt-1 text-[13px] font-medium" style={{ color: "#ffffffb3" }}>
                  {p.title}
                </p>
                <p className="mt-4 text-[13.5px] leading-[1.65]" style={{ color: "#ffffffcc" }}>
                  {p.desc}
                </p>
              </div>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Stats ── */
const STATS = [
  { value: "60M+", label: "UMKM in Indonesia" },
  { value: "2", label: "Products Live Today" },
  { value: "2026", label: "Year Founded" },
  { value: "100%", label: "Indonesian-Built" },
] as const;

function StatsSection() {
  return (
    <section className="py-16" style={{ background: PAPER }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label} className="stat-item text-center">
              <p className="font-heading text-[clamp(1.8rem,3.4vw,2.6rem)] font-bold" style={{ color: JADE }}>
                {s.value}
              </p>
              <p className="mt-1.5 text-[12.5px] font-medium tracking-wide" style={{ color: PINE }}>
                {s.label}
              </p>
            </div>
          ))}
        </FadeIn>
      </div>
    </section>
  );
}

/* ── Who we serve ── */
const PAIN_RELIEF = [
  { pain: "Losing hours every week to manual records and reconciliation.", relief: "Time back, structure that doesn't require a finance background to use." },
  { pain: "Blindsided by cash flow gaps they didn't see coming.", relief: "Foresight, cash flow visibility and forecasting built into the everyday product." },
  { pain: "Priced out of, or overwhelmed by, enterprise-grade financial tools.", relief: "Dignity, tools as capable as anything a large corporation runs, priced for your business." },
] as const;

function AboutSection() {
  return (
    <section id="about" className="py-24 sm:py-28" style={{ background: "#F6F3EC" }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn className="max-w-2xl">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: RED }}>
            Who We Serve
          </p>
          <h2 className="font-heading mt-3 text-[clamp(1.9rem,3.4vw,2.6rem)] font-bold leading-tight" style={{ color: INK }}>
            Built for the real heartbeat of Indonesia&rsquo;s economy.
          </h2>
          <p className="mt-4 text-[16px] leading-[1.7]" style={{ color: PINE }}>
            Owners and operators of Indonesian UMKM: traders, workshop owners, small manufacturers, and service
            businesses who currently manage their finances through manual bookkeeping, spreadsheets, or memory.
            They don&rsquo;t have a dedicated finance team. They don&rsquo;t need one to see clearly.
          </p>
        </FadeIn>

        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {PAIN_RELIEF.map((item, i) => (
            <FadeIn key={item.pain} delay={i * 0.08}>
              <div className="h-full rounded-2xl border bg-white p-7" style={{ borderColor: `${JADE}15` }}>
                <div className="flex items-start gap-2.5">
                  <TrendingDown className="mt-0.5 h-4 w-4 shrink-0" style={{ color: RED }} />
                  <p className="text-[14px] leading-[1.6]" style={{ color: `${INK}99` }}>
                    {item.pain}
                  </p>
                </div>
                <div className="my-4 h-px" style={{ background: `${JADE}18` }} />
                <div className="flex items-start gap-2.5">
                  <Shield className="mt-0.5 h-4 w-4 shrink-0" style={{ color: JADE }} />
                  <p className="text-[14px] leading-[1.6] font-medium" style={{ color: INK }}>
                    {item.relief}
                  </p>
                </div>
              </div>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── CTA ── */
function CtaSection({ onSignup, onLogin }: { onSignup: () => void; onLogin: () => void }) {
  return (
    <section id="contact" className="relative overflow-hidden py-28 text-center" style={{ background: COBALT }}>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20 blur-[120px]" style={{ background: COBALT_DEEP }} />
      </div>
      <FadeIn className="relative mx-auto max-w-2xl px-5">
        <CompassMark size={52} variant="reversed" className="mx-auto mb-8 opacity-90" />
        <h2
          className="text-[clamp(2rem,4.2vw,3rem)] leading-[1.1] font-normal"
          style={{ color: PAPER, fontFamily: "var(--font-serif-display), Georgia, serif" }}
        >
          Ready to see your business clearly?
        </h2>
        <p className="mt-5 text-[16px] leading-[1.7]" style={{ color: `${PAPER}99` }}>
          Join Indonesian UMKM owners who stopped guessing and started reasoning about their finances. Start your
          free trial, no credit card required.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3.5">
          <button onClick={onSignup} className="btn-red inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-semibold">
            Start Free Trial
            <ArrowRight className="h-4 w-4" />
          </button>
          <button onClick={onLogin} className="btn-outline-light inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-medium">
            Log In
          </button>
        </div>
        <p className="mt-6 text-[12.5px]" style={{ color: `${PAPER}66` }}>
          No hidden fees. What you see in your dashboard is what you pay.
        </p>
      </FadeIn>
    </section>
  );
}

/* ── Footer ── */
const FOOTER_COLS = [
  { title: "Products", links: ["Nalara ERP — live", "Nalara POS — live", "Service Industry — next", "Trading — planned", "Manufacturing — planned"] },
  { title: "Company", links: ["About", "Careers", "Press", "Partners"] },
  { title: "Resources", links: ["Help Center", "Documentation", "API Reference", "Community"] },
  { title: "Legal", links: ["Privacy Policy", "Terms of Service", "Cookie Policy", "Security"] },
] as const;

function Footer() {
  return (
    <footer className="py-16" style={{ background: INK }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <CompassLogo variant="reversed" className="mb-4" />
            <p className="max-w-xs text-[13.5px] leading-[1.6]" style={{ color: `${PAPER}73` }}>
              Reasoned finance for the businesses that run Indonesia.
            </p>
          </div>
          {FOOTER_COLS.map((col) => (
            <div key={col.title}>
              <p className="text-[11px] font-bold tracking-[0.12em] uppercase" style={{ color: `${PAPER}52` }}>
                {col.title}
              </p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {col.links.map((link) => (
                  <li key={link} className="text-[13.5px]" style={{ color: `${PAPER}99` }}>
                    {link}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t pt-7 text-[12.5px] sm:flex-row" style={{ borderColor: `${PAPER}14`, color: `${PAPER}52` }}>
          <span>© {new Date().getFullYear()} Nalara Finansial. All rights reserved.</span>
          <span className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" /> Built in Indonesia
          </span>
        </div>
      </div>
    </footer>
  );
}

/* ── Page ── */
export default function MarketingHome() {
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const openLogin = () => setPicker("login");
  const openSignup = () => setPicker("signup");

  return (
    <div style={{ background: PAPER }}>
      <Navbar onLogin={openLogin} onSignup={openSignup} />
      <HeroSection onSignup={openSignup} />
      <ProductsSection onSignup={openSignup} />
      <SolutionsSection />
      <PillarsSection />
      <StatsSection />
      <AboutSection />
      <CtaSection onSignup={openSignup} onLogin={openLogin} />
      <Footer />
      {picker && <ProductPicker mode={picker} onClose={() => setPicker(null)} />}
    </div>
  );
}
