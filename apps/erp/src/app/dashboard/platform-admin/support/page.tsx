import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { requirePlatformAdmin } from "@nalara/auth";
import { db } from "@nalara/db";
import { companies, supportTickets } from "@nalara/db/schema";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { getServerI18n } from "@/lib/lang-server";
import { isSupportOverdue } from "@/lib/support/sla";

function priorityBadgeClass(priority: string) {
  if (priority === "P1") return "border-status-critical-fg/25 bg-status-critical-bg text-status-critical-fg";
  if (priority === "P2") return "border-status-warning-fg/25 bg-status-warning-bg text-status-warning-fg";
  return "border-border/70 bg-muted/50 text-muted-foreground";
}

function statusBadgeClass(status: string) {
  if (status === "resolved") return "border-status-positive-fg/25 bg-status-positive-bg text-status-positive-fg";
  if (status === "in_progress") return "border-primary/25 bg-primary/10 text-primary";
  return "border-border/70 bg-background/50 text-muted-foreground";
}

function formatSupportDate(date: Date, lang: "id" | "en") {
  return `${new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date)} WIB`;
}

function formatSupportDuration(milliseconds: number, lang: "id" | "en") {
  const minutes = Math.max(0, Math.round(milliseconds / 60000));
  if (minutes < 60) return lang === "id" ? `${minutes} menit` : `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  if (hours < 24) {
    return lang === "id"
      ? `${hours} jam${restMinutes ? ` ${restMinutes} menit` : ""}`
      : `${hours}h${restMinutes ? ` ${restMinutes}m` : ""}`;
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return lang === "id" ? `${days} hari${restHours ? ` ${restHours} jam` : ""}` : `${days}d${restHours ? ` ${restHours}h` : ""}`;
}

export default async function SupportInboxPage() {
  await requirePlatformAdmin();
  const { t, lang } = await getServerI18n();
  const now = new Date();

  const rows = await db
    .select({
      id: supportTickets.id,
      companyName: companies.name,
      requesterName: supportTickets.requesterName,
      requesterEmail: supportTickets.requesterEmail,
      subject: supportTickets.subject,
      impact: supportTickets.impact,
      priority: supportTickets.priority,
      status: supportTickets.status,
      responseDueAt: supportTickets.responseDueAt,
      firstResponseAt: supportTickets.firstResponseAt,
      createdAt: supportTickets.createdAt,
    })
    .from(supportTickets)
    .leftJoin(companies, eq(supportTickets.companyId, companies.id))
    .orderBy(desc(supportTickets.createdAt));

  const openTickets = rows.filter((row) => row.status !== "resolved");
  const awaiting = openTickets.filter((row) => !row.firstResponseAt);
  const overdueCount = awaiting.filter((row) => isSupportOverdue(row, now)).length;
  const awaitingByPriority = {
    P1: awaiting.filter((row) => row.priority === "P1").length,
    P2: awaiting.filter((row) => row.priority === "P2").length,
    P3: awaiting.filter((row) => row.priority === "P3").length,
  };
  const responded = rows.filter((row) => row.firstResponseAt !== null);
  const withinSla = responded.filter(
    (row) => row.firstResponseAt!.getTime() <= row.responseDueAt.getTime(),
  ).length;
  const compliancePercent = responded.length ? Math.round((withinSla / responded.length) * 100) : null;
  const responseTimes = responded
    .map((row) => row.firstResponseAt!.getTime() - row.createdAt.getTime())
    .sort((a, b) => a - b);
  const medianResponseMs =
    responseTimes.length === 0
      ? null
      : responseTimes.length % 2 === 1
        ? responseTimes[Math.floor(responseTimes.length / 2)]!
        : Math.round((responseTimes[responseTimes.length / 2 - 1]! + responseTimes[responseTimes.length / 2]!) / 2);

  const priorityRank: Record<string, number> = { P1: 0, P2: 1, P3: 2 };
  const statusRank: Record<string, number> = { open: 0, in_progress: 1, resolved: 2 };
  const sortedRows = [...rows].sort((a, b) => {
    const statusDifference = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
    if (statusDifference !== 0) return statusDifference;
    const awaitingDifference = Number(Boolean(a.firstResponseAt)) - Number(Boolean(b.firstResponseAt));
    if (awaitingDifference !== 0) return awaitingDifference;
    const priorityDifference = (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9);
    if (priorityDifference !== 0) return priorityDifference;
    return a.responseDueAt.getTime() - b.responseDueAt.getTime();
  });

  const metrics = [
    { label: t("support.admin.metricP1"), value: awaitingByPriority.P1, tone: "text-status-critical-fg" },
    { label: t("support.admin.metricP2"), value: awaitingByPriority.P2, tone: "text-status-warning-fg" },
    { label: t("support.admin.metricP3"), value: awaitingByPriority.P3, tone: "text-foreground" },
    { label: t("support.admin.metricOverdue"), value: overdueCount, tone: overdueCount > 0 ? "text-status-critical-fg" : "text-foreground" },
    {
      label: t("support.admin.metricSla"),
      value: compliancePercent === null ? "—" : `${compliancePercent}%`,
      tone: "text-foreground",
    },
    {
      label: t("support.admin.metricMedian"),
      value: medianResponseMs === null ? "—" : formatSupportDuration(medianResponseMs, lang),
      tone: "text-foreground",
      hint: responded.length === 0 ? t("support.admin.metricNoResponses") : undefined,
    },
  ];

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader
        titleKey="support.admin.title"
        descriptionKey="support.admin.description"
        actions={
          <Link
            href="/dashboard/platform-admin"
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("support.admin.backToAdmin")}
          </Link>
        }
      />

      <p className="rounded-xl border border-border/70 bg-muted/25 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        {t("support.admin.slaGuide")}
      </p>
      {!process.env.SUPPORT_NOTIFICATION_EMAIL && (
        <p
          role="status"
          className="rounded-xl border border-status-warning-fg/20 bg-status-warning-bg px-3 py-2.5 text-xs text-status-warning-fg"
        >
          {t("support.admin.notifyNotConfigured")}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-2xl border border-border/70 bg-background/45 p-3">
            <p className="text-[10.5px] leading-snug text-muted-foreground">{metric.label}</p>
            <p className={`mt-1.5 font-heading text-xl font-semibold tabular-nums ${metric.tone}`}>
              {metric.value}
            </p>
            {metric.hint && <p className="mt-1 text-[10px] text-muted-foreground">{metric.hint}</p>}
          </div>
        ))}
      </div>

      {sortedRows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/80 px-4 py-10 text-center text-sm text-muted-foreground">
          {t("support.admin.noTickets")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[1160px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2.5">{t("support.admin.table.ticket")}</th>
                <th className="px-3 py-2.5">{t("support.admin.table.company")}</th>
                <th className="px-3 py-2.5">{t("support.admin.table.requester")}</th>
                <th className="px-3 py-2.5">{t("support.admin.table.subject")}</th>
                <th className="px-3 py-2.5">{t("support.admin.table.priority")}</th>
                <th className="px-3 py-2.5">{t("support.admin.table.status")}</th>
                <th className="px-3 py-2.5">{t("support.admin.table.due")}</th>
                <th className="px-3 py-2.5">{t("support.admin.table.firstResponse")}</th>
                <th className="px-3 py-2.5">{t("support.admin.table.created")}</th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row) => {
                const overdue = isSupportOverdue(row, now);
                return (
                  <tr key={row.id} className="border-b border-border align-top last:border-none hover:bg-muted/30">
                    <td className="px-3 py-3 font-medium tabular-nums">
                      <Link href={`/dashboard/platform-admin/support/${row.id}`} className="text-primary underline-offset-4 hover:underline">
                        #{row.id}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-xs">{row.companyName ?? t("support.admin.noCompany")}</td>
                    <td className="px-3 py-3 text-xs">
                      <span className="block font-medium text-foreground">{row.requesterName}</span>
                      <span className="block max-w-[190px] truncate text-muted-foreground">{row.requesterEmail}</span>
                    </td>
                    <td className="max-w-[250px] px-3 py-3">
                      <Link
                        href={`/dashboard/platform-admin/support/${row.id}`}
                        className="line-clamp-2 text-sm font-medium text-foreground underline-offset-4 hover:underline"
                      >
                        {row.subject}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${priorityBadgeClass(row.priority)}`}>
                        {t(`support.priority.${row.priority}`)}
                      </span>
                      <span className="mt-1 block text-[10px] text-muted-foreground">
                        {t(`support.impact.${row.impact}`)}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusBadgeClass(row.status)}`}>
                        {t(`support.ticket.status.${row.status}`)}
                      </span>
                    </td>
                    <td className={`px-3 py-3 text-xs ${overdue ? "font-medium text-status-critical-fg" : ""}`}>
                      {formatSupportDate(row.responseDueAt, lang)}
                      {overdue && (
                        <span className="mt-1 block text-[10px]">{t("support.admin.detail.overdue")}</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {row.firstResponseAt
                        ? formatSupportDate(row.firstResponseAt, lang)
                        : t("support.admin.noFirstResponse")}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground">{formatSupportDate(row.createdAt, lang)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
