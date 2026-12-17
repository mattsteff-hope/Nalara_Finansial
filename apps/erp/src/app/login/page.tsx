"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useLanguage } from "@nalara/i18n";
import { Lock, Mail } from "lucide-react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { AuthShell } from "@/components/auth-shell";
import { loginAction } from "./actions";

export default function LoginPage() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(loginAction, undefined);

  return (
    <AuthShell eyebrow={t("erpLogin.eyebrow")} title={t("erpLogin.headline")} subtitle={t("erpLogin.subtitle")}>
      <form action={formAction} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            {t("erpLogin.email")}
          </Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.8}
              aria-hidden
            />
            <Input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="h-11 rounded-lg pl-9 text-[15px]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <Label
              htmlFor="password"
              className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground"
            >
              {t("erpLogin.password")}
            </Label>
            <Link
              href="/forgot-password"
              className="text-[12px] font-medium text-muted-foreground underline decoration-border underline-offset-2 transition-colors hover:text-primary hover:decoration-primary/40"
            >
              {t("erpLogin.forgotPassword")}
            </Link>
          </div>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.8}
              aria-hidden
            />
            <Input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="h-11 rounded-lg pl-9 text-[15px]"
            />
          </div>
        </div>

        {state?.error && (
          <p role="alert" className="rounded-lg bg-status-critical-bg px-3.5 py-2.5 text-[13px] text-status-critical-fg">
            {state.error}
          </p>
        )}

        <Button type="submit" disabled={pending} className="mt-1 h-11 rounded-lg text-[14px]">
          {pending ? t("erpLogin.submitting") : t("erpLogin.submit")}
        </Button>
      </form>

      <div className="mt-7 flex items-center justify-center gap-1.5 border-t border-border pt-6 text-[13px]">
        <span className="text-muted-foreground">{t("erpLogin.newHere")}</span>
        <Link
          href="/signup"
          className="font-semibold text-primary underline decoration-primary/35 underline-offset-2 transition-colors hover:text-primary-hover"
        >
          {t("erpLogin.createAccount")}
        </Link>
      </div>
    </AuthShell>
  );
}
