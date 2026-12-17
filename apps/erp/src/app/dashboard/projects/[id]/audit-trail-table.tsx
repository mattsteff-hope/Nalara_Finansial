"use client";

import { useLanguage } from "@nalara/i18n";

export type AuditRow = {
  id: number;
  userName: string;
  action: string;
  detail: string | null;
  createdAt: Date;
};

/** Read-only, newest-first. No update/delete action exists anywhere in the
 * app for audit_log rows — this table is the only view onto them. */
export function AuditTrailTable({ rows }: { rows: AuditRow[] }) {
  const { lang, t } = useLanguage();

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
        {t("projectAdmin.audit.empty")}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
            <th className="px-3 py-2">{t("projectAdmin.audit.when")}</th>
            <th className="px-3 py-2">{t("projectAdmin.audit.who")}</th>
            <th className="px-3 py-2">{t("projectAdmin.audit.action")}</th>
            <th className="px-3 py-2">{t("projectAdmin.audit.detail")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-border last:border-none align-top">
              <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                {row.createdAt.toLocaleString(lang === "id" ? "id-ID" : "en-US", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </td>
              <td className="whitespace-nowrap px-3 py-2 font-medium">{row.userName}</td>
              <td className="whitespace-nowrap px-3 py-2">{row.action}</td>
              <td className="px-3 py-2 text-muted-foreground">{row.detail ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
