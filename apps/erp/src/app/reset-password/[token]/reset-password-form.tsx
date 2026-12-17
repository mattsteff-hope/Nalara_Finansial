"use client";

import { useActionState } from "react";
import { useLanguage } from "@nalara/i18n";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { resetPasswordAction } from "./actions";

export function ResetPasswordForm({ token }: { token: string }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(resetPasswordAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">{t("reset.password")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          autoFocus
          className="h-11"
        />
      </div>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-status-critical-bg px-3.5 py-2.5 text-[13px] text-status-critical-fg">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="mt-1 h-11 rounded-lg text-[14px]">
        {pending ? t("reset.submitting") : t("reset.submit")}
      </Button>
    </form>
  );
}
