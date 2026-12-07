"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Textarea } from "@nalara/ui/components/ui/textarea";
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
  const initialState: CompanyProfileActionState = undefined;
  const [state, formAction, pending] = useActionState(updateCompanyProfileAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="company-address">Address</Label>
        <Textarea
          id="company-address"
          name="address"
          rows={3}
          placeholder={"Jl. Sudirman Kav. 52-53\nJakarta Selatan, DKI Jakarta 12190"}
          defaultValue={defaultAddress ?? ""}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="company-phone">Phone</Label>
          <Input id="company-phone" name="phone" type="tel" placeholder="+62 21 5555 0100" defaultValue={defaultPhone ?? ""} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="company-contact-email">Contact email</Label>
          <Input
            id="company-contact-email"
            name="contactEmail"
            type="email"
            placeholder="finance@yourcompany.co.id"
            defaultValue={defaultContactEmail ?? ""}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Shown on invoice and bill PDFs sent to your customers and vendors.
      </p>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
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
