"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { useLanguage } from "@nalara/i18n";
import { Button } from "@nalara/ui/components/ui/button";
import { Card, CardContent } from "@nalara/ui/components/ui/card";
import { Input } from "@nalara/ui/components/ui/input";
import { Select } from "@nalara/ui/components/ui/select";
import { CompassMark } from "@/components/compass-mark";
import { ThemeToggle } from "./theme-toggle";
import { OfflineBanner } from "./offline-support";
import { OfflineSync } from "./offline-sync";
import { switchPosTab } from "@/lib/pos-tab-events";
import { createOutletAction, type PosFormState } from "./pos-actions";

/**
 * Client half of the POS page (Phase 23 i18n pass) — page.tsx is an
 * async Server Component and can't call useLanguage() itself, so the
 * translated title/subtitle/footer live here, wrapping the (already
 * translated) PosWorkspace passed in as children. Phase 26 adds the
 * outlet switcher (Client Admin/Accountant/Bookkeeper only, see
 * page.tsx's outlet-resolution comment) and a link to the Kitchen
 * Display for anyone who can see it.
 */
export function PosChrome({
  todaysSalesFormatted,
  outlets,
  currentOutletId,
  showSwitcher,
  canViewKitchen,
  canOperate,
  canInventory,
  canReports,
  canCashier,
  userName,
  userRole,
  pageTitle,
  pageSubtitle,
  children,
}: {
  todaysSalesFormatted: string;
  outlets: { id: number; name: string }[];
  currentOutletId: number;
  showSwitcher: boolean;
  canViewKitchen: boolean;
  canOperate: boolean;
  canInventory: boolean;
  canReports: boolean;
  canCashier?: boolean;
  userName: string | null;
  userRole: string;
  pageTitle?: string;
  pageSubtitle?: string;
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [menuOpen, setMenuOpen] = useState(false);
  // Client-side tab switch: when already on the POS page, sidebar tab links must
  // not trigger a server round trip. `clientTab` overrides the URL query until the
  // next real navigation.
  const queryTab = searchParams.get("tab") ?? "terminal";
  const searchKey = searchParams.toString();
  // Keep the optimistic tab bound to the URL transition it belongs to instead
  // of clearing it from an effect (which caused an extra render on navigation).
  // It matches either the pre-replaceState URL or the post-replaceState URL.
  const [clientTab, setClientTab] = useState<{
    tab: string;
    fromPathname: string;
    fromSearch: string;
    toPathname: string;
    toSearch: string;
  } | null>(null);
  const currentTab =
    clientTab &&
    ((clientTab.fromPathname === pathname && clientTab.fromSearch === searchKey) ||
      (clientTab.toPathname === pathname && clientTab.toSearch === searchKey))
      ? clientTab.tab
      : queryTab;
  const outletName = outlets.find((outlet) => outlet.id === currentOutletId)?.name ?? "";

  const dashboardLink = { key: "dashboard", label: "Dasbor pemilik", href: `/dashboard?outlet=${currentOutletId}` };
  const tabLinks = [
    ...(canCashier !== false ? [{ key: "terminal", label: "Kasir", href: "/?tab=terminal" }] : []),
    { key: "floor", label: "Lantai & pesanan", href: "/?tab=floor" },
    ...(canOperate && canManageForSetup(canInventory) ? [{ key: "setup", label: "Pengaturan", href: "/?tab=setup" }] : []),
    ...(canOperate && canManageForSetup(canInventory) ? [{ key: "menu", label: "Menu & meja", href: "/?tab=menu" }] : []),
    ...(canCashier !== false ? [{ key: "history", label: "Riwayat penjualan", href: "/?tab=history" }] : []),
  ];
  const operationLinks = [
    ...(canViewKitchen ? [{ label: "Layar dapur", href: "/kitchen" }] : []),
    ...(canOperate && canCashier !== false ? [{ label: "Shift kasir", href: `/shift?outlet=${currentOutletId}` }] : []),
    ...(canReports ? [{ label: "Tutup hari", href: `/closing?outlet=${currentOutletId}` }] : []),
    ...(canReports ? [{ label: "Manajer", href: `/manager?outlet=${currentOutletId}` }] : []),
    ...(canReports ? [{ label: "Laporan", href: `/reports?outlet=${currentOutletId}` }] : []),
    ...(canInventory ? [{ label: "Stok gudang", href: `/inventory?outlet=${currentOutletId}` }] : []),
    ...(canOperate ? [{ label: "Staff PIN", href: "/pin" }] : []),
  ];

  // Warm only the owner dashboard (the heaviest, most-used report) shortly
  // after the shell mounts so a click into it is instant. Deliberately do NOT
  // prefetch every sidebar target: each full prefetch runs that page's DB
  // queries, so prefetching ~8 targets on every mount created a burst of
  // concurrent heavyweight loads and Supabase connections. Same-page tab
  // links are client-side switches and need no server prefetch at all.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (canReports && pathname !== "/dashboard") router.prefetch(dashboardLink.href);
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, pathname, currentOutletId, canReports]);

  const handleTabNavigation = (event: React.MouseEvent<HTMLAnchorElement>, href: string, key: string) => {
    if (pathname !== "/") return;
    const url = new URL(href, window.location.origin);
    const targetKey = url.searchParams.get("tab");
    if (!targetKey) return;
    event.preventDefault();
    window.history.replaceState(null, "", href);
    setClientTab({
      tab: targetKey,
      fromPathname: pathname,
      fromSearch: searchKey,
      toPathname: pathname,
      toSearch: url.searchParams.toString(),
    });
    switchPosTab(targetKey);
    setMenuOpen(false);
  };

  const linkClass = (active: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors ${
      active ? "bg-[rgba(194,90,60,0.20)] text-white" : "text-[#C9BDAC] hover:bg-white/5 hover:text-white"
    }`;

  const isTabActive = (key: string) => pathname === "/" && currentTab === key;
  const isPathActive = (href: string) => pathname !== "/" && pathname.startsWith(href.split("?")[0]);

  const sidebar = (
    <div className="flex h-full flex-col bg-[#1C1915] px-3 py-4 text-[#F5EEE3]">
      <Link href="/" className="block px-1" onClick={() => setMenuOpen(false)}>
        {/* Brand Book lockup (reverse for the dark sidebar) */}
        <img src="/brand/lockup-reverse.png" alt="Nalara POS" className="h-9 w-auto" />
        <p className="mt-1.5 px-1 text-[9px] font-semibold uppercase tracking-[0.25em] text-[#8E8477]">Restoran · POS</p>
      </Link>
      <p className="mb-1 mt-7 px-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#8E8477]">Operasional</p>
      <nav className="flex flex-col gap-0.5">
        {canReports && (
          <Link href={dashboardLink.href} onClick={() => setMenuOpen(false)} className={linkClass(isPathActive(dashboardLink.href))}>
            <span className="w-4 text-center text-xs opacity-80" aria-hidden>▦</span>
            {dashboardLink.label}
          </Link>
        )}
        {tabLinks.map((link, index) => (
          <Link
            key={link.key}
            href={link.href}
            onClick={(event) => handleTabNavigation(event, link.href, link.key)}
            className={linkClass(isTabActive(link.key))}
          >
            <span className="w-4 text-center text-xs opacity-80" aria-hidden>{["▦", "▤", "", "", "◷"][index] ?? "•"}</span>
            {link.label}
          </Link>
        ))}
      </nav>
      {operationLinks.length > 0 && (
        <>
          <p className="mb-1 mt-5 px-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#8E8477]">Meja &amp; kasir</p>
          <nav className="flex flex-col gap-0.5">
            {operationLinks.map((link) => (
              <Link key={link.href} href={link.href} onClick={() => setMenuOpen(false)} className={linkClass(isPathActive(link.href))}>
                <span className="w-4 text-center text-xs opacity-80" aria-hidden>›</span>
                {link.label}
              </Link>
            ))}
          </nav>
        </>
      )}
      <div className="mt-auto flex items-center gap-2.5 border-t border-white/10 px-1 pt-3">
        <div className="grid size-8 shrink-0 place-items-center rounded-full bg-[#D8C5AD] text-xs font-bold text-[#1C1915]">
          {(userName ?? "?").slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold">{userName ?? "Staff"}</p>
          <p className="truncate text-[10px] text-[#8E8477]">{userRole}</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5EEE3] text-[#1C1915] dark:bg-[#1C1915] dark:text-[#F5EEE3]">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 lg:block">{sidebar}</aside>
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 shadow-xl">{sidebar}</div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-black/10 bg-[#F7F1E7]/95 px-4 py-3 backdrop-blur dark:border-white/10 dark:bg-[#241F1A]/95 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="grid size-9 place-items-center rounded-lg border border-black/10 bg-[#FFFDF8] text-base dark:border-white/15 dark:bg-[#2A241D] lg:hidden"
              aria-label="Buka menu"
            >
              ☰
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-heading text-lg leading-tight">{pageTitle ?? (outletName || "Nalara POS")}</h1>
              <p className="text-[11px] text-[#8B8272] dark:text-[#C9BDAC]">{pageSubtitle ?? (outletName ? `${outletName} · IDR` : t("pos.pageSubtitle"))}</p>
            </div>
            {showSwitcher && (
              <Select
                aria-label={t("pos.outlet.switcher")}
                value={String(currentOutletId)}
                onChange={(e) => router.push(pathname === "/dashboard" ? `/dashboard?outlet=${e.target.value}` : `/?outlet=${e.target.value}&tab=${currentTab}`)}
                className="hidden w-40 sm:block"
              >
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </Select>
            )}
          </div>
          <div className="flex items-center gap-2">
            {todaysSalesFormatted && (
              <span className="hidden rounded-full border border-black/10 bg-[#FFFDF8] px-3 py-1 text-[10px] font-semibold text-[#5F5951] dark:border-white/15 dark:bg-[#2A241D] dark:text-[#C9BDAC] sm:inline">
                Hari ini · {todaysSalesFormatted}
              </span>
            )}
            <ThemeToggle />
            {canViewKitchen && (
              <Link href="/kitchen" className="rounded-full bg-[#B24A2F] px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm hover:bg-[#9C3F28]">
                Layar dapur →
              </Link>
            )}
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-[1500px] flex-1 flex-col gap-3 px-4 py-4 lg:px-6">
          <OfflineBanner />
          <OfflineSync />
          {children}
        </div>
      </div>
    </div>
  );
}

function canManageForSetup(canInventory: boolean) {
  return canInventory;
}

/**
 * Shared shell for the three "there's nothing to run a till on yet"
 * states below — previously each was a bare heading + one line of grey
 * text with no padding, sitting flush in the corner of an otherwise
 * blank page (easy to mistake for a broken/empty screen, since none of
 * them render inside PosChrome's normal page padding). Framed with the
 * same brand mark and card treatment as /login and /signup so a
 * HoReCa owner mid-setup sees a considered screen, not a dead end.
 */
function PosEmptyState({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm">
        <CardContent className="flex flex-col items-center gap-4 text-center">
          <CompassMark size={40} />
          <div className="flex flex-col gap-1.5">
            <h1 className="font-heading text-lg font-bold">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          {children}
        </CardContent>
      </Card>
    </main>
  );
}

/** The interactive half of PosNoOutlets below — a POS-only client's very first outlet, created without ever opening the ERP app. */
function CreateFirstOutletForm() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(createOutletAction, undefined);
  return (
    <form action={formAction} className="flex w-full flex-col gap-2">
      <Input name="name" placeholder={t("pos.outlet.namePlaceholder")} required />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "…" : t("pos.outlet.createButton")}
      </Button>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

export function PosNotLinked() {
  const { t } = useLanguage();
  return <PosEmptyState title={t("pos.pageTitle")} description={t("pos.notLinked")} />;
}

export function PosOutletUnassigned() {
  const { t } = useLanguage();
  return <PosEmptyState title={t("pos.pageTitle")} description={t("pos.outlet.unassigned")} />;
}

/** canCreate: true for Client Admin/Accountant/Bookkeeper (see canManagePosSetup in packages/auth) — a manager-tier account with zero outlets gets a real create-outlet form instead of a dead end; anyone else (e.g. a Waiter account somehow reached before an outlet exists) still gets the static message. */
export function PosNoOutlets({ canCreate }: { canCreate: boolean }) {
  const { t } = useLanguage();
  if (canCreate) {
    return (
      <PosEmptyState title={t("pos.pageTitle")} description={t("pos.outlet.createPrompt")}>
        <CreateFirstOutletForm />
      </PosEmptyState>
    );
  }
  return <PosEmptyState title={t("pos.pageTitle")} description={t("pos.outlet.none")} />;
}
