"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { useLanguage } from "@nalara/i18n";
import { CompassLogo, CompassMark } from "@/components/compass-mark";
import { loginAction } from "./actions";

const FEATURE_KEYS = ["posLogin.feature.floor", "posLogin.feature.kitchen", "posLogin.feature.loyalty"] as const;

/**
 * The first screen most people see before they've ever touched Nalara
 * POS — previously just a bare card with no branding or context, which
 * read as a broken/empty homepage since "/" redirects here for anyone
 * without a session (see requireSession() in page.tsx). Split into a
 * brand panel (the HoReCa pitch: who this is for, what it does, three
 * concrete features) and the actual sign-in form, so a hotel/
 * restaurant/café owner arriving cold understands what they're signing
 * into, not just a login box with no context. The brand panel drops out
 * below md so a phone screen still shows only the form.
 */
export default function LoginPage() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(loginAction, undefined);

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
              <CardTitle className="text-xl">{t("posLogin.title")}</CardTitle>
              <CardDescription>{t("posLogin.subtitle")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form action={formAction} className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="email">{t("posLogin.email")}</Label>
                  <Input id="email" name="email" type="email" required autoComplete="email" />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="password">{t("posLogin.password")}</Label>
                  <Input id="password" name="password" type="password" required autoComplete="current-password" />
                </div>
                {state?.error && (
                  <p role="alert" className="text-sm text-destructive">
                    {state.error}
                  </p>
                )}
                <Button type="submit" disabled={pending} className="mt-2">
                  {pending ? t("posLogin.submitting") : t("posLogin.submit")}
                </Button>
              </form>

              <div className="mt-6 flex flex-col items-center gap-2.5 border-t border-border pt-5 text-center">
                <p className="text-sm text-muted-foreground">{t("posLogin.newHere")}</p>
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href="/signup">{t("posLogin.createAccount")}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
