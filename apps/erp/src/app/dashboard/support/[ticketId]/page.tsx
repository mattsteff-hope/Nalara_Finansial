import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { requireSession } from "@nalara/auth";
import { db } from "@nalara/db";
import { supportTicketReplies, supportTickets } from "@nalara/db/schema";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { getServerI18n } from "@/lib/lang-server";
import { isSupportOverdue } from "@/lib/support/sla";

function formatDate(date: Date, lang: "id" | "en") {
  return new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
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

export default async function SupportTicketPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const session = await requireSession();
  const { t, lang } = await getServerI18n();
  const ticketId = Number((await params).ticketId);
  const companyId = session.user.companyId;
  if (!Number.isInteger(ticketId) || ticketId <= 0 || !companyId) notFound();

  const [ticket] = await db
    .select({
      id: supportTickets.id,
      subject: supportTickets.subject,
      description: supportTickets.description,
      impact: supportTickets.impact,
      priority: supportTickets.priority,
      status: supportTickets.status,
      responseDueAt: supportTickets.responseDueAt,
      firstResponseAt: supportTickets.firstResponseAt,
      createdAt: supportTickets.createdAt,
    })
    .from(supportTickets)
    .where(
      and(
        eq(supportTickets.id, ticketId),
        eq(supportTickets.companyId, companyId),
        eq(supportTickets.userId, session.user.id),
      ),
    )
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
            href="/dashboard/support"
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("support.ticketDetail.back")}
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
            {t("support.ticketDetail.overdue")}
          </span>
        )}
      </div>

      <div className="grid gap-3 rounded-2xl border border-border/70 bg-background/40 p-4 text-xs sm:grid-cols-3">
        <p>
          <span className="block text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            {t("support.admin.detail.created")}
          </span>
          <span className="mt-1 block font-medium">{formatDate(ticket.createdAt, lang)}</span>
        </p>
        <p>
          <span className="block text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            {t("support.admin.detail.due")}
          </span>
          <span className="mt-1 block font-medium">{formatDate(ticket.responseDueAt, lang)} WIB</span>
        </p>
        <p>
          <span className="block text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            {t("support.admin.detail.firstResponse")}
          </span>
          <span className="mt-1 block font-medium">
            {ticket.firstResponseAt
              ? `${formatDate(ticket.firstResponseAt, lang)} WIB`
              : t("support.ticketDetail.noFirstResponse")}
          </span>
        </p>
      </div>

      <section className="desk-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold">{t("support.ticketDetail.yourMessage")}</h2>
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground">{ticket.description}</p>
      </section>

      <section className="desk-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold">{t("support.ticketDetail.replies")}</h2>
        {replies.length === 0 ? (
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t("support.ticketDetail.noReplies")}</p>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            {replies.map((reply) => (
              <article key={reply.id} className="rounded-xl border border-border/70 bg-background/45 p-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {reply.authorName} · {formatDate(reply.createdAt, lang)}
                </p>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{reply.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
