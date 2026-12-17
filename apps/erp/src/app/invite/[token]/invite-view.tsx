"use client";

import Link from "next/link";
import { useLanguage } from "@nalara/i18n";
import { AuthShell } from "@/components/auth-shell";
import { AcceptInviteForm } from "./accept-invite-form";

export function InviteView({
  token,
  companyName,
  role,
  invalidReason,
}: {
  token: string;
  companyName: string;
  role: string;
  invalidReason: "invalid" | "used" | "expired" | null;
}) {
  const { t, roleLabel } = useLanguage();
  const error =
    invalidReason === "invalid"
      ? t("invite.invalid")
      : invalidReason === "used"
        ? t("invite.used")
        : invalidReason === "expired"
          ? t("invite.expired")
          : null;

  return (
    <AuthShell
      eyebrow={t("erpLogin.eyebrow")}
      title={error ? t("signup.title") : t("invite.title", { company: companyName })}
      subtitle={error ?? t("invite.subtitle", { company: companyName, role: roleLabel(role) })}
    >
      {error ? (
        <p role="alert" className="rounded-lg bg-status-critical-bg px-3.5 py-3 text-sm text-status-critical-fg">
          {error}
        </p>
      ) : (
        <AcceptInviteForm token={token} />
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
