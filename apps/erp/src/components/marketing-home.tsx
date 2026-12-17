"use client";

/**
 * Public marketing homepage for nalarafinansial.com.
 *
 * Brand Book Vol. 02, "The Ledger Edition": this is a Signal-layer surface,
 * where the story is told. It may use Paper, Instrument Serif, glass, Signal
 * Red and Cobalt; those stay scoped to this page and never reach the ERP.
 * The page still uses Sora and IBM Plex Sans for labels and body copy so the
 * apex and the product read as one brand up close.
 *
 * The page is now fully bilingual. It reads the shared LanguageProvider
 * (Bahasa Indonesia first, English one click away), and every visible string,
 * including the product picker and footer, comes from marketing-copy.ts.
 * The approved company profile lives in the About section with the long
 * version on roomy breakpoints and the short version on mobile.
 *
 * Product model: Nalara ERP is the main ledger and covers all five industries
 * on the page. Nalara POS is presented beside it as a separate product that
 * shares the ledger. Never turn POS into a sixth industry module.
 *
 * Motion follows the brand book's 120 / 240 / 420ms cadence. MotionConfig
 * with reducedMotion="user" swaps movement for opacity for visitors who ask
 * for less motion.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, motion, useInView } from "framer-motion";
import { useLanguage } from "@nalara/i18n";
import {
  ArrowRight,
  BookOpen,
  Check,
  Languages,
  Landmark,
  LayoutGrid,
  Layers,
  MapPin,
  Menu,
  MessageCircle,
  ReceiptText,
  Scale,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { CompassLogo, CompassMark } from "@/components/compass-mark";
import {
  LANGUAGE_NAMES,
  MARKETING_COPY,
  type MarketingCopy,
  type MarketingFeatureKey,
  type MarketingPillarKey,
} from "./marketing-copy";

/* ── Signal-layer brand tokens (literal; see file header) ── */
const COBALT = "#0A58A5";
const COBALT_DEEP = "#073E78";
const RED = "#DE3126";
const AMBER = "#C88A2E";
const JADE = "#165B49";
const PAPER = "#EAE6DC";
const PAPER_SOFT = "#F6F3EC";
const INK = "#101C18";
const PINE = "#4A5D56";
const SAGE = "#D4E0D9";
const WHITE = "#FFFFFF";

const DISPLAY_FONT = "var(--font-instrument-serif), Georgia, serif";

/* Brand book motion: 120ms respond, 240ms lift, 420ms settle. */
const SETTLE = 0.42;
const LIFT = 0.24;
const RESPOND = 0.12;
const EASE: [number, number, number, number] = [0.25, 0.1, 0.25, 1];

const FEATURE_ICONS: Record<MarketingFeatureKey, typeof BookOpen> = {
  ledger: BookOpen,
  verticals: Layers,
  tax: ReceiptText,
  bank: Landmark,
  whatsapp: MessageCircle,
  language: Languages,
};

const FEATURE_COLORS: Record<MarketingFeatureKey, string> = {
  ledger: COBALT,
  verticals: JADE,
  tax: AMBER,
  bank: COBALT,
  whatsapp: JADE,
  language: RED,
};

const PILLAR_ICONS = {
  integrity: ShieldCheck,
  excellence: Sparkles,
  prudence: Scale,
} as const;

const PILLAR_COLORS: Record<MarketingPillarKey, string> = {
  integrity: RED,
  excellence: COBALT,
  prudence: JADE,
};

const PRODUCT_META = [
  { key: "erp", name: "Nalara ERP", host: "erp.nalarafinansial.com", icon: LayoutGrid },
  { key: "pos", name: "Nalara POS", host: "pos.nalarafinansial.com", icon: UtensilsCrossed },
] as const;

type PickerMode = "signup" | "login";

/* ── Shared pieces ── */
function SectionLabel({
  number,
  label,
  tone = "light",
}: {
  number: string;
  label: string;
  tone?: "light" | "dark";
}) {
  const accent = tone === "dark" ? AMBER : RED;
  const labelColor = tone === "dark" ? `${PAPER}80` : PINE;
  return (
    <div className="flex items-center gap-3">
      <span className="font-heading text-[11px] font-bold tracking-[0.16em]" style={{ color: accent }}>
        {number}
      </span>
      <span className="h-px w-7" style={{ background: `${accent}80` }} />
      <span className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: labelColor }}>
        {label}
      </span>
    </div>
  );
}

function LiveBadge({ label, dark = false }: { label: string; dark?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold tracking-[0.08em] uppercase"
      style={
        dark
          ? { background: "#112A20", color: "#4ADE80" }
          : { background: "#E6F4EE", color: "#15694B" }
      }
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ background: dark ? "#4ADE80" : "#15694B" }}
      />
      {label}
    </span>
  );
}

/* ── "The Current": the cover illustration, kept flat and open at the top ── */
function TheCurrent({ size = 420, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d="M 72,27 A 36,36 0 1 1 28,27" fill="none" stroke={RED} strokeWidth={17} strokeLinecap="round" />
      <circle cx={50} cy={52} r={27} fill={PAPER} />
      <path
        d="M 50,10 C 61,30 70,46 70,60 C 70,73 61,82 50,82 C 39,82 30,73 30,60 C 30,46 39,30 50,10 Z"
        fill={AMBER}
      />
      <circle cx={50} cy={76} r={6.5} fill={JADE} />
    </svg>
  );
}

/* ── Five trades, one ledger: a quiet echo of the brand book's architecture page ── */
const WHEEL_COLORS = [RED, COBALT, JADE, AMBER, PINE] as const;

function polarToCartesian(cx: number, cy: number, radius: number, angle: number) {
  const radians = ((angle - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(radians),
    y: cy + radius * Math.sin(radians),
  };
}

function wheelArc(startAngle: number, endAngle: number) {
  const start = polarToCartesian(100, 100, 80, startAngle);
  const end = polarToCartesian(100, 100, 80, endAngle);
  return `M ${start.x} ${start.y} A 80 80 0 0 1 ${end.x} ${end.y}`;
}

const WHEEL_SEGMENTS = WHEEL_COLORS.map((color, index) => ({
  color,
  path: wheelArc(index * 72 + 2.5, (index + 1) * 72 - 2.5),
}));

function FiveTradesWheel({
  size = 210,
  title,
  sub,
}: {
  size?: number;
  title: string;
  sub: string;
}) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden="true">
        <circle
          cx="100"
          cy="100"
          r="95"
          fill="none"
          stroke={INK}
          strokeOpacity="0.16"
          strokeWidth="1"
          strokeDasharray="1 5"
        />
        <g>
          {WHEEL_SEGMENTS.map((segment) => (
            <path
              key={segment.color}
              d={segment.path}
              fill="none"
              stroke={segment.color}
              strokeWidth="22"
            />
          ))}
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
        <span
          className="leading-[0.95]"
          style={{ fontFamily: DISPLAY_FONT, fontSize: size > 200 ? 21 : 18, color: INK }}
        >
          {title}
        </span>
        <span
          className="mt-2 max-w-[110px] text-[7.5px] font-bold leading-[1.4] tracking-[0.18em] uppercase"
          style={{ color: PINE }}
        >
          {sub}
        </span>
      </div>
    </div>
  );
}

/* ── Quiet in-view reveal, settled at the brand's 420ms pace ── */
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
      initial={{ opacity: 0, y: 18 }}
      animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
      transition={{ duration: SETTLE, ease: EASE, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function SplitHeader({
  number,
  label,
  headline,
  tone = "light",
  align = "end",
  children,
}: {
  number: string;
  label: string;
  headline: string;
  tone?: "light" | "dark";
  align?: "start" | "end";
  children: ReactNode;
}) {
  return (
    <div
      className={`grid gap-7 lg:grid-cols-[0.98fr_1.02fr] ${
        align === "end" ? "lg:items-end" : "lg:items-start"
      }`}
    >
      <div>
        <SectionLabel number={number} label={label} tone={tone} />
        <h2
          className="mt-4 text-[clamp(2.45rem,4.7vw,4rem)] leading-[1.02] font-normal tracking-[-0.01em] text-balance"
          style={{ color: tone === "dark" ? PAPER : INK, fontFamily: DISPLAY_FONT }}
        >
          {headline}
        </h2>
      </div>
      <div>{children}</div>
    </div>
  );
}

/* ── Language switch: ID first, EN one click away ── */
function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLanguage();
  const copy = MARKETING_COPY[lang];
  const target = lang === "en" ? "id" : "en";
  const targetLabel = `${copy.language.switchTo} ${LANGUAGE_NAMES[target]}`;

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => setLang(target)}
        aria-label={targetLabel}
        title={targetLabel}
        className="inline-flex h-9 min-w-9 items-center justify-center rounded-full border px-2 font-heading text-[11px] font-bold tracking-[0.08em] transition-colors md:hidden"
        style={{ borderColor: `${PAPER}38`, color: PAPER, background: `${PAPER}0d` }}
      >
        {target.toUpperCase()}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={copy.language.label}
      className="hidden items-center rounded-full border p-0.5 md:inline-flex"
      style={{ borderColor: `${PAPER}33`, background: `${INK}1a` }}
    >
      {(["id", "en"] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          aria-label={LANGUAGE_NAMES[code]}
          title={LANGUAGE_NAMES[code]}
          className="rounded-full px-2.5 py-1 font-heading text-[10px] font-bold tracking-[0.08em] transition-colors"
          style={{
            background: lang === code ? PAPER : "transparent",
            color: lang === code ? INK : `${PAPER}b3`,
          }}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/* ── Product picker ── */
function ProductPicker({
  mode,
  copy,
  onClose,
}: {
  mode: PickerMode;
  copy: MarketingCopy;
  onClose: () => void;
}) {
  const title = mode === "signup" ? copy.picker.titleSignup : copy.picker.titleLogin;
  const sub = mode === "signup" ? copy.picker.subSignup : copy.picker.subLogin;
  const note = mode === "signup" ? copy.picker.noteSignup : copy.picker.noteLogin;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: RESPOND }}
      className="fixed inset-0 z-[100] flex items-center justify-center px-5 backdrop-blur-sm"
      style={{ background: `${INK}99` }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: LIFT, ease: EASE }}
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
            type="button"
            onClick={onClose}
            aria-label={copy.picker.close}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/[0.06]"
            style={{ color: `${INK}80` }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          {PRODUCT_META.map((p) => {
            const Icon = p.icon;
            const tagline = p.key === "erp" ? copy.picker.erpTagline : copy.picker.posTagline;
            return (
              <a
                key={p.key}
                href={`https://${p.host}/${mode}`}
                className="group flex items-center gap-4 rounded-xl border bg-white p-4 text-left transition-all hover:shadow-[0_2px_16px_rgba(10,88,165,0.1)]"
                style={{ borderColor: SAGE }}
              >
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: `${COBALT}10`, color: COBALT }}
                >
                  <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-heading text-[15px] font-semibold" style={{ color: INK }}>
                    {p.name}
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-[1.5]" style={{ color: `${INK}80` }}>
                    {tagline}
                  </p>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                  style={{ color: `${INK}40` }}
                  aria-hidden="true"
                />
              </a>
            );
          })}
        </div>

        <p className="mt-5 text-center text-[12px]" style={{ color: `${INK}66` }}>
          {note}
        </p>
      </motion.div>
    </motion.div>
  );
}

/* ── Navbar ── */
function Navbar({
  copy,
  onLogin,
  onSignup,
}: {
  copy: MarketingCopy;
  onLogin: () => void;
  onSignup: () => void;
}) {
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
        boxShadow: scrolled
          ? "0 1px 0 rgba(234,230,220,0.08), 0 4px 20px rgba(7,62,120,0.25)"
          : "none",
        backdropFilter: scrolled ? "blur(12px)" : undefined,
        WebkitBackdropFilter: scrolled ? "blur(12px)" : undefined,
      }}
    >
      <nav className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <a href="#top" aria-label="Nalara Finansial" className="shrink-0">
          <CompassLogo variant="reversed" />
        </a>

        <div className="hidden items-center gap-7 md:flex">
          {copy.nav.links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="mk-nav-link text-[13px] font-medium tracking-wide transition-colors"
              style={{ color: `${PAPER}cc` }}
            >
              {l.label}
            </a>
          ))}
          <LanguageSwitch />
          <button
            type="button"
            onClick={onLogin}
            className="text-[13px] font-medium transition-colors hover:opacity-100"
            style={{ color: `${PAPER}b3` }}
          >
            {copy.nav.login}
          </button>
          <button
            type="button"
            onClick={onSignup}
            className="mk-btn-red ml-2 inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[13px] font-semibold"
          >
            {copy.nav.signup}
          </button>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <LanguageSwitch compact />
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-white/10"
            style={{ color: PAPER }}
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? copy.nav.closeMenu : copy.nav.openMenu}
            aria-expanded={mobileOpen}
            aria-controls="marketing-mobile-nav"
          >
            {mobileOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="marketing-mobile-nav"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: LIFT, ease: EASE }}
            className="overflow-hidden border-t px-5 pb-5 md:hidden"
            style={{ borderColor: "rgba(234,230,220,0.08)", background: COBALT_DEEP }}
          >
            <div className="flex flex-col gap-1 pt-2">
              {copy.nav.links.map((l) => (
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
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogin();
                }}
                className="mt-2 block rounded-lg px-4 py-2.5 text-center text-sm font-medium transition-colors hover:bg-white/[0.06]"
                style={{ color: `${PAPER}b3` }}
              >
                {copy.nav.login}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignup();
                }}
                className="mk-btn-red mt-1 block rounded-lg px-4 py-2.5 text-center text-sm font-semibold"
              >
                {copy.nav.signup}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

/* ── Hero ── */
function HeroSection({ copy, onSignup }: { copy: MarketingCopy; onSignup: () => void }) {
  return (
    <section className="relative flex min-h-[100svh] items-center overflow-hidden" style={{ background: COBALT }}>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          className="absolute -top-40 -right-40 h-[600px] w-[600px] rounded-full opacity-30 blur-[120px]"
          style={{ background: COBALT_DEEP }}
        />
        <div
          className="absolute -bottom-60 -left-32 h-[500px] w-[500px] rounded-full opacity-[0.08] blur-[100px]"
          style={{ background: RED }}
        />
      </div>

      <div className="relative mx-auto w-full max-w-[1200px] px-5 pt-32 pb-16 sm:px-8 sm:pb-20 lg:pb-24">
        <div className="grid items-center gap-14 lg:grid-cols-[1fr_420px]">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: SETTLE, ease: EASE }}
            >
              <span
                className="mb-8 inline-flex items-center gap-2.5 rounded-full border px-4 py-1.5 text-[11px] font-semibold tracking-[0.08em] uppercase"
                style={{ borderColor: `${RED}66`, background: `${RED}1c`, color: "#ffb4ab" }}
              >
                <CompassMark size={14} variant="reversed" />
                {copy.hero.eyebrow}
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: SETTLE, ease: EASE, delay: 0.06 }}
              className="text-[clamp(3rem,6.4vw,5.4rem)] leading-[0.99] font-normal tracking-[-0.015em] text-balance"
              style={{ color: PAPER, fontFamily: DISPLAY_FONT }}
            >
              {copy.hero.title1}{" "}
              <em style={{ color: AMBER }}>{copy.hero.titleEm}</em>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: SETTLE, ease: EASE, delay: 0.12 }}
              className="mt-6 max-w-xl text-[16.5px] leading-[1.72]"
              style={{ color: `${PAPER}cc` }}
            >
              {copy.hero.body}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: SETTLE, ease: EASE, delay: 0.18 }}
              className="mt-10 flex flex-wrap gap-3.5"
            >
              <button
                type="button"
                onClick={onSignup}
                className="mk-btn-red inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-semibold"
              >
                {copy.hero.primaryCta}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href="#products"
                className="mk-btn-outline inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-medium"
              >
                {copy.hero.secondaryCta}
              </a>
            </motion.div>
          </div>

          <motion.figure
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: EASE, delay: 0.3 }}
            className="hidden flex-col items-center justify-self-center lg:flex"
          >
            <TheCurrent size={420} />
            <figcaption
              className="mt-5 text-[10px] font-semibold tracking-[0.22em] uppercase"
              style={{ color: `${PAPER}66` }}
            >
              {copy.hero.illustrationCaption}
            </figcaption>
          </motion.figure>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: EASE, delay: 0.3 }}
          className="mt-12 flex justify-center lg:hidden"
        >
          <TheCurrent size={250} className="h-auto max-w-full" />
        </motion.div>
      </div>
    </section>
  );
}

/* ── Products: ERP carries all five trades; POS is the separate counter product ── */
function ProductsSection({ copy, onSignup }: { copy: MarketingCopy; onSignup: () => void }) {
  const { erp, pos } = copy.products;
  return (
    <section id="products" className="py-24 sm:py-28" style={{ background: PAPER }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn>
          <SplitHeader number="01" label={copy.products.label} headline={copy.products.headline}>
            <p className="text-[16.5px] leading-[1.7]" style={{ color: PINE }}>
              {copy.products.intro}
            </p>
            <p
              className="mt-3 text-[17px] italic"
              style={{ color: INK, fontFamily: DISPLAY_FONT }}
            >
              {copy.products.quote}
            </p>
          </SplitHeader>
        </FadeIn>

        <div className="mt-12 grid gap-6 lg:grid-cols-12">
          <FadeIn className="lg:col-span-8">
            <article
              id="erp"
              className="mk-lift flex h-full flex-col overflow-hidden rounded-3xl border bg-white"
              style={{ borderColor: SAGE }}
            >
              <div className="grid flex-1 gap-8 p-7 sm:p-9 lg:grid-cols-[1.02fr_0.98fr]">
                <div className="flex flex-col">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                        style={{ background: `${COBALT}10`, color: COBALT }}
                      >
                        <LayoutGrid className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
                      </div>
                      <div>
                        <p
                          className="text-[11px] font-bold tracking-[0.1em] uppercase"
                          style={{ color: AMBER }}
                        >
                          {erp.tag}
                        </p>
                        <h3 className="font-heading mt-0.5 text-2xl font-bold" style={{ color: INK }}>
                          {erp.name}
                        </h3>
                      </div>
                    </div>
                    <LiveBadge label={erp.badge} />
                  </div>

                  <p className="mt-5 text-[15px] leading-[1.7]" style={{ color: PINE }}>
                    {erp.description}
                  </p>

                  <ul className="mt-6 flex flex-col gap-2.5">
                    {erp.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5 text-[13.5px]" style={{ color: INK }}>
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0"
                          style={{ color: JADE }}
                          strokeWidth={2.5}
                          aria-hidden="true"
                        />
                        {bullet}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-3 pt-7">
                    <button
                      type="button"
                      onClick={onSignup}
                      className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                      style={{ background: COBALT }}
                    >
                      {erp.cta}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="text-[12px]" style={{ color: `${PINE}99` }}>
                      {erp.host}
                    </span>
                  </div>
                </div>

                <div
                  className="flex flex-col items-center justify-center gap-5 rounded-2xl p-5"
                  style={{ background: PAPER_SOFT }}
                >
                  <FiveTradesWheel size={210} title={erp.wheelTitle} sub={erp.wheelSub} />
                  <div className="w-full">
                    <p
                      className="text-center text-[10px] font-bold tracking-[0.18em] uppercase"
                      style={{ color: PINE }}
                    >
                      {erp.modulesLabel}
                    </p>
                    <ol className="mt-3">
                      {erp.modules.map((module, index) => (
                        <li
                          key={module.name}
                          className="flex items-start gap-3 border-t py-2.5 first:border-t-0 first:pt-0 last:pb-0"
                          style={{ borderColor: `${INK}12` }}
                        >
                          <span
                            className="font-heading mt-0.5 text-[11px] font-bold"
                            style={{ color: RED }}
                          >
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span>
                            <span
                              className="font-heading block text-[13px] font-semibold"
                              style={{ color: INK }}
                            >
                              {module.name}
                            </span>
                            <span
                              className="mt-0.5 block text-[11.5px] leading-[1.5]"
                              style={{ color: PINE }}
                            >
                              {module.detail}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            </article>
          </FadeIn>

          <FadeIn delay={0.08} className="lg:col-span-4">
            <article
              id="pos"
              className="mk-lift flex h-full flex-col rounded-3xl p-7"
              style={{ background: INK }}
            >
              <div className="flex items-start justify-between gap-4">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: "#ffffff12", color: PAPER }}
                >
                  <UtensilsCrossed className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
                </div>
                <LiveBadge label={pos.badge} dark />
              </div>

              <p
                className="mt-5 text-[11px] font-bold tracking-[0.1em] uppercase"
                style={{ color: AMBER }}
              >
                {pos.tag}
              </p>
              <h3 className="font-heading mt-1 text-2xl font-bold" style={{ color: PAPER }}>
                {pos.name}
              </h3>
              <p className="mt-3 text-[14px] leading-[1.68]" style={{ color: `${PAPER}b3` }}>
                {pos.description}
              </p>

              <ul className="mt-5 flex flex-col gap-2.5">
                {pos.bullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2.5 text-[13px]" style={{ color: `${PAPER}d9` }}>
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: "#4ADE80" }}
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                    {bullet}
                  </li>
                ))}
              </ul>

              <p className="mt-auto pt-7 text-[12.5px] italic" style={{ color: `${PAPER}80` }}>
                {pos.note}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
                <button
                  type="button"
                  onClick={onSignup}
                  className="mk-btn-outline inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[13px] font-semibold"
                >
                  {pos.cta}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="text-[12px]" style={{ color: `${PAPER}66` }}>
                  {pos.host}
                </span>
              </div>
            </article>
          </FadeIn>
        </div>
      </div>
    </section>
  );
}

/* ── Platform: the concrete system behind the profile ── */
function PlatformSection({ copy }: { copy: MarketingCopy }) {
  return (
    <section id="solutions" className="py-24 sm:py-28" style={{ background: PAPER_SOFT }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn>
          <SplitHeader number="02" label={copy.platform.label} headline={copy.platform.headline}>
            <p className="text-[16.5px] leading-[1.7]" style={{ color: PINE }}>
              {copy.platform.intro}
            </p>
          </SplitHeader>
        </FadeIn>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {copy.platform.features.map((feature, index) => {
            const Icon = FEATURE_ICONS[feature.key];
            const accent = FEATURE_COLORS[feature.key];
            return (
              <FadeIn key={feature.key} delay={index * 0.04} className="h-full">
                <article
                  className="mk-lift h-full rounded-2xl border bg-white p-7"
                  style={{ borderColor: SAGE }}
                >
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-lg"
                    style={{ background: `${accent}12`, color: accent }}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </div>
                  <h3 className="font-heading mt-5 text-[16px] font-semibold" style={{ color: INK }}>
                    {feature.title}
                  </h3>
                  <p className="mt-2.5 text-[14px] leading-[1.65]" style={{ color: PINE }}>
                    {feature.description}
                  </p>
                </article>
              </FadeIn>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ── Three operating standards ── */
function PillarsSection({ copy }: { copy: MarketingCopy }) {
  return (
    <section id="pillars" className="py-24 sm:py-28" style={{ background: INK }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn>
          <SplitHeader
            number="03"
            label={copy.pillars.label}
            headline={copy.pillars.headline}
            tone="dark"
          >
            <p className="text-[16.5px] leading-[1.7]" style={{ color: `${PAPER}99` }}>
              {copy.pillars.intro}
            </p>
          </SplitHeader>
        </FadeIn>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {copy.pillars.items.map((pillar, index) => {
            const Icon = PILLAR_ICONS[pillar.key];
            const color = PILLAR_COLORS[pillar.key];
            return (
              <FadeIn key={pillar.key} delay={index * 0.06} className="h-full">
                <article className="mk-pillar flex h-full flex-col overflow-hidden rounded-2xl">
                  <div
                    className="flex min-h-[190px] flex-col justify-between p-6 sm:p-7"
                    style={{ background: color }}
                  >
                    <div className="flex items-start justify-between">
                      <span
                        className="text-[42px] leading-none italic"
                        style={{ fontFamily: DISPLAY_FONT, color: WHITE }}
                      >
                        {pillar.numeral}
                      </span>
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-full border"
                        style={{ borderColor: "#FFFFFF66", color: WHITE }}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                      </span>
                    </div>
                    <div>
                      <h3
                        className="text-[2.15rem] leading-none font-normal"
                        style={{ fontFamily: DISPLAY_FONT, color: WHITE }}
                      >
                        {pillar.name}
                      </h3>
                      <p
                        className="mt-2 text-[10.5px] font-bold tracking-[0.16em] uppercase"
                        style={{ color: "#FFFFFFb3" }}
                      >
                        {pillar.built}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-6 sm:p-7" style={{ background: PAPER_SOFT }}>
                    <p className="text-[13.5px] leading-[1.65]" style={{ color: INK }}>
                      {pillar.practice}
                    </p>
                    <div className="my-5 h-px" style={{ background: `${INK}16` }} />
                    <p
                      className="text-[10px] font-bold tracking-[0.16em] uppercase"
                      style={{ color: PINE }}
                    >
                      {copy.pillars.testLabel}
                    </p>
                    <p
                      className="mt-2 text-[20px] leading-[1.3] italic"
                      style={{ color: INK, fontFamily: DISPLAY_FONT }}
                    >
                      {pillar.test}
                    </p>
                    <p
                      className="mt-5 text-[10px] font-bold tracking-[0.16em] uppercase"
                      style={{ color: PINE }}
                    >
                      {copy.pillars.inPracticeLabel}
                    </p>
                    <ul className="mt-3 flex flex-col gap-2.5">
                      {pillar.bullets.map((bullet) => (
                        <li
                          key={bullet}
                          className="flex items-start gap-2 text-[13px] leading-[1.6]"
                          style={{ color: PINE }}
                        >
                          <span
                            className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ background: color }}
                          />
                          {bullet}
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              </FadeIn>
            );
          })}
        </div>

        <FadeIn delay={0.18} className="mt-8">
          <div
            className="flex flex-col justify-between gap-3 rounded-2xl px-6 py-5 sm:flex-row sm:items-center"
            style={{ background: RED }}
          >
            <p
              className="text-[11px] font-bold tracking-[0.1em] uppercase"
              style={{ color: "#FFFFFFe6" }}
            >
              {copy.pillars.bannerLeft}
            </p>
            <p className="text-[22px] italic" style={{ color: WHITE, fontFamily: DISPLAY_FONT }}>
              {copy.pillars.bannerRight}
            </p>
          </div>
        </FadeIn>
      </div>
    </section>
  );
}

/* ── Facts band ── */
function StatsSection({ copy }: { copy: MarketingCopy }) {
  return (
    <section className="py-16" style={{ background: PAPER }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {copy.stats.map((stat) => (
            <div key={stat.label} className="mk-stat text-center">
              <p
                className="text-[clamp(2.1rem,3.5vw,2.9rem)] leading-none"
                style={{ color: JADE, fontFamily: DISPLAY_FONT }}
              >
                {stat.value}
              </p>
              <p className="mt-2.5 text-[12px] font-medium tracking-wide" style={{ color: PINE }}>
                {stat.label}
              </p>
            </div>
          ))}
        </FadeIn>
      </div>
    </section>
  );
}

/* ── About: the approved company profile ── */
function AboutSection({ copy, onSignup }: { copy: MarketingCopy; onSignup: () => void }) {
  return (
    <section id="about" className="py-24 sm:py-28" style={{ background: PAPER_SOFT }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <FadeIn>
          <SplitHeader
            number="04"
            label={copy.about.label}
            headline={copy.about.headline}
            align="start"
          >
            <div>
              <div className="hidden md:block">
                {copy.about.main.map((paragraph, index) => (
                  <p
                    key={paragraph}
                    className={`${index === 0 ? "mk-about-lead " : "mt-5 "}text-[16.5px] leading-[1.78]`}
                    style={{ color: PINE }}
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
              <p className="text-[15.5px] leading-[1.72] md:hidden" style={{ color: PINE }}>
                {copy.about.short}
              </p>
              <div className="mt-7">
                <button
                  type="button"
                  onClick={onSignup}
                  className="mk-btn-red inline-flex items-center gap-2 rounded-lg px-6 py-3 text-[14px] font-semibold"
                >
                  {copy.about.cta}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </SplitHeader>
        </FadeIn>
      </div>
    </section>
  );
}

/* ── Closing CTA ── */
function CtaSection({
  copy,
  onSignup,
  onLogin,
}: {
  copy: MarketingCopy;
  onSignup: () => void;
  onLogin: () => void;
}) {
  return (
    <section
      id="contact"
      className="relative overflow-hidden py-28 text-center sm:py-32"
      style={{ background: COBALT }}
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          className="absolute top-1/2 left-1/2 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20 blur-[120px]"
          style={{ background: COBALT_DEEP }}
        />
      </div>
      <FadeIn className="relative mx-auto max-w-2xl px-5">
        <CompassMark size={52} variant="reversed" className="mx-auto mb-8 opacity-90" />
        <h2
          className="text-[clamp(2.1rem,4.4vw,3.2rem)] leading-[1.08] font-normal text-balance"
          style={{ color: PAPER, fontFamily: DISPLAY_FONT }}
        >
          {copy.cta.headline}
        </h2>
        <p className="mt-5 text-[16px] leading-[1.7]" style={{ color: `${PAPER}b3` }}>
          {copy.cta.body}
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3.5">
          <button
            type="button"
            onClick={onSignup}
            className="mk-btn-red inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-semibold"
          >
            {copy.cta.primary}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onLogin}
            className="mk-btn-outline inline-flex items-center gap-2 rounded-lg px-7 py-3 text-[15px] font-medium"
          >
            {copy.cta.secondary}
          </button>
        </div>
        <p className="mt-6 text-[12.5px]" style={{ color: `${PAPER}66` }}>
          {copy.cta.note}
        </p>
      </FadeIn>
    </section>
  );
}

/* ── Footer ── */
function Footer({ copy }: { copy: MarketingCopy }) {
  return (
    <footer className="py-16" style={{ background: INK }}>
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <CompassLogo variant="reversed" className="mb-4" />
            <p className="max-w-xs text-[13.5px] leading-[1.65]" style={{ color: `${PAPER}80` }}>
              {copy.footer.tagline}
            </p>
          </div>
          {copy.footer.columns.map((col) => (
            <div key={col.title}>
              <p
                className="text-[11px] font-bold tracking-[0.12em] uppercase"
                style={{ color: `${PAPER}52` }}
              >
                {col.title}
              </p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {col.links.map((link) => (
                  <li key={link.label} className="text-[13.5px]" style={{ color: `${PAPER}99` }}>
                    {link.href ? (
                      <a href={link.href} className="transition-colors hover:text-[#eae6dc]">
                        {link.label}
                      </a>
                    ) : (
                      link.label
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div
          className="mt-14 flex flex-col items-center justify-between gap-4 border-t pt-7 text-[12.5px] sm:flex-row"
          style={{ borderColor: `${PAPER}14`, color: `${PAPER}52` }}
        >
          <span>
            © {new Date().getFullYear()} Nalara Finansial. {copy.footer.rights}
          </span>
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {copy.footer.builtIn}
          </span>
        </div>
      </div>
    </footer>
  );
}

/* ── Page ── */
export function MarketingHome() {
  const { lang } = useLanguage();
  const copy = MARKETING_COPY[lang];
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const openLogin = () => setPicker("login");
  const openSignup = () => setPicker("signup");

  useEffect(() => {
    const seo = MARKETING_COPY[lang].seo;
    const applySeo = () => {
      document.title = seo.title;
      const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      const ogTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
      const ogDescription = document.querySelector<HTMLMetaElement>('meta[property="og:description"]');
      if (description) description.content = seo.description;
      if (ogTitle) ogTitle.content = seo.title;
      if (ogDescription) ogDescription.content = seo.description;
    };
    applySeo();
    // Next's metadata reconciliation can re-assert the server-rendered title
    // during hydration, right after this effect runs. Re-apply once hydration
    // settles so a stored English preference keeps the English title.
    const timer = window.setTimeout(applySeo, 100);
    return () => window.clearTimeout(timer);
  }, [lang]);

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" style={{ background: PAPER }}>
        <Navbar copy={copy} onLogin={openLogin} onSignup={openSignup} />
        <main>
          <HeroSection copy={copy} onSignup={openSignup} />
          <ProductsSection copy={copy} onSignup={openSignup} />
          <PlatformSection copy={copy} />
          <PillarsSection copy={copy} />
          <StatsSection copy={copy} />
          <AboutSection copy={copy} onSignup={openSignup} />
          <CtaSection copy={copy} onSignup={openSignup} onLogin={openLogin} />
        </main>
        <Footer copy={copy} />
        <AnimatePresence>
          {picker && (
            <ProductPicker mode={picker} copy={copy} onClose={() => setPicker(null)} />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
