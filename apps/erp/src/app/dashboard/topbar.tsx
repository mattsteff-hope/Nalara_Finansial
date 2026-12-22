"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@nalara/i18n";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoUploader } from "@/components/branding/logo-uploader";

/**
 * Persistent dashboard chrome (Phase 6), modeled on the reference
 * prototype's #topBar: a brand-colored bar with the client's own logo,
 * a lightweight section label, and the dark-mode toggle, present on
 * every page under /dashboard so a company's branding follows you
 * around instead of living on just the home page.
 */
export function Topbar({
  companyName,
  logoDataUrl,
  accentColor,
  isClientAdmin,
  signOutAction,
}: {
  companyName: string;
  logoDataUrl: string | null;
  accentColor: string;
  isClientAdmin: boolean;
  signOutAction: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const pathname = usePathname();

  const sectionLabel = sectionLabelFor(pathname, t);

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand px-4 py-3 text-brand-foreground shadow-lg sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        {isClientAdmin ? (
          <LogoUploader
            variant="inline"
            currentLogoDataUrl={logoDataUrl}
            currentAccentColor={accentColor}
            companyName={companyName}
          />
        ) : (
          <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-white/25 bg-white/10">
            {logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoDataUrl} alt={`${companyName} logo`} className="size-full object-contain p-1" />
            ) : (
              <span aria-hidden>🏢</span>
            )}
          </div>
        )}
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[13px] font-semibold">
            <Link href="/dashboard" className="hover:underline">
              {companyName}
            </Link>
            {sectionLabel && (
              <>
                <span className="mx-1.5 opacity-50">&rsaquo;</span>
                <span className="opacity-90">{sectionLabel}</span>
              </>
            )}
          </span>
          <span className="text-[10.5px] opacity-60">{t("topbar.tagline")}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isClientAdmin && (
          <Link
            href="/dashboard/settings"
            className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-white/15"
          >
            ⚙ {t("topbar.settings")}
          </Link>
        )}
        <ThemeToggle />
        <form action={signOutAction}>
          <button
            type="submit"
            className="rounded-full border border-white/20 bg-transparent px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-white/10"
          >
            {t("topbar.signOut")}
          </button>
        </form>
      </div>
    </header>
  );
}

function sectionLabelFor(pathname: string | null, t: (key: string) => string): string | null {
  if (!pathname) return null;
  if (pathname === "/dashboard") return null;
  if (pathname.startsWith("/dashboard/annual-budget")) return t("hub.companyBudget.title");
  if (pathname.startsWith("/dashboard/company-wide")) return t("topbar.section.companyWide");
  if (pathname.startsWith("/dashboard/settings")) return t("hub.settings.title");
  if (pathname.startsWith("/dashboard/pos")) return t("hub.pos.title");
  if (pathname.startsWith("/dashboard/projects/new")) return t("topbar.section.projectNew");
  if (pathname.startsWith("/dashboard/projects/")) return t("topbar.section.projectWorkspace");
  if (pathname === "/dashboard/projects") return t("topbar.section.projects");
  return null;
}
