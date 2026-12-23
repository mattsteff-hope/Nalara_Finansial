import { and, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { ROLES, requireSession } from "@nalara/auth";
import { db } from "@nalara/db";
import { supportTickets } from "@nalara/db/schema";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { getServerI18n } from "@/lib/lang-server";
import { SupportCenter, type SupportTicketListItem } from "./support-center";

export default async function SupportPage() {
  const session = await requireSession();
  if (session.user.role === ROLES.NALARA_PLATFORM_ADMIN) {
    redirect("/dashboard/platform-admin/support");
  }
  const { t } = await getServerI18n();
  const companyId = session.user.companyId;
  if (!companyId) {
    return (
      <main className="flex flex-1 flex-col gap-4">
        <DashboardPageHeader titleKey="support.page.title" descriptionKey="support.page.description" />
        <p className="rounded-xl border border-border p-5 text-sm text-muted-foreground">
          {t("support.ticket.error.company")}
        </p>
      </main>
    );
  }

  const rows = await db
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
    .where(and(eq(supportTickets.companyId, companyId), eq(supportTickets.userId, session.user.id)))
    .orderBy(desc(supportTickets.createdAt))
    .limit(12);

  const tickets: SupportTicketListItem[] = rows.map((row) => ({
    ...row,
    responseDueAt: row.responseDueAt.toISOString(),
    firstResponseAt: row.firstResponseAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }));

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader titleKey="support.page.title" descriptionKey="support.page.description" />
      <SupportCenter
        tickets={tickets}
        defaultName={session.user.name ?? ""}
        defaultEmail={session.user.email ?? ""}
      />
    </main>
  );
}
