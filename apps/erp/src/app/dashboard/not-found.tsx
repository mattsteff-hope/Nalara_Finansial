import Link from "next/link";
import { getServerI18n } from "@/lib/lang-server";

/**
 * 404 inside the authenticated workspace. A missing project or any bad
 * dashboard URL keeps the app chrome and uses the same language cookie
 * as the surrounding Server Components.
 */
export default async function DashboardNotFound() {
  const { t } = await getServerI18n();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">404</p>
      <h1 className="font-heading text-[28px] font-semibold leading-tight tracking-[-0.02em]">
        {t("errors.pageNotFoundTitle")}
      </h1>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
        {t("errors.pageNotFoundBody")}
      </p>
      <Link
        href="/dashboard"
        className="mt-3 inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        {t("errors.backToDashboard")}
      </Link>
    </main>
  );
}
