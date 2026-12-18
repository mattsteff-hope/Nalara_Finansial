import { requireSession } from "@nalara/auth";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { FeatureUnavailable } from "@/components/feature-unavailable";
import { hasFeature } from "@/lib/billing/entitlements";
import { getCompanyEntitlements } from "@/lib/billing/server";
import { NewProjectForm } from "./new-project-form";

export default async function NewProjectPage() {
  const session = await requireSession();
  const { companyId } = session.user;
  const entitlements = companyId ? await getCompanyEntitlements(companyId) : null;

  if (!entitlements || !hasFeature(entitlements, "projects")) {
    return (
      <main className="flex flex-1 flex-col gap-6">
        <DashboardPageHeader titleKey="page.projects.title" />
        <FeatureUnavailable feature="projects" />
      </main>
    );
  }

  return <NewProjectForm />;
}
