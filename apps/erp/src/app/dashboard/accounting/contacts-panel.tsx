"use client";

import { useActionState, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { useLanguage } from "@nalara/i18n";
import type { ContactFormState } from "./contacts-actions";

export type ContactRow = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  isActive: boolean;
  // Phase 20: only populated (and only editable) for customers — buyer
  // tax identity for generated e-Faktur documents. Vendors have no
  // NPWP/NIK columns, so this is always null there.
  npwp?: string | null;
  nik?: string | null;
};

/**
 * Shared Customers/Vendors management panel (Phase 11) — a lightweight
 * contact list, not a CRM: name/email/phone/notes, deactivate instead of
 * delete since an invoice/bill always points at a real row. Used by both
 * the Invoices tab (customers) and Bills tab (vendors) with the matching
 * server actions passed in.
 */
export function ContactsPanel({
  title,
  emptyLabel,
  contacts,
  createAction,
  toggleAction,
  idFieldName,
  showTaxIdFields,
}: {
  title: string;
  emptyLabel: string;
  contacts: ContactRow[];
  createAction: (state: ContactFormState, formData: FormData) => Promise<ContactFormState>;
  toggleAction: (state: ContactFormState, formData: FormData) => Promise<ContactFormState>;
  idFieldName: string;
  showTaxIdFields?: boolean;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(contacts.length === 0);
  const [createState, createFormAction, createPending] = useActionState<ContactFormState, FormData>(
    createAction,
    undefined,
  );

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="rounded-lg border border-border p-4"
    >
      <summary className="cursor-pointer font-heading font-semibold transition-opacity hover:opacity-70">{title}</summary>
      <div className="mt-4 flex flex-col gap-4">
        <form id={`${idFieldName}-create-form`} action={createFormAction} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:items-end">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idFieldName}-name`}>{t("acctSales.field.name")}</Label>
            <Input id={`${idFieldName}-name`} name="name" required placeholder={t("acctSales.field.name")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idFieldName}-email`}>{t("acctSales.field.email")}</Label>
            <Input id={`${idFieldName}-email`} name="email" type="email" placeholder={t("acctSales.placeholder.optional")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idFieldName}-phone`}>{t("acctSales.field.phone")}</Label>
            <Input id={`${idFieldName}-phone`} name="phone" placeholder={t("acctSales.placeholder.optional")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idFieldName}-notes`}>{t("acctSales.field.notes")}</Label>
            <Input id={`${idFieldName}-notes`} name="notes" placeholder={t("acctSales.placeholder.optional")} />
          </div>
          <Button type="submit" size="sm" disabled={createPending} className="w-fit">
            {createPending ? "…" : t("acctSales.contact.add")}
          </Button>
        </form>
        {showTaxIdFields && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:max-w-md">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${idFieldName}-npwp`} className="text-xs text-muted-foreground">
                {t("acctSales.contact.npwpLabel")}
              </Label>
              <Input
                id={`${idFieldName}-npwp`}
                name="npwp"
                form={`${idFieldName}-create-form`}
                placeholder={t("acctSales.placeholder.npwp")}
                className="h-8 text-xs"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${idFieldName}-nik`} className="text-xs text-muted-foreground">
                {t("acctSales.contact.nikLabel")}
              </Label>
              <Input
                id={`${idFieldName}-nik`}
                name="nik"
                form={`${idFieldName}-create-form`}
                placeholder={t("acctSales.placeholder.nik")}
                className="h-8 text-xs"
              />
            </div>
          </div>
        )}
        {createState?.error && <p className="text-sm text-destructive">{createState.error}</p>}
        {createState?.success && <p className="text-sm text-status-positive-fg">{createState.success}</p>}

        {contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <div className="flex flex-col gap-1">
            {contacts.map((contact) => (
              <ContactRowItem
                key={contact.id}
                contact={contact}
                toggleAction={toggleAction}
                idFieldName={idFieldName}
              />
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function ContactRowItem({
  contact,
  toggleAction,
  idFieldName,
}: {
  contact: ContactRow;
  toggleAction: (state: ContactFormState, formData: FormData) => Promise<ContactFormState>;
  idFieldName: string;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<ContactFormState, FormData>(toggleAction, undefined);
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 px-3 py-2 text-sm ${contact.isActive ? "" : "opacity-60"}`}
    >
      <div>
        <span className="font-medium">{contact.name}</span>
        {(contact.email || contact.phone) && (
          <span className="ml-2 text-xs text-muted-foreground">
            {[contact.email, contact.phone].filter(Boolean).join(" · ")}
          </span>
        )}
        {(contact.npwp || contact.nik) && (
          <span className="ml-2 text-xs text-muted-foreground">{contact.npwp ? `NPWP ${contact.npwp}` : `NIK ${contact.nik}`}</span>
        )}
        {!contact.isActive && (
          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
            {t("coa.inactive")}
          </span>
        )}
      </div>
      <form action={formAction}>
        <input type="hidden" name={idFieldName} value={contact.id} />
        <Button type="submit" variant="ghost" size="sm" disabled={pending}>
          {pending ? "…" : contact.isActive ? t("coa.deactivate") : t("coa.reactivate")}
        </Button>
      </form>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
    </div>
  );
}
