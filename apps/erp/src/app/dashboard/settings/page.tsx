import { eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@nalara/db";
import { companies, users, warehouses } from "@nalara/db/schema";
import { requireSession, ROLES } from "@nalara/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { ImagePlus } from "lucide-react";
import { LogoUploader } from "@/components/branding/logo-uploader";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { InviteTeammateForm } from "../invite-form";
import { TeammateRoleForm } from "./teammate-role-form";
import { CompanyProfileForm } from "./company-profile-form";
import { LoyaltySettingsForm } from "./loyalty-settings-form";
import { formatCents } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";

/**
 * Company settings: teammates, company profile, loyalty, logo, and
 * backup. The product palette is fixed (Option 24), so this page no
 * longer offers a brand-accent picker.
 */
export default async function SettingsPage() {
  const session = await requireSession();
  const { companyId, role } = session.user;
  const isClientAdmin = role === ROLES.CLIENT_ADMIN;
  const { t, roleLabel } = await getServerI18n();

  const company = companyId
    ? (await db.select().from(companies).where(eq(companies.id, companyId)).limit(1))[0]
    : null;

  const teammates = companyId
    ? await db
        .select({ id: users.id, name: users.name, email: users.email, role: users.role, warehouseId: users.warehouseId })
        .from(users)
        .where(eq(users.companyId, companyId))
    : [];
  const outlets = companyId
    ? await db.select({ id: warehouses.id, name: warehouses.name }).from(warehouses).where(eq(warehouses.companyId, companyId))
    : [];
  const outletName = new Map(outlets.map((o) => [o.id, o.name]));
  const currentUserId = session.user.id;

  if (!company) {
    return (
      <main className="flex flex-1 flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t("settingsAuth.error.notLinked")}</p>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader
        titleKey="page.settings.title"
        descriptionKey="page.settings.description"
        values={{ company: company.name }}
      />

      <Card>
        <CardHeader>
          <CardTitle>{t("billing.title")}</CardTitle>
          <CardDescription>{t("billing.settings.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/dashboard/billing"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-border px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            {t("billing.view")}
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("settingsAuth.teammates.title")}</CardTitle>
          <CardDescription>{t("settingsAuth.teammates.description", { company: company.name })}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2 text-sm">
            {teammates.map((teammate) => (
              <li key={teammate.id} className="flex items-center justify-between gap-3 border-b border-border pb-2 last:border-none">
                <span className="min-w-0 truncate">{teammate.name ?? teammate.email}</span>
                {isClientAdmin && teammate.id !== currentUserId ? (
                  <TeammateRoleForm
                    userId={teammate.id}
                    currentRole={teammate.role}
                    currentWarehouseId={teammate.warehouseId}
                    outlets={outlets}
                  />
                ) : (
                  <span className="shrink-0 text-right text-muted-foreground">
                    {roleLabel(teammate.role)}
                    {teammate.warehouseId && outletName.get(teammate.warehouseId) && (
                      <span className="block text-xs">{outletName.get(teammate.warehouseId)}</span>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {isClientAdmin && <InviteTeammateForm />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("settingsAuth.profile.title")}</CardTitle>
          <CardDescription>{t("settingsAuth.profile.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {isClientAdmin ? (
            <CompanyProfileForm
              defaultAddress={company.address}
              defaultPhone={company.phone}
              defaultContactEmail={company.contactEmail}
            />
          ) : (
            <div className="flex flex-col gap-1 text-sm">
              <p className="whitespace-pre-line text-foreground">
                {company.address || t("settingsAuth.profile.noAddress")}
              </p>
              {company.phone && <p className="text-muted-foreground">{company.phone}</p>}
              {company.contactEmail && <p className="text-muted-foreground">{company.contactEmail}</p>}
              <p className="mt-2 text-xs text-muted-foreground">{t("settingsAuth.profile.readOnly")}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("settingsAuth.loyalty.title")}</CardTitle>
          <CardDescription>{t("settingsAuth.loyalty.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {isClientAdmin ? (
            <LoyaltySettingsForm
              defaultEnabled={company.loyaltyEnabled}
              defaultEarnRateCents={company.loyaltyEarnRateCents}
              defaultRedeemValueCents={company.loyaltyRedeemValueCents}
            />
          ) : (
            <div className="flex flex-col gap-1 text-sm">
              {company.loyaltyEnabled ? (
                <>
                  <p className="text-foreground">
                    {t("settingsAuth.loyalty.summary", {
                      earn: formatCents(company.loyaltyEarnRateCents),
                      value: formatCents(company.loyaltyRedeemValueCents),
                    })}
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground">{t("settingsAuth.loyalty.disabled")}</p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">{t("settingsAuth.loyalty.readOnly")}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.brandingCard")}</CardTitle>
          <CardDescription>{t("settingsAuth.logo.cardDescription", { company: company.name })}</CardDescription>
        </CardHeader>
        <CardContent>
          {isClientAdmin ? (
            <LogoUploader
              variant="panel"
              currentLogoDataUrl={company.logoDataUrl}
              companyName={company.name}
            />
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
                {company.logoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={company.logoDataUrl}
                    alt={t("settingsAuth.logo.alt", { company: company.name })}
                    className="size-full object-contain p-2"
                  />
                ) : (
                  <ImagePlus className="size-5 text-muted-foreground" aria-hidden />
                )}
              </div>
              <p className="text-xs text-muted-foreground">{t("settings.readOnlyNote")}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("settingsAuth.backup.title")}</CardTitle>
          <CardDescription>
            {t("settingsAuth.backup.description", { company: company.name })}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/api/backup"
              download
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {t("settingsAuth.backup.download")}
            </a>
            <p className="text-xs text-muted-foreground">
              {t("settingsAuth.backup.hint")}
            </p>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
