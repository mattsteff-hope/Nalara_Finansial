"use client";

import Link from "next/link";
import { useLanguage } from "@nalara/i18n";
import { AuthShell } from "@/components/auth-shell";
import { ResetPasswordForm } from "./reset-password-form";

export function ResetPasswordView({
  token,
  invalidReason,
}: {
  token: string;
  invalidReason: "invalid" | "expired" | null;
}) {
  const { t } = useLanguage();
  const error = invalidReason === "invalid" ? t("reset.invalid") : invalidReason === "expired" ? t("reset.expired") : null;

  return (
    <AuthShell
      eyebrow={t("erpLogin.eyebrow")}
      title={t("reset.title")}
      subtitle={error ?? t("reset.subtitle")}
    >
      {error ? (
        <p role="alert" className="rounded-lg bg-status-critical-bg px-3.5 py-3 text-sm text-status-critical-fg">
          {error}
        </p>
      ) : (
        <ResetPasswordForm token={token} />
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
