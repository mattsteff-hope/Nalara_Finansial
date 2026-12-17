"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Textarea } from "@nalara/ui/components/ui/textarea";
import { useLanguage } from "@nalara/i18n";
import { updateCompanyProfileAction, type CompanyProfileActionState } from "../company-profile-actions";

/**
 * Client Admin editor for the company's postal address, phone, and
 * contact email (task #127) — the particulars that will appear on
 * invoice/bill PDFs (task #128) and anywhere else the company's own
 * details need to be shown. A plain top-level useActionState + <form>,
 * same as invite-form.tsx — this is never rendered inside another
 * <form>, so nesting isn't a concern here (contrast receipt-scanner.tsx).
 */
export function CompanyProfileForm({
  defaultAddress,
  defaultPhone,
  defaultContactEmail,
}: {
  defaultAddress: string | null;
  defaultPhone: string | null;
  defaultContactEmail: string | null;
}) {
  const { t } = useLanguage();
  const initialState: CompanyProfileActionState = undefined;
  const [state, formAction, pending] = useActionState(updateCompanyProfileAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="company-address">{t("settingsAuth.profileForm.address")}</Label>
        <Textarea
          id="company-address"
          name="address"
          rows={3}
          placeholder={t("settingsAuth.profileForm.addressPlaceholder")}
          defaultValue={defaultAddress ?? ""}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="company-phone">{t("settingsAuth.profileForm.phone")}</Label>
          <Input
            id="company-phone"
            name="phone"
            type="tel"
            placeholder={t("settingsAuth.profileForm.phonePlaceholder")}
            defaultValue={defaultPhone ?? ""}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="company-contact-email">{t("settingsAuth.profileForm.contactEmail")}</Label>
          <Input
            id="company-contact-email"
            name="contactEmail"
            type="email"
            placeholder={t("settingsAuth.profileForm.contactEmailPlaceholder")}
            defaultValue={defaultContactEmail ?? ""}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("settingsAuth.profileForm.hint")}</p>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? t("settingsAuth.saving") : t("settingsAuth.profileForm.save")}
        </Button>
        {state?.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}
        {state?.success && <p role="status" className="text-sm text-muted-foreground">{state.success}</p>}
      </div>
    </form>
  );
}
