"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useLanguage } from "@nalara/i18n";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { AuthShell } from "@/components/auth-shell";
import { requestPasswordResetAction } from "./actions";

export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(requestPasswordResetAction, undefined);

  return (
    <AuthShell eyebrow={t("erpLogin.eyebrow")} title={t("forgot.title")} subtitle={t("forgot.subtitle")}>
      {state?.success ? (
        <p role="status" className="rounded-lg bg-status-positive-bg px-3.5 py-3 text-sm text-status-positive-fg">
          {state.success}
        </p>
      ) : (
        <form action={formAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">{t("forgot.email")}</Label>
            <Input id="email" name="email" type="email" required autoComplete="email" autoFocus className="h-11" />
          </div>
          {state?.error && (
            <p role="alert" className="rounded-lg bg-status-critical-bg px-3.5 py-2.5 text-[13px] text-status-critical-fg">
              {state.error}
            </p>
          )}
          <Button type="submit" disabled={pending} className="mt-1 h-11 rounded-lg text-[14px]">
            {pending ? t("forgot.submitting") : t("forgot.submit")}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        <Link
          href="/login"
          className="font-medium text-muted-foreground underline decoration-border underline-offset-2 transition-colors hover:text-primary"
        >
          {t("forgot.back")}
        </Link>
      </p>
    </AuthShell>
  );
}
