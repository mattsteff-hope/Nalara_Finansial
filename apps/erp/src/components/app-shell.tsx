"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Lightbulb,
  LifeBuoy,
  LogOut,
  Menu,
  PiggyBank,
  Pin,
  PinOff,
  Layers,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { cn } from "@nalara/ui/utils";
import { CompassLogo } from "@/components/compass-mark";
import { LanguageSwitch } from "@/components/language-switch";
import { QuickCreateMenu } from "@/components/quick-create-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { posAppUrl } from "@/lib/app-urls";
import { searchPaletteRecords, type QuickSearchResults } from "@/app/dashboard/quick-search-actions";

type ShellNavItem = {
  href: string;
  labelKey: string;
  icon: LucideIcon;
  external?: boolean;
  /** Extra pathname prefixes that should keep this item active. */
  activePrefixes?: string[];
  /** Only render for these roles. */
  visibility?: "clientAdmin" | "platformAdmin";
};

type ShellNavSection = {
  labelKey: string;
  items: ShellNavItem[];
};

type SearchEntry = ShellNavItem & { sectionLabelKey: string };

type PaletteEntry = {
  key: string;
  href: string;
  label: string;
  sectionLabel: string;
  icon: LucideIcon;
  external?: boolean;
  hint?: string;
};

type SidebarRailTooltip = { label: string; top: number };

const QUICK_ACTION_ENTRIES = [
  { href: "/dashboard/accounting#entries", labelKey: "desk.quickJournal", icon: BookOpen },
  { href: "/dashboard/accounting#invoices", labelKey: "desk.quickInvoice", icon: ReceiptText },
  { href: "/dashboard/accounting#bills", labelKey: "acctPurchases.bill.new", icon: FileText },
] as const;

const EMPTY_QUICK_SEARCH: QuickSearchResults = { invoices: [], customers: [] };

const SIDEBAR_PIN_KEY = "nalara.workspace-sidebar.pinned.v1";
const SIDEBAR_HINT_KEY = "nalara.workspace-sidebar.hover-hint-seen.v1";
const SIDEBAR_RECENT_KEY = "nalara.workspace-sidebar.recent.v1";
const SIDEBAR_HOVER_DELAY_MS = 260;
const MAX_SIDEBAR_RECENT = 4;
const SIDEBAR_RAIL_WIDTH = 68;
const SIDEBAR_OPEN_WIDTH = 252;

function isNavItemActive(item: ShellNavItem, pathname: string | null) {
  return (
    !item.external &&
    (pathname === item.href ||
      (item.href !== "/dashboard" && Boolean(pathname?.startsWith(item.href))) ||
      Boolean(item.activePrefixes?.some((prefix) => pathname?.startsWith(prefix))))
  );
}

/**
 * The Enterprise ERP shell from Brand Book Vol. 02 §10 "Desktop UI".
 *
 * Composition, from the outside in:
 *   Fern Mist canvas → persistent left workspace sidebar → compact top bar
 *   → one Pure Ledger White workspace sheet.
 *
 * The shell carries Nalara identity and the company identity, never a
 * company-chosen accent colour: Option 24 fixes the palette. Navigation
 * is role-aware, active state follows the route, and a small command
 * palette gives the keyboard-first path the book calls for.
 */
export function AppShell({
  companyName,
  logoDataUrl,
  warehouseName,
  activeUserCount,
  userName,
  userEmail,
  role,
  isClientAdmin,
  isPlatformAdmin,
  signOutAction,
  children,
}: {
  companyName: string | null;
  logoDataUrl: string | null;
  warehouseName: string | null;
  activeUserCount: number;
  userName: string;
  userEmail: string;
  role: string;
  isClientAdmin: boolean;
  isPlatformAdmin: boolean;
  signOutAction: () => Promise<void>;
  children: ReactNode;
}) {
  const { t, roleLabel } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [sidebarFocused, setSidebarFocused] = useState(false);
  const [sidebarHintVisible, setSidebarHintVisible] = useState(false);
  const [railTooltip, setRailTooltip] = useState<SidebarRailTooltip | null>(null);
  const [recentHrefs, setRecentHrefs] = useState<string[]>([]);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recordResults, setRecordResults] = useState<QuickSearchResults>(EMPTY_QUICK_SEARCH);
  const [recordSearching, setRecordSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [modKey, setModKey] = useState("Ctrl");

  const userMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const sidebarCloseTimer = useRef<number | null>(null);
  const sidebarOpenTimer = useRef<number | null>(null);
  const sidebarPinHydrated = useRef(false);
  const sidebarHintBootstrapped = useRef(false);
  const recentHrefsHydrated = useRef(false);
  const quickSearchSeq = useRef(0);
  const sidebarExpanded = sidebarPinned || sidebarHovered || sidebarFocused;

  const sections = useMemo<ShellNavSection[]>(() => {
    const workspace: ShellNavItem[] = [
      { href: "/dashboard", labelKey: "shell.nav.overview", icon: LayoutDashboard },
      {
        href: "/dashboard/accounting",
        labelKey: "shell.nav.accounting",
        icon: BookOpen,
        activePrefixes: ["/dashboard/accounting"],
      },
      { href: "/dashboard/annual-budget", labelKey: "shell.nav.annualBudget", icon: PiggyBank },
      { href: "/dashboard/projects", labelKey: "shell.nav.projects", icon: FolderOpen },
      { href: "/dashboard/company-wide", labelKey: "shell.nav.companyWide", icon: Layers },
    ];
    if (!isPlatformAdmin) {
      workspace.push({ href: "/dashboard/support", labelKey: "shell.nav.support", icon: LifeBuoy });
    }

    const apps: ShellNavItem[] = [
      { href: posAppUrl("/"), labelKey: "shell.nav.pos", icon: Store, external: true },
    ];

    const account: ShellNavItem[] = [];
    if (isClientAdmin) {
      account.push({ href: "/dashboard/settings", labelKey: "shell.nav.settings", icon: Settings });
    }
    if (isPlatformAdmin) {
      account.push({
        href: "/dashboard/platform-admin",
        labelKey: "shell.nav.platformAdmin",
        icon: ShieldCheck,
        activePrefixes: ["/dashboard/platform-admin"],
      });
    }

    return [
      { labelKey: "shell.nav.workspace", items: workspace },
      { labelKey: "shell.nav.apps", items: apps },
      ...(account.length ? [{ labelKey: "shell.nav.account", items: account }] : []),
    ];
  }, [isClientAdmin, isPlatformAdmin]);

  const searchEntries = useMemo<SearchEntry[]>(
    () =>
      sections.flatMap((section) =>
        section.items.map((item) => ({ ...item, sectionLabelKey: section.labelKey })),
      ),
    [sections],
  );

  const currentSearchEntry = searchEntries.find((item) => isNavItemActive(item, pathname));
  const currentLabelKey = currentSearchEntry?.labelKey ?? "shell.nav.workspace";
  const currentNavHref = currentSearchEntry?.href ?? null;
  const recentItems = useMemo(
    () =>
      recentHrefs
        .map((href) => searchEntries.find((item) => item.href === href))
        .filter((item): item is SearchEntry => Boolean(item && !item.external))
        .slice(0, MAX_SIDEBAR_RECENT),
    [recentHrefs, searchEntries],
  );

  const normalizedQuery = query.trim().toLowerCase();
  const hasRecordQuery = normalizedQuery.length >= 2;

  const actionEntries = useMemo<PaletteEntry[]>(
    () =>
      QUICK_ACTION_ENTRIES.filter(
        (action) => !normalizedQuery || t(action.labelKey).toLowerCase().includes(normalizedQuery),
      ).map((action) => ({
        key: `action:${action.href}`,
        href: action.href,
        label: t(action.labelKey),
        sectionLabel: t("quickCreate.title"),
        icon: action.icon,
      })),
    [normalizedQuery, t],
  );

  const pageEntries = useMemo<PaletteEntry[]>(() => {
    const matches = normalizedQuery
      ? searchEntries.filter((item) => t(item.labelKey).toLowerCase().includes(normalizedQuery))
      : searchEntries;
    return matches.map((entry) => ({
      key: `page:${entry.href}`,
      href: entry.href,
      label: t(entry.labelKey),
      sectionLabel: t(entry.sectionLabelKey),
      icon: entry.icon,
      external: entry.external,
    }));
  }, [normalizedQuery, searchEntries, t]);

  const recordEntries = useMemo<PaletteEntry[]>(() => {
    if (!hasRecordQuery) return [];
    return [
      ...recordResults.invoices.map((invoice) => ({
        key: `invoice:${invoice.id}`,
        href: `/dashboard/accounting?invoice=${invoice.id}#invoices`,
        label: `${invoice.invoiceNumber} \u00b7 ${invoice.customerName}`,
        sectionLabel: t("shell.quickFind.invoiceSection"),
        hint: `${formatCents(invoice.totalCents)} \u00b7 ${invoice.dueDate}`,
        icon: ReceiptText,
      })),
      ...recordResults.customers.map((customer) => ({
        key: `customer:${customer.id}`,
        href: `/dashboard/accounting?customer=${encodeURIComponent(customer.name)}#invoices`,
        label: customer.name,
        sectionLabel: t("shell.quickFind.customerSection"),
        hint: customer.email ?? undefined,
        icon: Building2,
      })),
    ];
  }, [hasRecordQuery, recordResults, t]);

  const paletteEntries = useMemo<PaletteEntry[]>(
    () => [...actionEntries, ...pageEntries, ...recordEntries],
    [actionEntries, pageEntries, recordEntries],
  );
  const activePaletteIndex = paletteEntries.length ? Math.min(activeIndex, paletteEntries.length - 1) : 0;

  const workspaceName = warehouseName || companyName || t("shell.nav.currentWorkspace");
  const hasDistinctCompany = Boolean(warehouseName && companyName && warehouseName !== companyName);
  const initials = getInitials(userName || userEmail);
  const shortcut = modKey === "⌘" ? "⌘K" : "Ctrl K";

  useEffect(() => {
    let stored = false;
    try {
      stored = window.localStorage.getItem(SIDEBAR_PIN_KEY) === "1";
    } catch {
      // Storage is optional; the sidebar still collapses without it.
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSidebarPinned(stored);
    sidebarPinHydrated.current = true;
  }, []);

  useEffect(() => {
    if (!sidebarPinHydrated.current) return;
    try {
      window.localStorage.setItem(SIDEBAR_PIN_KEY, sidebarPinned ? "1" : "0");
    } catch {
      // Storage is optional.
    }
  }, [sidebarPinned]);

  useEffect(() => {
    if (sidebarHintBootstrapped.current) return;
    sidebarHintBootstrapped.current = true;
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    let seen = true;
    let pinned = false;
    try {
      seen = window.localStorage.getItem(SIDEBAR_HINT_KEY) === "1";
      pinned = window.localStorage.getItem(SIDEBAR_PIN_KEY) === "1";
    } catch {
      // Storage is optional; without it the hint is simply skipped.
    }
    if (seen || pinned) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSidebarHintVisible(true);
    try {
      window.localStorage.setItem(SIDEBAR_HINT_KEY, "1");
    } catch {
      // Storage is optional.
    }
  }, []);

  useEffect(() => {
    if (recentHrefsHydrated.current) return;
    recentHrefsHydrated.current = true;
    try {
      const raw = window.localStorage.getItem(SIDEBAR_RECENT_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        const valid = parsed
          .filter(
            (value): value is string =>
              typeof value === "string" && searchEntries.some((item) => item.href === value && !item.external),
          )
          .filter((value, index, array) => array.indexOf(value) === index)
          .slice(0, MAX_SIDEBAR_RECENT);
        if (valid.length > 0) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setRecentHrefs(valid);
        }
      }
    } catch {
      // Storage is optional; recent shortcuts are a convenience.
    }
  }, [searchEntries]);

  useEffect(() => {
    if (!recentHrefsHydrated.current || !currentNavHref) return;
    setRecentHrefs((previous) => {
      if (previous[0] === currentNavHref) return previous;
      const next = [currentNavHref, ...previous.filter((href) => href !== currentNavHref)].slice(0, MAX_SIDEBAR_RECENT);
      try {
        window.localStorage.setItem(SIDEBAR_RECENT_KEY, JSON.stringify(next));
      } catch {
        // Storage is optional.
      }
      return next;
    });
  }, [currentNavHref]);

  useEffect(
    () => () => {
      if (sidebarCloseTimer.current !== null) window.clearTimeout(sidebarCloseTimer.current);
      if (sidebarOpenTimer.current !== null) window.clearTimeout(sidebarOpenTimer.current);
    },
    [],
  );

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (modKey === "Ctrl" && /Mac|iPhone|iPad/.test(window.navigator.platform)) {
        setModKey("⌘");
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [modKey]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMobileOpen(false);
        setUserMenuOpen(false);
        setQuery("");
        setActiveIndex(0);
        setQuickOpen(true);
      }
      if (event.key === "Escape") {
        if (sidebarOpenTimer.current !== null) {
          window.clearTimeout(sidebarOpenTimer.current);
          sidebarOpenTimer.current = null;
        }
        setQuickOpen(false);
        setUserMenuOpen(false);
        setMobileOpen(false);
        setSidebarHovered(false);
        setSidebarFocused(false);
        setRailTooltip(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!userMenuOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!userMenuRef.current?.contains(event.target as Node)) setUserMenuOpen(false);
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [userMenuOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!quickOpen) return;
    const id = window.setTimeout(() => searchInputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [quickOpen]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const request = ++quickSearchSeq.current;
    if (!quickOpen) return;
    const text = query.trim();
    if (text.length < 2) {
      setRecordResults(EMPTY_QUICK_SEARCH);
      setRecordSearching(false);
      return;
    }
    setRecordResults(EMPTY_QUICK_SEARCH);
    setRecordSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchPaletteRecords(text);
        if (quickSearchSeq.current !== request) return;
        setRecordResults(results);
        setActiveIndex(0);
      } catch {
        if (quickSearchSeq.current === request) setRecordResults(EMPTY_QUICK_SEARCH);
      } finally {
        if (quickSearchSeq.current === request) setRecordSearching(false);
      }
    }, 240);
    return () => window.clearTimeout(timer);
  }, [query, quickOpen]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function openQuickFind() {
    setMobileOpen(false);
    setUserMenuOpen(false);
    setQuery("");
    setRecordResults(EMPTY_QUICK_SEARCH);
    setRecordSearching(false);
    setActiveIndex(0);
    setQuickOpen(true);
  }

  function openPaletteEntry(entry: PaletteEntry) {
    setQuickOpen(false);
    setMobileOpen(false);
    if (entry.external) {
      window.open(entry.href, "_blank", "noopener,noreferrer");
    } else if (entry.href.includes("#") || entry.href.includes("?")) {
      window.location.assign(entry.href);
    } else {
      router.push(entry.href);
    }
  }

  function clearSidebarCloseTimer() {
    if (sidebarCloseTimer.current !== null) {
      window.clearTimeout(sidebarCloseTimer.current);
      sidebarCloseTimer.current = null;
    }
  }

  function clearSidebarOpenTimer() {
    if (sidebarOpenTimer.current !== null) {
      window.clearTimeout(sidebarOpenTimer.current);
      sidebarOpenTimer.current = null;
    }
  }

  function hideSidebarHint() {
    setSidebarHintVisible(false);
    try {
      window.localStorage.setItem(SIDEBAR_HINT_KEY, "1");
    } catch {
      // Storage is optional.
    }
  }

  function showRailTooltip(label: string, target: HTMLElement) {
    const rect = target.getBoundingClientRect();
    setRailTooltip({
      label,
      top: Math.max(28, Math.min(window.innerHeight - 28, rect.top + rect.height / 2)),
    });
  }

  function peekSidebar() {
    clearSidebarCloseTimer();
    if (sidebarExpanded) return;
    hideSidebarHint();
    clearSidebarOpenTimer();
    sidebarOpenTimer.current = window.setTimeout(() => {
      sidebarOpenTimer.current = null;
      setRailTooltip(null);
      setSidebarHovered(true);
    }, SIDEBAR_HOVER_DELAY_MS);
  }

  function scheduleSidebarClose() {
    clearSidebarOpenTimer();
    clearSidebarCloseTimer();
    setRailTooltip(null);
    sidebarCloseTimer.current = window.setTimeout(() => {
      sidebarCloseTimer.current = null;
      setSidebarHovered(false);
    }, 140);
  }

  function handleSidebarFocus(event: ReactFocusEvent<HTMLElement>) {
    if ((event.target as HTMLElement).matches(":focus-visible")) {
      clearSidebarCloseTimer();
      clearSidebarOpenTimer();
      setRailTooltip(null);
      hideSidebarHint();
      setSidebarFocused(true);
    }
  }

  function handleSidebarBlur(event: ReactFocusEvent<HTMLElement>) {
    const next = event.relatedTarget as Node | null;
    if (!next || !event.currentTarget.contains(next)) setSidebarFocused(false);
  }

  function toggleWorkspaceSidebar() {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      hideSidebarHint();
      setRailTooltip(null);
      setSidebarPinned((value) => !value);
    } else {
      setMobileOpen(true);
    }
  }

  function toggleSidebarPin() {
    hideSidebarHint();
    if (sidebarPinned) {
      clearSidebarCloseTimer();
      clearSidebarOpenTimer();
      setSidebarHovered(true);
    }
    setSidebarPinned((value) => !value);
  }

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) =>
        paletteEntries.length ? (Math.min(index, paletteEntries.length - 1) + 1) % paletteEntries.length : 0,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) =>
        paletteEntries.length
          ? (Math.min(index, paletteEntries.length - 1) - 1 + paletteEntries.length) % paletteEntries.length
          : 0,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const entry = paletteEntries[activePaletteIndex];
      if (entry) openPaletteEntry(entry);
    }
  }

  return (
    <div className="desk-canvas min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside
        id="workspace-sidebar"
        className={cn(
          "desk-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden border-r border-border/70 transition-[width,box-shadow] duration-200 ease-out lg:flex",
          sidebarExpanded && !sidebarPinned && "shadow-[12px_0_48px_-28px_rgba(28,25,21,0.5)]",
        )}
        style={{ width: sidebarExpanded ? SIDEBAR_OPEN_WIDTH : SIDEBAR_RAIL_WIDTH }}
        onMouseEnter={peekSidebar}
        onMouseLeave={scheduleSidebarClose}
        onFocus={handleSidebarFocus}
        onBlur={handleSidebarBlur}
      >
        <SidebarContent
          sections={sections}
          pathname={pathname}
          workspaceName={workspaceName}
          companyName={companyName}
          hasDistinctCompany={hasDistinctCompany}
          logoDataUrl={logoDataUrl}
          activeUserCount={activeUserCount}
          recentItems={recentItems}
          pinned={sidebarPinned}
          onTogglePin={toggleSidebarPin}
          onRailTooltip={showRailTooltip}
          onRailTooltipClear={() => setRailTooltip(null)}
          onNavigate={scheduleSidebarClose}
          collapsed={!sidebarExpanded}
        />
      </aside>

      {sidebarHintVisible && !sidebarExpanded && (
        <div
          role="status"
          className="fixed left-[78px] top-[68px] z-50 hidden w-[260px] rounded-2xl border border-border bg-card p-3 text-foreground shadow-[0_18px_50px_-16px_rgba(28,25,21,0.45)] lg:block"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Lightbulb className="size-3.5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">{t("shell.sidebar.hintTitle")}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{t("shell.sidebar.hintBody")}</p>
              <button
                type="button"
                onClick={hideSidebarHint}
                className="mt-2 text-[11px] font-medium text-primary underline-offset-4 transition-colors hover:underline"
              >
                {t("shell.sidebar.hintDismiss")}
              </button>
            </div>
          </div>
        </div>
      )}

      {railTooltip && !sidebarExpanded && !quickOpen && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-[60] hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-foreground px-2.5 py-1.5 text-[11px] font-medium text-background shadow-lg lg:block"
          style={{ left: SIDEBAR_RAIL_WIDTH + 10, top: railTooltip.top }}
        >
          {railTooltip.label}
        </div>
      )}

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label={t("shell.nav.close")}
            className="absolute inset-0 bg-black/25"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="desk-sidebar absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col border-r border-border bg-background shadow-2xl">
            <SidebarContent
              sections={sections}
              pathname={pathname}
              workspaceName={workspaceName}
              companyName={companyName}
              hasDistinctCompany={hasDistinctCompany}
              logoDataUrl={logoDataUrl}
              activeUserCount={activeUserCount}
              recentItems={recentItems}
              onNavigate={() => setMobileOpen(false)}
              onClose={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      <div
        className={cn(
          "flex min-h-screen flex-col transition-[padding-left] duration-200 ease-out",
          sidebarPinned ? "lg:pl-[252px]" : "lg:pl-[68px]",
        )}
      >
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border/70 bg-background/80 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
          <button
            type="button"
            aria-label={t("shell.nav.toggle")}
            aria-controls="workspace-sidebar"
            title={t("shell.nav.toggle")}
            onClick={toggleWorkspaceSidebar}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Menu className="size-4" aria-hidden />
          </button>

          <Link href="/dashboard" className="flex items-center lg:hidden" aria-label="Nalara Finansial">
            <CompassLogo showWordmark={false} size={26} />
          </Link>

          <div className="hidden min-w-0 items-center gap-2 text-xs lg:flex">
            <span className="max-w-[240px] truncate text-muted-foreground">
              {companyName ?? t("shell.topbar.noCompany")}
            </span>
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />
            <span className="truncate font-medium text-foreground">{t(currentLabelKey)}</span>
          </div>

          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={openQuickFind}
              aria-label={t("shell.topbar.searchPages")}
              className="inline-flex h-8 items-center gap-2 rounded-md border border-border bg-card px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:px-3"
            >
              <Search className="size-3.5" aria-hidden />
              <span className="hidden w-[152px] text-left xl:inline">{t("shell.topbar.searchPages")}</span>
              <kbd className="hidden rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">
                {shortcut}
              </kbd>
            </button>

            <QuickCreateMenu />
            <LanguageSwitch className="hidden sm:inline-flex" />
            <ThemeToggle />

            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((open) => !open)}
                aria-label={t("shell.topbar.accountMenu")}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                className="inline-flex h-8 items-center gap-1 rounded-md pl-1 pr-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                  {initials}
                </span>
                <ChevronDown className={cn("size-3.5 transition-transform", userMenuOpen && "rotate-180")} aria-hidden />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-64 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
                >
                  <div className="px-2.5 py-2">
                    <p className="truncate text-[13px] font-medium">{userName || userEmail}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{userEmail}</p>
                    <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                      {roleLabel(role)}
                    </p>
                  </div>
                  <div className="my-1 h-px bg-border" />
                  <div className="px-2.5 py-1 sm:hidden">
                    <LanguageSwitch />
                  </div>
                  {isClientAdmin && (
                    <Link
                      href="/dashboard/settings"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-foreground transition-colors hover:bg-muted"
                    >
                      <Settings className="size-4 text-muted-foreground" aria-hidden />
                      {t("topbar.settings")}
                    </Link>
                  )}
                  <form action={signOutAction}>
                    <button
                      type="submit"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-foreground transition-colors hover:bg-muted"
                    >
                      <LogOut className="size-4 text-muted-foreground" aria-hidden />
                      {t("topbar.signOut")}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-4 xl:p-5">
          <div
            key={pathname ?? "dashboard"}
            className="workspace-sheet desk-page-enter signature-sheet mx-auto min-h-[calc(100vh-6.5rem)] w-full max-w-[1680px] rounded-[1.6rem] border border-border bg-card p-4 text-card-foreground sm:p-6 xl:p-8"
          >
            {children}
          </div>
        </main>
      </div>

      {quickOpen && (
        <div
          role="presentation"
          className="desk-drawer-backdrop fixed inset-0 z-[70] flex items-start justify-center bg-black/30 p-4 pt-[10vh] backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setQuickOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("shell.quickFind.titleAll")}
            className="desk-drawer-panel w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl"
          >
            <div className="flex items-center gap-2 border-b border-border px-4">
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <input
                ref={searchInputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={t("shell.quickFind.placeholderAll")}
                aria-label={t("shell.quickFind.placeholderAll")}
                className="h-12 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => setQuickOpen(false)}
                aria-label={t("shell.nav.close")}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            <div className="max-h-[54vh] overflow-y-auto p-2">
              {paletteEntries.length === 0 && !recordSearching ? (
                <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                  {t(hasRecordQuery ? "shell.quickFind.emptyRecords" : "shell.quickFind.empty")}
                </p>
              ) : (
                paletteEntries.map((entry, index) => {
                  const Icon = entry.icon;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => openPaletteEntry(entry)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] transition-colors",
                        index === activePaletteIndex
                          ? "bg-primary/10 text-foreground"
                          : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{entry.label}</span>
                        {entry.hint && (
                          <span className="mt-0.5 block truncate text-[10.5px] text-muted-foreground">{entry.hint}</span>
                        )}
                      </span>
                      {entry.external ? (
                        <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                      ) : (
                        <span className="shrink-0 text-[10px] text-muted-foreground">{entry.sectionLabel}</span>
                      )}
                    </button>
                  );
                })
              )}
              {recordSearching && (
                <p className="px-3 py-2 text-center text-[11px] text-muted-foreground" role="status">
                  {t("shell.quickFind.searching")}
                </p>
              )}
            </div>

            <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
              {t("shell.quickFind.hint")}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SidebarContent({
  sections,
  pathname,
  workspaceName,
  companyName,
  hasDistinctCompany,
  logoDataUrl,
  activeUserCount,
  recentItems = [],
  pinned = false,
  onTogglePin,
  onRailTooltip,
  onRailTooltipClear,
  onNavigate,
  onClose,
  collapsed = false,
}: {
  sections: ShellNavSection[];
  pathname: string | null;
  workspaceName: string;
  companyName: string | null;
  hasDistinctCompany: boolean;
  logoDataUrl: string | null;
  activeUserCount: number;
  recentItems?: SearchEntry[];
  pinned?: boolean;
  onTogglePin?: () => void;
  onRailTooltip?: (label: string, target: HTMLElement) => void;
  onRailTooltipClear?: () => void;
  onNavigate: () => void;
  onClose?: () => void;
  collapsed?: boolean;
}) {
  const { t, tCount } = useLanguage();

  return (
    <>
      <div className={cn("flex h-14 items-center border-b border-border", collapsed ? "justify-center px-0" : "justify-between px-5")}>
        <Link href="/dashboard" onClick={onNavigate} aria-label={t("shell.nav.homeAria")} className="flex items-center">
          <CompassLogo size={30} showWordmark={!collapsed} />
        </Link>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("shell.nav.close")}
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>

      <nav
        aria-label={t("shell.nav.mainAria")}
        onScroll={collapsed ? onRailTooltipClear : undefined}
        className={cn("flex-1 overflow-y-auto py-4", collapsed ? "px-2.5" : "px-3")}
      >
        {!collapsed && recentItems.length > 0 && (
          <section aria-label={t("shell.sidebar.recent")} className="mb-5">
            <p className="mb-1.5 px-2.5 text-[10px] font-medium uppercase tracking-[0.13em] text-muted-foreground">
              {t("shell.sidebar.recent")}
            </p>
            <div className="flex flex-col gap-0.5">
              {recentItems.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item, pathname);
                return (
                  <Link
                    key={`recent-${item.href}`}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors duration-[120ms]",
                      active
                        ? "bg-primary/10 font-medium text-primary ring-1 ring-inset ring-primary/10"
                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
        {sections.map((section, sectionIndex) => (
          <div key={section.labelKey} className={cn("mb-5 last:mb-0", collapsed && "mb-3 last:mb-0")}>
            {collapsed && sectionIndex > 0 && <div aria-hidden className="mx-auto mb-2 h-px w-6 bg-border" />}
            <p className={cn("mb-1.5 px-2.5 text-[10px] font-medium uppercase tracking-[0.13em] text-muted-foreground", collapsed && "sr-only")}>
              {t(section.labelKey)}
            </p>
            <div className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    onMouseEnter={
                      collapsed && onRailTooltip
                        ? (event) => onRailTooltip(t(item.labelKey), event.currentTarget)
                        : undefined
                    }
                    onMouseLeave={collapsed ? onRailTooltipClear : undefined}
                    target={item.external ? "_blank" : undefined}
                    rel={item.external ? "noopener noreferrer" : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center rounded-md text-[13px] transition-colors duration-[120ms]",
                      collapsed ? "justify-center px-0 py-2.5" : "gap-2.5 px-2.5 py-2",
                      active
                        ? "bg-primary/10 font-medium text-primary ring-1 ring-inset ring-primary/10"
                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                    )}
                  >
                    <Icon className={cn("shrink-0", collapsed ? "size-[18px]" : "size-4")} aria-hidden />
                    <span className={cn("min-w-0 flex-1 truncate", collapsed && "sr-only")}>{t(item.labelKey)}</span>
                    {item.external && !collapsed && <ExternalLink className="size-3 shrink-0" aria-hidden />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={cn("border-t border-border", collapsed ? "p-2" : "p-3")}>
        <div className={cn("rounded-lg border border-border bg-card p-3", collapsed && "border-0 bg-transparent p-0")}>
          <div className={cn("flex items-start gap-2.5", collapsed && "justify-center")}>
            <span
              onMouseEnter={
                collapsed && onRailTooltip
                  ? (event) => onRailTooltip(workspaceName, event.currentTarget)
                  : undefined
              }
              onMouseLeave={collapsed ? onRailTooltipClear : undefined}
              className={cn("flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted", collapsed && "size-10")}
            >
              {logoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoDataUrl}
                  alt={t("settingsAuth.logo.alt", { company: workspaceName })}
                  className="size-full object-contain p-1"
                />
              ) : (
                <Building2 className="size-4 text-muted-foreground" aria-hidden />
              )}
            </span>
            <div className={cn("min-w-0", collapsed && "hidden")}>
              <p className="truncate text-[12.5px] font-medium text-foreground">{workspaceName}</p>
              {hasDistinctCompany && (
                <p className="truncate text-[10.5px] leading-4 text-muted-foreground">{companyName}</p>
              )}
              <p className="mt-1 text-[10.5px] leading-4 text-muted-foreground">
                {tCount("shell.nav.activeUsers", activeUserCount)}
              </p>
            </div>
          </div>
        </div>
        {!collapsed && onTogglePin && (
          <button
            type="button"
            onClick={onTogglePin}
            aria-pressed={pinned}
            className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-border/80 bg-background/35 px-3 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {pinned ? <PinOff className="size-3.5" aria-hidden /> : <Pin className="size-3.5" aria-hidden />}
            {t(pinned ? "shell.sidebar.unpin" : "shell.sidebar.pin")}
          </button>
        )}
        <p className={cn("mt-3 px-1 text-[10px] text-muted-foreground", collapsed && "hidden")}>Nalara Brand Book · Edition 01</p>
      </div>
    </>
  );
}

function getInitials(value: string): string {
  const parts = value.trim().split(/[\s@._-]+/).filter(Boolean);
  if (parts.length === 0) return "N";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}
