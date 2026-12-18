import { eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@nalara/db";
import { companies, projects } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { NewProjectAction } from "@/components/new-project-action";
import { getServerI18n } from "@/lib/lang-server";
import { getCompanyEntitlements } from "@/lib/billing/server";
import { hasFeature } from "@/lib/billing/entitlements";
import { FeatureUnavailable } from "@/components/feature-unavailable";

/**
 * "Per-Project Budgeting" — the dedicated landing page for this feature
 * (Phase 9, "every feature gets its own distinct page"). Previously this
 * list lived collapsed under a soft-archived <details> section on the
 * /dashboard hub; it's now a first-class option there, linking here.
 * Nothing about the underlying data or the individual project workspace
 * (/dashboard/projects/[id]) changed — this is purely a new home for the
 * project list + "New project" entry point.
 */
export default async function ProjectsListPage() {
  const { t } = await getServerI18n();
  const session = await requireSession();
  const { companyId } = session.user;

  const company = companyId
    ? (await db.select().from(companies).where(eq(companies.id, companyId)).limit(1))[0]
    : null;

  const entitlements = companyId ? await getCompanyEntitlements(companyId) : null;
  if (companyId && entitlements && !hasFeature(entitlements, "projects")) {
    return (
      <main className="flex flex-1 flex-col gap-6">
        <DashboardPageHeader
          titleKey="page.projects.title"
          descriptionKey="page.projects.description"
          values={{ company: company?.name ?? t("projectAdmin.projects.yourCompany") }}
        />
        <FeatureUnavailable feature="projects" />
      </main>
    );
  }

  const projectList = companyId
    ? await db
        .select({ id: projects.id, name: projects.name, periodLabel: projects.periodLabel, currency: projects.currency })
        .from(projects)
        .where(eq(projects.companyId, companyId))
        .orderBy(projects.sortOrder, projects.name)
    : [];

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader
        titleKey="page.projects.title"
        descriptionKey="page.projects.description"
        values={{ company: company?.name ?? t("projectAdmin.projects.yourCompany") }}
        actions={<NewProjectAction />}
      />

      <Card>
        <CardHeader>
          <CardTitle>{t("projectAdmin.projects.listTitle")}</CardTitle>
          <CardDescription>{t("projectAdmin.projects.listDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          {projectList.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("projectAdmin.projects.empty")}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projectList.map((project) => (
                <Link
                  key={project.id}
                  href={`/dashboard/projects/${project.id}`}
                  className="flex flex-col gap-1 rounded-lg border border-border bg-card p-4 transition-[border-color,box-shadow,transform] duration-[240ms] ease-out hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm"
                >
                  <span className="font-heading font-semibold">{project.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {project.periodLabel ? `${project.periodLabel} · ` : ""}
                    {project.currency}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
