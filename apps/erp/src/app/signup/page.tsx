"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { COA_TEMPLATE_OPTIONS } from "@nalara/accounting-core";
import { useLanguage } from "@nalara/i18n";
import { AuthShell } from "@/components/auth-shell";
import { posAppUrl } from "@/lib/app-urls";
import { signupAction } from "./actions";

export default function SignupPage() {
  const { t, lang } = useLanguage();
  const [state, formAction, pending] = useActionState(signupAction, undefined);

  return (
    <AuthShell
      eyebrow={t("erpLogin.eyebrow")}
      title={t("signup.title")}
      subtitle={t("signup.subtitle")}
      contentClassName="max-w-[460px]"
    >
      <form action={formAction} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="companyName">{t("signup.companyName")}</Label>
          <Input id="companyName" name="companyName" required autoComplete="organization" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">{t("signup.yourName")}</Label>
            <Input id="name" name="name" required autoComplete="name" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">{t("signup.email")}</Label>
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">{t("signup.password")}</Label>
          <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="coaTemplate">{t("signup.businessType")}</Label>
          <Select id="coaTemplate" name="coaTemplate" defaultValue="umum">
            {COA_TEMPLATE_OPTIONS.map((option) => (
              <option key={option.key} value={option.key}>
                {lang === "id" ? option.labelId : option.labelEn}
              </option>
            ))}
          </Select>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("signup.businessTypeHint")}</p>
        </div>

        {state?.error && (
          <p role="alert" className="rounded-lg bg-status-critical-bg px-3.5 py-2.5 text-[13px] text-status-critical-fg">
            {state.error}
          </p>
        )}

        <Button type="submit" disabled={pending} className="mt-2 h-11 rounded-lg text-[14px]">
          {pending ? t("signup.submitting") : t("signup.submit")}
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">{t("billing.trialNote")}</p>
      </form>

      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        {t("signup.haveAccount")}{" "}
        <Link href="/login" className="font-semibold text-primary underline decoration-primary/35 underline-offset-2 hover:text-primary-hover">
          {t("signup.signIn")}
        </Link>
      </p>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        {t("signup.posCallout")}{" "}
        <a
          href={posAppUrl("/signup")}
          className="font-medium text-muted-foreground underline decoration-border underline-offset-2 hover:text-primary"
        >
          {t("signup.posCalloutLink")}
        </a>
      </p>
    </AuthShell>
  );
}
