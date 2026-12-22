"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { COA_TEMPLATE_OPTIONS } from "@nalara/accounting-core";
import { useLanguage } from "@nalara/i18n";
import { signupAction } from "./actions";

export default function SignupPage() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(signupAction, undefined);

  return (
    <main className="flex min-h-screen items-center justify-center bg-primary px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Create your company</CardTitle>
          <CardDescription>Set up Nalara Finansial for your business, you&apos;ll be the Client Admin.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="companyName">Company name</Label>
              <Input id="companyName" name="companyName" required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="name">Your name</Label>
              <Input id="name" name="name" required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" required autoComplete="email" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="coaTemplate">What kind of business is this?</Label>
              <Select id="coaTemplate" name="coaTemplate" defaultValue="umum">
                {COA_TEMPLATE_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.labelEn} ({opt.labelId})
                  </option>
                ))}
              </Select>
              <p className="text-xs text-muted-foreground">
                Sets your starting Chart of Accounts — every account can still be added to or changed later.
              </p>
            </div>
            {state?.error && (
              <p role="alert" className="text-sm text-destructive">
                {state.error}
              </p>
            )}
            <Button type="submit" disabled={pending} className="mt-2">
              {pending ? "Creating…" : "Create company"}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Already have an account? <Link href="/login" className="underline decoration-muted-foreground/50 transition-colors hover:text-brand hover:decoration-brand">Sign in</Link>
          </p>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {t("signup.posCallout")}{" "}
            <Link href="/signup/pos" className="underline decoration-muted-foreground/50 transition-colors hover:text-brand hover:decoration-brand">
              {t("signup.posCalloutLink")}
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
