"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { inviteTeammateAction } from "./actions";
import { ROLE_OPTIONS } from "./role-options";

export function InviteTeammateForm() {
  const { t, roleLabel } = useLanguage();
  const [state, formAction, pending] = useActionState(inviteTeammateAction, undefined);

  return (
    <div className="flex flex-col gap-2">
      <form action={formAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="invite-email">{t("settingsAuth.invite.label")}</Label>
          <Input
            id="invite-email"
            name="email"
            type="email"
            placeholder={t("settingsAuth.invite.emailPlaceholder")}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="invite-role">{t("settingsAuth.invite.roleLabel")}</Label>
          <Select id="invite-role" name="role" defaultValue="Bookkeeper" className="sm:w-44">
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {roleLabel(r.value)}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? t("settingsAuth.invite.sending") : t("settingsAuth.invite.send")}
        </Button>
      </form>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.success && <p role="status" className="text-sm text-muted-foreground">{state.success}</p>}
      <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        {ROLE_OPTIONS.map((r) => (
          <li key={r.value}>
            <span className="font-medium text-foreground">{roleLabel(r.value)}:</span> {t(r.descriptionKey)}
          </li>
        ))}
      </ul>
    </div>
  );
}
