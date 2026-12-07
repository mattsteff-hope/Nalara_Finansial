"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { useLanguage } from "@nalara/i18n";
import { CompassLogo, CompassMark } from "@/components/compass-mark";
import { posSignupAction } from "./actions";

const FEATURE_KEYS = ["posLogin.feature.floor", "posLogin.feature.kitchen", "posLogin.feature.loyalty"] as const;

/**
 * Phase 24 — the simplified signup pipeline for stores that mainly want
 * the cashier system (see actions.ts's header comment for the full
 * rationale). Deliberately fewer fields and plainer language than the
 * standard /signup form: no "Chart of Accounts template" question, no
 * "company"/accounting framing, just what a shop owner actually needs to
 * start ringing up sales. Shares its brand panel with /login (same
 * eyebrow/tagline/feature copy) so the two feel like one flow rather
 * than a polished sign-in screen next to a bare signup form.
 */
export default function PosSignupPage() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(posSignupAction, undefined);

  return (
    <main className="flex min-h-screen bg-background">
      <div className="relative hidden w-[42%] flex-col justify-between bg-primary px-10 py-12 text-primary-foreground md:flex lg:px-14">
        <CompassLogo variant="reversed" priority />

        <div className="flex flex-col gap-6">
          <p className="text-xs font-semibold tracking-[0.14em] text-secondary uppercase">{t("posLogin.eyebrow")}</p>
          <h1 className="font-heading text-3xl leading-tight font-bold text-balance lg:text-[2.25rem]">{t("posLogin.tagline")}</h1>
          <ul className="flex flex-col gap-3.5 text-sm text-primary-foreground/85">
            {FEATURE_KEYS.map((key) => (
              <li key={key} className="flex items-start gap-2.5">
                <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-secondary">
                  <path fill="currentColor" d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.8 6.8-6.8a1 1 0 0 1 1.4 0Z" />
                </svg>
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-primary-foreground/60">© {new Date().getFullYear()} Nalara Finansial</p>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex justify-center md:hidden">
            <CompassMark size={44} priority />
          </div>

          <Card className="w-full">
            <CardHeader>
              <CardTitle className="text-xl">{t("posSignup.title")}</CardTitle>
              <CardDescription>{t("posSignup.subtitle")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form action={formAction} className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="storeName">{t("posSignup.storeName")}</Label>
                  <Input id="storeName" name="storeName" placeholder={t("posSignup.storeNamePlaceholder")} required />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="name">{t("posSignup.yourName")}</Label>
                  <Input id="name" name="name" required />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="email">{t("posSignup.email")}</Label>
                  <Input id="email" name="email" type="email" required autoComplete="email" />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="password">{t("posSignup.password")}</Label>
                  <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
                </div>
                {state?.error && (
                  <p role="alert" className="text-sm text-destructive">
                    {state.error}
                  </p>
                )}
                <Button type="submit" disabled={pending} className="mt-2">
                  {pending ? t("posSignup.submitting") : t("posSignup.submit")}
                </Button>
              </form>

              <div className="mt-6 flex flex-col items-center gap-2.5 border-t border-border pt-5 text-center">
                <p className="text-sm text-muted-foreground">{t("posSignup.alreadyHaveAccount")}</p>
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href="/login">{t("posSignup.signIn")}</Link>
                </Button>
              </div>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                {t("posSignup.needFullAccounting")}{" "}
                <Link href="/signup" className="underline decoration-muted-foreground/50 transition-colors hover:text-brand hover:decoration-brand">
                  {t("posSignup.useStandardSetup")}
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
