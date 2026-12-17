"use client";

import { useActionState, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { useLanguage } from "@nalara/i18n";
import { requestCompanyAccessAction, type CompanyAccessFormState } from "./platform-admin-actions";

/**
 * One row's "View" control on the Practice Overview — collapses into a
 * short reason field, since opening a company's detail must be a
 * logged, deliberate support-case action (see platform-admin-actions.ts),
 * never a plain link a user could stumble into or that Next could
 * prefetch on their behalf.
 */
export function AccessRequestForm({ companyId, companyName }: { companyId: number; companyName: string }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<CompanyAccessFormState, FormData>(requestCompanyAccessAction, undefined);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t("projectAdmin.access.view")}
      </Button>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <input type="hidden" name="companyId" value={companyId} />
      <Input
        name="reason"
        placeholder={t("projectAdmin.access.reasonPlaceholder", { company: companyName })}
        className="h-8 w-56 text-xs"
        required
        minLength={5}
      />
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t("projectAdmin.access.opening") : t("hub.open")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          {t("coa.cancel")}
        </Button>
      </div>
      {state?.error && <p className="max-w-[220px] text-xs text-destructive">{state.error}</p>}
    </form>
  );
}
