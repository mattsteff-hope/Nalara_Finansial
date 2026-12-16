"use client";

/**
 * Public marketing homepage (Phase 8, "same site, different path").
 * Ported from the corporate site repo (github.com/mattsteff-hope/
 * NalaraFinansial_ERP) into the actual member-dashboard app, so
 * nalarafinansial.com/ (marketing) and nalarafinansial.com/dashboard
 * (this app) are one Next.js codebase/deployment instead of two.
 *
 * The corporate site's own "Log In" / "Sign Up" used a purely cosmetic
 * modal with a no-op submit handler ("Placeholder: will connect to auth
 * backend later") — since this app already has a real, working auth
 * backend, those buttons now navigate straight to the real /login and
 * /signup pages instead.
 *
 * Content, layout, and animation are otherwise kept faithful to the
 * corporate site's design. Colors are intentionally literal brand hex
 * values (matching src/app/globals.css's documented Indigo/Gold/Cream/
 * Terracotta tokens) rather than the shadcn --primary/--background
 * tokens, so this page renders identically regardless of the visitor's
 * light/dark preference — the dashboard's dark mode has no bearing here.
 */

import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { motion, useInView, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronDown,
  ClipboardList,
  CreditCard,
  DollarSign,
  Menu,
  PieChart,
  Shield,
  TrendingDown,
  TrendingUp,
  X,
  Check,
} from "lucide-react";
import { CompassLogo, CompassMark } from "@/components/compass-mark";

/* ── Fade-in on scroll ── */
function FadeIn({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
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

/* ── Navbar ── */
const NAV_LINKS = [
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
      className={`fixed top-0 right-0 left-0 z-50 transition-all duration-300 ease-out ${
        scrolled
          ? "bg-[#1C2B4A]/[0.97] shadow-[0_1px_0_rgba(255,255,255,0.06),0_4px_20px_rgba(0,0,0,0.15)]"
          : "bg-transparent"
      }`}
    >
      <nav className="mx-auto flex max-w-[1200px] items-center justify-between px-5 py-4 sm:px-8">
        <CompassLogo variant="reversed" priority />

        <div className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="nav-link text-[13px] font-medium tracking-wide text-[#F6F1E7]/80 transition-colors hover:text-[#F6F1E7]"
            >
              {l.label}
            </a>
          ))}
          <button
            onClick={onLogin}
            className="text-[13px] font-medium text-[#F6F1E7]/70 transition-colors hover:text-[#F6F1E7]"
          >
            Log In
          </button>
          <button
            onClick={onSignup}
            className="ml-2 inline-flex items-center gap-1.5 rounded-md bg-[#C89B3C] px-4 py-2 text-[13px] font-semibold text-[#1C2B4A] transition-all hover:bg-[#d4a943] hover:shadow-[0_2px_12px_rgba(200,155,60,0.4)]"
          >
            Sign Up
          </button>
        </div>

        <button
          className="flex h-10 w-10 items-center justify-center rounded-lg text-[#F6F1E7] transition-colors hover:bg-white/10 md:hidden"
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
            className="overflow-hidden border-t border-white/[0.06] bg-[#1C2B4A] px-5 pb-5 md:hidden"
          >
            <div className="flex flex-col gap-1 pt-2">
              {NAV_LINKS.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#F6F1E7]/80 transition-colors hover:bg-white/[0.06] hover:text-[#F6F1E7]"
                >
                  {l.label}
                </a>
              ))}
              <button
                onClick={() => {
                  setMobileOpen(false);
                  onLogin();
                }}
                className="mt-2 block rounded-lg px-4 py-2.5 text-center text-sm font-medium text-[#F6F1E7]/70 transition-colors hover:bg-white/[0.06] hover:text-[#F6F1E7]"
              >
                Log In
              </button>
              <button
                onClick={() => {
                  setMobileOpen(false);
                  onSignup();
                }}
                className="mt-1 block rounded-lg bg-[#C89B3C] px-4 py-2.5 text-center text-sm font-semibold text-[#1C2B4A]"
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
// The hero only ever triggers signup — its "Login" copy (below) is plain
// text, not a control, so `onLogin` isn't wired here (Navbar and
// CtaSection both do wire it to a real login trigger).
function HeroSection({ onSignup }: { onLogin: () => void; onSignup: () => void }) {
  return (
    <section className="relative flex min-h-screen items-center overflow-hidden bg-[#1C2B4A]">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -right-40 -top-40 h-[600px] w-[600px] rounded-full bg-[#2a3d66]/40 blur-[120px]" />
        <div className="absolute -bottom-60 -left-32 h-[500px] w-[500px] rounded-full bg-[#C89B3C]/[0.07] blur-[100px]" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(246,241,231,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(246,241,231,0.6) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
          }}
        />
      </div>

      <div className="relative mx-auto w-full max-w-[1200px] px-5 pt-32 pb-20 sm:px-8 lg:pb-32">
        <div className="grid items-center gap-16 lg:grid-cols-[1fr_420px]">
          <div className="max-w-xl">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1] }}
            >
              <span className="mb-8 inline-flex items-center gap-2.5 rounded-full border border-[#C89B3C]/25 bg-[#C89B3C]/[0.08] px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-[#C89B3C] uppercase">
                <CompassMark size={14} variant="reversed" />
                Built for Indonesian UMKM
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1], delay: 0.1 }}
              className="font-heading text-[clamp(2.25rem,5vw,3.75rem)] font-bold leading-[1.1] tracking-[-0.02em] text-[#F6F1E7]"
            >
              Reasoned finance for the{" "}
              <span className="text-[#C89B3C]">businesses that run</span> Indonesia
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1], delay: 0.2 }}
              className="mt-6 max-w-md text-[17px] leading-[1.7] text-[#F6F1E7]/60"
            >
              Enterprise-grade financial clarity, structure, and foresight, priced and scaled for
              every warung, workshop, and small manufacturer in the country.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1], delay: 0.35 }}
              className="mt-10 flex flex-wrap gap-3.5"
            >
              <button
                onClick={onSignup}
                className="btn-gold inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-semibold"
              >
                Start Free Trial
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#solutions"
                className="btn-outline-light inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-medium"
              >
                Explore Solutions
              </a>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.25, 0.1, 0.25, 1], delay: 0.3 }}
            className="hidden lg:block"
          >
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-6 shadow-2xl shadow-black/20 backdrop-blur-sm">
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <CompassMark size={18} variant="reversed" />
                  <span className="text-[13px] font-medium text-[#F6F1E7]/70">Dashboard</span>
                </div>
                <span className="rounded-md bg-white/[0.06] px-2.5 py-1 text-[11px] text-[#F6F1E7]/40">
                  Aug 2026
                </span>
              </div>

              <div className="relative flex h-[140px] items-end gap-2.5 rounded-xl bg-white/[0.03] p-4">
                <div className="pointer-events-none absolute right-4 left-4 top-4 flex flex-col justify-between">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="w-full border-b border-white/[0.04]" />
                  ))}
                </div>
                {[35, 58, 42, 75, 50, 95, 68].map((h, i) => (
                  <motion.div
                    key={i}
                    className={`relative flex-1 rounded-t-sm ${
                      i === 5 ? "bg-[#C89B3C]" : "bg-[#F6F1E7]/[0.15] hover:bg-[#F6F1E7]/[0.22]"
                    } transition-colors duration-200`}
                    initial={{ height: 0 }}
                    animate={{ height: `${(h / 100) * 100}%` }}
                    transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1], delay: 0.6 + i * 0.07 }}
                  />
                ))}
                <div className="pointer-events-none absolute right-4 bottom-1.5 left-4 flex justify-between">
                  {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((d, i) => (
                    <span key={i} className="text-[9px] text-[#F6F1E7]/25">
                      {d}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  { label: "Revenue", value: "Rp 48.2M", change: "+12.4%", positive: true },
                  { label: "Expenses", value: "Rp 31.7M", change: "-3.1%", positive: false },
                  { label: "Net Cash", value: "Rp 16.5M", change: "+8.7%", positive: true },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl bg-white/[0.04] p-3.5">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-[#F6F1E7]/35">
                      {s.label}
                    </p>
                    <p className="mt-1.5 font-heading text-[15px] font-semibold text-[#F6F1E7]">
                      {s.value}
                    </p>
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        s.positive ? "text-emerald-400" : "text-[#B1543A]"
                      }`}
                    >
                      {s.change}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5, duration: 0.8 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2"
        >
          <motion.div
            animate={{ y: [0, 6, 0] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
          >
            <ChevronDown className="h-5 w-5 text-[#F6F1E7]/30" />
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

/* ── Solutions ── */
const SOLUTIONS = [
  {
    icon: BookOpen,
    title: "Automated Bookkeeping",
    desc: "Transactions recorded, categorized, and reconciled automatically. Stop losing hours every week to manual spreadsheets and memory.",
    accent: "indigo",
  },
  {
    icon: TrendingUp,
    title: "Cash Flow Forecasting",
    desc: "See what your cash flow looks like next month, and one thing you can do about it today. Built into the everyday product, not a separate report.",
    accent: "gold",
  },
  {
    icon: PieChart,
    title: "Expense Tracking",
    desc: "Every rupiah accounted for. Real-time expense categorization gives you the visibility that used to require a dedicated finance team.",
    accent: "terracotta",
  },
  {
    icon: BarChart3,
    title: "Financial Reports",
    desc: "Income statements, balance sheets, and cash flow reports in seconds. Clear enough to act on, detailed enough for bank submissions.",
    accent: "indigo",
  },
  {
    icon: CreditCard,
    title: "Invoice Management",
    desc: "Create, send, and track invoices from one place. Know who owes you, when, and get gentle reminders so nothing falls through the cracks.",
    accent: "gold",
  },
  {
    icon: ClipboardList,
    title: "ERP Integration",
    desc: "Inventory, purchasing, and sales data flow directly into your financials. No double-entry or copying numbers between apps.",
    accent: "terracotta",
  },
] as const;

const ACCENT: Record<string, { iconBg: string; iconText: string }> = {
  indigo: { iconBg: "bg-[#1C2B4A]/[0.07]", iconText: "text-[#1C2B4A]" },
  gold: { iconBg: "bg-[#C89B3C]/[0.1]", iconText: "text-[#C89B3C]" },
  terracotta: { iconBg: "bg-[#B1543A]/[0.08]", iconText: "text-[#B1543A]" },
};

function SolutionsSection() {
  return (
    <section id="solutions" className="bg-[#F6F1E7] py-24 sm:py-28 lg:py-32">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn className="mx-auto max-w-2xl text-center">
          <span className="mb-4 inline-block text-[12px] font-semibold tracking-[0.12em] text-[#C89B3C] uppercase">
            Solutions
          </span>
          <h2 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] font-bold leading-[1.15] tracking-[-0.02em] text-[#1C2B4A]">
            Everything your business needs to see clearly
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-[15px] leading-[1.7] text-[#0F0F13]/50">
            Enterprise-grade tools built for UMKM scale and UMKM price. No hidden fees. No jargon.
            Just clarity.
          </p>
        </FadeIn>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:mt-16 lg:grid-cols-3">
          {SOLUTIONS.map((s, i) => {
            const a = ACCENT[s.accent];
            return (
              <FadeIn key={s.title} delay={i * 0.06}>
                <div className="solution-card group h-full rounded-xl border border-[#1C2B4A]/[0.06] bg-white p-7">
                  <div
                    className={`mb-5 flex h-11 w-11 items-center justify-center rounded-lg ${a.iconBg} ${a.iconText}`}
                  >
                    <s.icon className="h-5 w-5" strokeWidth={1.8} />
                  </div>
                  <h3 className="font-heading text-[17px] font-semibold leading-snug text-[#1C2B4A]">
                    {s.title}
                  </h3>
                  <p className="mt-2.5 text-[14px] leading-[1.65] text-[#0F0F13]/50">{s.desc}</p>
                </div>
              </FadeIn>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ── Three Pillars ── */
const PILLARS = [
  {
    title: "Integrity",
    sub: "Honesty you can count on",
    desc: "Handling someone else's business finances is an act of trust, not a transaction. Every number the platform shows is one you can act on without a second guess. Transparent pricing, no hidden fees.",
    icon: Shield,
    color: "#1C2B4A",
  },
  {
    title: "Excellent",
    sub: "Enterprise-grade, UMKM-scaled",
    desc: 'UMKM owners have historically been offered "good enough." Excellence rejects that: your financial infrastructure should be as reliable and well-designed as anything a large corporation runs.',
    icon: DollarSign,
    color: "#C89B3C",
  },
  {
    title: "Prudent",
    sub: "Reasoning, made operational",
    desc: "Cash flow alerts before a shortfall becomes a crisis. Forecasting that surfaces risk early. Conservative defaults that protect you from your own optimism when the numbers say otherwise.",
    icon: TrendingUp,
    color: "#B1543A",
  },
];

function PillarsSection() {
  return (
    <section id="pillars" className="relative overflow-hidden bg-[#1C2B4A] py-24 sm:py-28 lg:py-32">
      <div
        className="pointer-events-none absolute top-0 left-1/2 h-[400px] w-[600px] -translate-x-1/2 rounded-full bg-[#C89B3C]/[0.04] blur-[100px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn className="mx-auto max-w-2xl text-center">
          <span className="mb-4 inline-block text-[12px] font-semibold tracking-[0.12em] text-[#C89B3C] uppercase">
            The Three Pillars
          </span>
          <h2 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] font-bold leading-[1.15] tracking-[-0.02em] text-[#F6F1E7]">
            Every decision we make is measured against these
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-[15px] leading-[1.7] text-[#F6F1E7]/50">
            Not aspirational language, the operating standard.
          </p>
        </FadeIn>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:mt-16 lg:grid-cols-3 lg:gap-6">
          {PILLARS.map((p, i) => (
            <FadeIn key={p.title} delay={i * 0.1}>
              <div className="pillar-card h-full rounded-2xl p-7 sm:p-8">
                <div
                  className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl"
                  style={{ background: `${p.color}20` }}
                >
                  <p.icon className="h-6 w-6" style={{ color: p.color }} strokeWidth={1.8} />
                </div>
                <h3 className="font-heading text-xl font-bold text-[#F6F1E7] sm:text-2xl">
                  {p.title}
                </h3>
                <p className="mt-1 text-[13px] font-medium text-[#C89B3C]">{p.sub}</p>
                <p className="mt-4 text-[14px] leading-[1.7] text-[#F6F1E7]/50">{p.desc}</p>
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
  { value: "64M+", label: "UMKM in Indonesia" },
  { value: "3", label: "Core Product Pillars" },
  { value: "2026", label: "Year Founded" },
  { value: "100%", label: "Indonesian-Built" },
];

function StatsSection() {
  return (
    <section className="bg-white py-20">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid grid-cols-2 gap-0 md:grid-cols-4">
          {STATS.map((s, i) => (
            <FadeIn key={s.label} delay={i * 0.08} className="stat-item py-6 text-center md:py-0">
              <p className="font-heading text-[clamp(1.75rem,4vw,2.75rem)] font-bold tracking-tight text-[#1C2B4A]">
                {s.value}
              </p>
              <p className="mt-1.5 text-[13px] font-medium text-[#0F0F13]/40">{s.label}</p>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Who We Serve ── */
const PAIN_GAIN = [
  {
    pain: "Losing hours every week to manual records and reconciliation.",
    gain: "Time back, structure that doesn't require a finance background to use.",
  },
  {
    pain: "Blindsided by cash flow gaps they didn't see coming.",
    gain: "Foresight, cash flow visibility and forecasting built into the everyday product.",
  },
  {
    pain: "Priced out of, or overwhelmed by, enterprise-grade financial tools.",
    gain: "Dignity, tools as capable as anything a large corporation runs, priced for your business.",
  },
];

function AboutSection() {
  return (
    <section id="about" className="bg-[#F6F1E7] py-24 sm:py-28 lg:py-32">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid items-start gap-14 lg:grid-cols-2 lg:gap-20">
          <FadeIn>
            <span className="mb-4 inline-block text-[12px] font-semibold tracking-[0.12em] text-[#C89B3C] uppercase">
              Who We Serve
            </span>
            <h2 className="font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] font-bold leading-[1.15] tracking-[-0.02em] text-[#1C2B4A]">
              Built for the real heartbeat of Indonesia&apos;s economy
            </h2>
            <p className="mt-5 text-[15px] leading-[1.7] text-[#0F0F13]/50">
              Owners and operators of Indonesian UMKM: traders, workshop owners, small
              manufacturers, and service businesses who currently manage their finances through
              manual bookkeeping, spreadsheets, or memory.
            </p>
            <p className="mt-4 text-[15px] leading-[1.7] text-[#0F0F13]/50">
              They don&apos;t have a dedicated finance team. They don&apos;t need one to see
              clearly.
            </p>
          </FadeIn>

          <div className="space-y-4">
            {PAIN_GAIN.map((item, i) => (
              <FadeIn key={i} delay={i * 0.1}>
                <div className="rounded-xl border border-[#1C2B4A]/[0.06] bg-white p-5 transition-shadow hover:shadow-md">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#B1543A]/[0.08]">
                      <TrendingDown className="h-4 w-4 text-[#B1543A]" strokeWidth={2} />
                    </div>
                    <p className="pt-1 text-[14px] leading-[1.6] text-[#0F0F13]/45">{item.pain}</p>
                  </div>
                  <div className="mt-3 flex items-start gap-3.5 border-t border-[#1C2B4A]/[0.04] pt-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
                      <Check className="h-4 w-4 text-emerald-600" strokeWidth={2.5} />
                    </div>
                    <p className="pt-1 text-[14px] leading-[1.6] font-medium text-[#1C2B4A]">
                      {item.gain}
                    </p>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── CTA ── */
function CtaSection({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  return (
    <section id="contact" className="relative overflow-hidden bg-[#1C2B4A] py-24 sm:py-28 lg:py-32">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute top-1/2 left-1/2 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#C89B3C]/[0.05] blur-[120px]" />
      </div>
      <div className="relative mx-auto max-w-2xl px-5 text-center sm:px-8">
        <FadeIn>
          <CompassMark size={52} variant="reversed" className="mx-auto mb-8 opacity-80" />
          <h2 className="font-heading text-[clamp(1.75rem,4vw,2.5rem)] font-bold leading-[1.15] tracking-[-0.02em] text-[#F6F1E7]">
            Ready to see your business clearly?
          </h2>
          <p className="mx-auto mt-5 max-w-lg text-[16px] leading-[1.7] text-[#F6F1E7]/50">
            Join Indonesian UMKM owners who stopped guessing and started reasoning about their
            finances. Start your free trial, no credit card required.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3.5">
            <button
              onClick={onSignup}
              className="btn-gold inline-flex items-center gap-2 rounded-lg px-8 py-3.5 text-[15px] font-semibold"
            >
              Start Free Trial
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              onClick={onLogin}
              className="btn-outline-light inline-flex items-center gap-2 rounded-lg px-8 py-3.5 text-[15px] font-medium"
            >
              Log In
            </button>
          </div>
          <p className="mt-7 text-[12px] text-[#F6F1E7]/30">
            No hidden fees. What you see in your dashboard is what you pay.
          </p>
        </FadeIn>
      </div>
    </section>
  );
}

/* ── Footer ── */
const FOOTER_COLS = [
  {
    title: "Product",
    links: [
      "Bookkeeping",
      "Cash Flow Forecasting",
      "Expense Tracking",
      "Financial Reports",
      "Invoice Management",
      "ERP Integration",
    ],
  },
  { title: "Company", links: ["About Us", "Careers", "Blog", "Press", "Partners"] },
  { title: "Resources", links: ["Help Center", "Documentation", "API Reference", "Community", "Status"] },
  { title: "Legal", links: ["Privacy Policy", "Terms of Service", "Cookie Policy", "Security"] },
];

function Footer() {
  return (
    <footer className="border-t border-[#1C2B4A]/[0.06] bg-[#F6F1E7]">
      <div className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
          <div>
            <CompassLogo variant="primary" className="mb-4" />
            <p className="max-w-[240px] text-[13px] leading-[1.7] text-[#0F0F13]/40">
              Reasoned finance for the businesses that run Indonesia.
            </p>
            <div className="mt-5 flex flex-wrap gap-1.5">
              {["Integrity", "Excellent", "Prudent"].map((p) => (
                <span
                  key={p}
                  className="rounded-full border border-[#1C2B4A]/[0.08] bg-[#1C2B4A]/[0.03] px-3 py-1 text-[10px] font-semibold tracking-wide text-[#1C2B4A]/50 uppercase"
                >
                  {p}
                </span>
              ))}
            </div>
          </div>

          {FOOTER_COLS.map((col) => (
            <div key={col.title}>
              <h4 className="font-heading text-[13px] font-semibold tracking-wide text-[#1C2B4A]">
                {col.title}
              </h4>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link}>
                    <span className="text-[13px] text-[#0F0F13]/40">{link}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-3 border-t border-[#1C2B4A]/[0.06] pt-8 sm:flex-row">
          <p className="text-[12px] text-[#0F0F13]/30">
            &copy; 2026 Nalara Finansial. All rights reserved.
          </p>
          <p className="text-[12px] italic text-[#0F0F13]/25">
            Built with integrity, delivered with excellence, guided by prudence.
          </p>
        </div>
      </div>
    </footer>
  );
}

/* ── Page ── */
export function MarketingHome() {
  const router = useRouter();
  const openLogin = () => router.push("/login");
  const openSignup = () => router.push("/signup");

  return (
    <div className="min-h-screen">
      <Navbar onLogin={openLogin} onSignup={openSignup} />
      <main>
        <HeroSection onLogin={openLogin} onSignup={openSignup} />
        <SolutionsSection />
        <PillarsSection />
        <StatsSection />
        <AboutSection />
        <CtaSection onLogin={openLogin} onSignup={openSignup} />
      </main>
      <Footer />
    </div>
  );
}
