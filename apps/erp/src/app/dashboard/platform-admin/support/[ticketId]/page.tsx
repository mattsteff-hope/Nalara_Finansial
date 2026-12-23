import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { requirePlatformAdmin } from "@nalara/auth";
import { db } from "@nalara/db";
import { companies, supportTicketReplies, supportTickets } from "@nalara/db/schema";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { getServerI18n } from "@/lib/lang-server";
import { isSupportOverdue } from "@/lib/support/sla";
import { SupportReplyForm, SupportStatusForm } from "./ticket-controls";

function formatDate(date: Date, lang: "id" | "en") {
  return `${new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date)} WIB`;
}

function priorityClass(priority: string) {
  if (priority === "P1") return "border-status-critical-fg/25 bg-status-critical-bg text-status-critical-fg";
  if (priority === "P2") return "border-status-warning-fg/25 bg-status-warning-bg text-status-warning-fg";
  return "border-border/70 bg-muted/50 text-muted-foreground";
}

function statusClass(status: string) {
  if (status === "resolved") return "border-status-positive-fg/25 bg-status-positive-bg text-status-positive-fg";
  if (status === "in_progress") return "border-primary/25 bg-primary/10 text-primary";
  return "border-border/70 bg-background/50 text-muted-foreground";
}

export default async function SupportTicketAdminPage({ params }: { params: Promise<{ ticketId: string }> }) {
  await requirePlatformAdmin();
  const { t, lang } = await getServerI18n();
  const ticketId = Number((await params).ticketId);
  if (!Number.isInteger(ticketId) || ticketId <= 0) notFound();

  const [ticket] = await db
    .select({
      id: supportTickets.id,
      companyId: supportTickets.companyId,
      companyName: companies.name,
      requesterName: supportTickets.requesterName,
      requesterEmail: supportTickets.requesterEmail,
      subject: supportTickets.subject,
      description: supportTickets.description,
      impact: supportTickets.impact,
      priority: supportTickets.priority,
      status: supportTickets.status,
      pageUrl: supportTickets.pageUrl,
      responseDueAt: supportTickets.responseDueAt,
      firstResponseAt: supportTickets.firstResponseAt,
      createdAt: supportTickets.createdAt,
    })
    .from(supportTickets)
    .leftJoin(companies, eq(supportTickets.companyId, companies.id))
    .where(eq(supportTickets.id, ticketId))
    .limit(1);
  if (!ticket) notFound();

  const replies = await db
    .select({
      id: supportTicketReplies.id,
      authorName: supportTicketReplies.authorName,
      body: supportTicketReplies.body,
      createdAt: supportTicketReplies.createdAt,
    })
    .from(supportTicketReplies)
    .where(eq(supportTicketReplies.ticketId, ticketId))
    .orderBy(asc(supportTicketReplies.createdAt));
  const overdue = isSupportOverdue(ticket);

  return (
    <main className="flex flex-1 flex-col gap-5">
      <DashboardPageHeader
        title={t("support.admin.ticketTitle", { id: ticket.id })}
        description={ticket.subject}
        actions={
          <Link
            href="/dashboard/platform-admin/support"
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("support.admin.backToInbox")}
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium ${priorityClass(ticket.priority)}`}>
          {t(`support.priority.${ticket.priority}`)} · {t(`support.impact.${ticket.impact}`)}
        </span>
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusClass(ticket.status)}`}>
          {t(`support.ticket.status.${ticket.status}`)}
        </span>
        {overdue && (
          <span className="rounded-full border border-status-critical-fg/25 bg-status-critical-bg px-2.5 py-1 text-[11px] font-medium text-status-critical-fg">
            {t("support.admin.detail.overdue")}
          </span>
        )}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_310px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="desk-card p-4 sm:p-5">
            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <p>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t("support.admin.detail.requester")}
                </span>
                <span className="mt-1 block font-medium">{ticket.requesterName}</span>
                <span className="mt-0.5 block break-all text-muted-foreground">{ticket.requesterEmail}</span>
              </p>
              <p>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t("support.admin.detail.company")}
                </span>
                <span className="mt-1 block font-medium">{ticket.companyName ?? t("support.admin.noCompany")}</span>
              </p>
              <p>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t("support.admin.detail.due")}
                </span>
                <span className="mt-1 block font-medium">{formatDate(ticket.responseDueAt, lang)}</span>
              </p>
              <p>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t("support.admin.detail.firstResponse")}
                </span>
                <span className="mt-1 block font-medium">
                  {ticket.firstResponseAt ? formatDate(ticket.firstResponseAt, lang) : t("support.admin.noFirstResponse")}
                </span>
              </p>
              <p>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t("support.admin.detail.created")}
                </span>
                <span className="mt-1 block font-medium">{formatDate(ticket.createdAt, lang)}</span>
              </p>
              <p>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t("support.admin.detail.page")}
                </span>
                <span className="mt-1 block break-all font-medium">{ticket.pageUrl ?? "-"}</span>
              </p>
            </div>
          </section>

          <section className="desk-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold">{t("support.admin.detail.message")}</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{ticket.description}</p>
          </section>

          <section className="desk-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold">{t("support.admin.detail.replies")}</h2>
            {replies.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">{t("support.admin.detail.noReplies")}</p>
            ) : (
              <div className="mt-3 flex flex-col gap-3">
                {replies.map((reply) => (
                  <article key={reply.id} className="rounded-xl border border-border/70 bg-background/45 p-3">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {t("support.admin.detail.replyBy", { name: reply.authorName })} ·{" "}
                      {formatDate(reply.createdAt, lang)}
                    </p>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{reply.body}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="desk-card self-start p-4 sm:p-5">
          <h2 className="text-sm font-semibold">{t("support.admin.detail.replyTitle")}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("support.admin.detail.replyDescription")}
          </p>
          <SupportReplyForm ticketId={ticket.id} />
          <div className="my-5 h-px bg-border" />
          <h2 className="text-sm font-semibold">{t("support.admin.detail.statusTitle")}</h2>
          <SupportStatusForm ticketId={ticket.id} status={ticket.status} />
        </aside>
      </div>
    </main>
  );
}
