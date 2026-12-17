"use client";

import { useLanguage } from "@nalara/i18n";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";

/** GET filter used by the fiscal-year-scoped workspace pages. */
export function FiscalYearFilter({ action, fiscalYear }: { action: string; fiscalYear: string }) {
  const { t } = useLanguage();
  return (
    <form action={action} method="GET" className="flex items-end gap-2">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="fy" className="text-xs text-muted-foreground">
          {t("common.fiscalYear")}
        </label>
        <Input id="fy" name="fy" defaultValue={fiscalYear} className="w-24" />
      </div>
      <Button type="submit" size="sm" variant="outline">
        {t("common.apply")}
      </Button>
    </form>
  );
}
