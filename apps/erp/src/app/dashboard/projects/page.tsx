import { eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@nalara/db";
import { companies, projects } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { Button } from "@nalara/ui/components/ui/button";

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
  const session = await requireSession();
  const { companyId } = session.user;

  const company = companyId
    ? (await db.select().from(companies).where(eq(companies.id, companyId)).limit(1))[0]
    : null;

  const projectList = companyId
    ? await db
        .select({ id: projects.id, name: projects.name, periodLabel: projects.periodLabel, currency: projects.currency })
        .from(projects)
        .where(eq(projects.companyId, companyId))
        .orderBy(projects.sortOrder, projects.name)
    : [];

  return (
    <main className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground">
          ← Back to dashboard
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold">Per-Project Budgeting</h1>
            <p className="text-sm text-muted-foreground">
              Individual project budgets and spending for {company?.name ?? "your company"}.
            </p>
          </div>
          <Button asChild>
            <Link href="/dashboard/projects/new">New project</Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Your Projects</CardTitle>
          <CardDescription>Each project has its own budget lines, logged spend, and audit trail.</CardDescription>
        </CardHeader>
        <CardContent>
          {projectList.length === 0 ? (
            <p className="text-sm text-muted-foreground">No projects yet, create the first one.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projectList.map((project) => (
                <Link
                  key={project.id}
                  href={`/dashboard/projects/${project.id}`}
                  className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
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
