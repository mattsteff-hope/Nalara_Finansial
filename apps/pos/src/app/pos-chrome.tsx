"use client";

import { useActionState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useLanguage } from "@nalara/i18n";
import { Button } from "@nalara/ui/components/ui/button";
import { Card, CardContent } from "@nalara/ui/components/ui/card";
import { Input } from "@nalara/ui/components/ui/input";
import { Select } from "@nalara/ui/components/ui/select";
import { CompassMark } from "@/components/compass-mark";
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
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  return (
    <>
      <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold">{t("pos.pageTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("pos.pageSubtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          {showSwitcher && (
            <Select
              aria-label={t("pos.outlet.switcher")}
              value={String(currentOutletId)}
              onChange={(e) => router.push(`/?outlet=${e.target.value}`)}
              className="w-44"
            >
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
          {canReports && (
            <Link href={`/manager?outlet=${currentOutletId}`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
              {t("mgr.pageTitle")}
            </Link>
          )}
          {canReports && (
            <Link href={`/reports?outlet=${currentOutletId}`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
              {t("rep.pageTitle")}
            </Link>
          )}
          {canReports && (
            <Link href={`/closing?outlet=${currentOutletId}`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
              {t("close.pageTitle")}
            </Link>
          )}
          {canInventory && (
            <Link href={`/inventory?outlet=${currentOutletId}`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
              {t("pos.inventory.openLink")}
            </Link>
          )}
          {canViewKitchen && (
            <Link href="/kitchen" className="text-sm font-medium text-brand underline-offset-4 hover:underline">
              {t("pos.kitchen.openLink")}
            </Link>
          )}
        </div>
      </motion.div>

      {children}

      <p className="text-xs text-muted-foreground">{t("pos.todaysSales", { amount: todaysSalesFormatted })}</p>
    </>
  );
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
