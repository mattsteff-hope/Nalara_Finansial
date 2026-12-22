import { eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { companies, users, warehouses } from "@nalara/db/schema";
import { requireSession, ROLES } from "@nalara/auth";
import { DEFAULT_ACCENT_COLOR } from "@/lib/color-utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { LogoUploader } from "@/components/branding/logo-uploader";
import { InviteTeammateForm } from "../invite-form";
import { TeammateRoleForm } from "./teammate-role-form";
import { CompanyProfileForm } from "./company-profile-form";
import { LoyaltySettingsForm } from "./loyalty-settings-form";
import { formatCents } from "@nalara/accounting-core";

/**
 * "Teammates & Settings" (Phase 6 settings + Phase 9 teammates merged
 * into one distinct page): logo upload, brand accent color, and the
 * teammates list + invite form, previously split between this page and
 * the bottom of the /dashboard hub. Alongside the inline click-to-upload
 * logo already in the topbar (see ../topbar.tsx) — the user asked for
 * both.
 */
export default async function SettingsPage() {
  const session = await requireSession();
  const { companyId, role } = session.user;
  const isClientAdmin = role === ROLES.CLIENT_ADMIN;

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
        <p className="text-sm text-muted-foreground">Your account isn&apos;t linked to a company.</p>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col gap-6">
      <div>
        <h1 className="font-heading text-xl font-bold">Teammates &amp; Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage who&apos;s on {company.name}&apos;s account and what they can do in Accounting, plus your logo and
          brand accent color — only Client Admins can invite teammates, change roles, or update branding.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Teammates</CardTitle>
          <CardDescription>Everyone on {company.name}&apos;s account.</CardDescription>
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
                    {teammate.role}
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
          <CardTitle>Company profile</CardTitle>
          <CardDescription>Address, phone, and contact email — shown on invoice &amp; bill PDFs.</CardDescription>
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
              <p className="whitespace-pre-line text-foreground">{company.address || "No address on file yet."}</p>
              {company.phone && <p className="text-muted-foreground">{company.phone}</p>}
              {company.contactEmail && <p className="text-muted-foreground">{company.contactEmail}</p>}
              <p className="mt-2 text-xs text-muted-foreground">Only a Client Admin can update the company profile.</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Loyalty program</CardTitle>
          <CardDescription>Points earned per sale, and their value when redeemed as a discount.</CardDescription>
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
                    1 point per {formatCents(company.loyaltyEarnRateCents)} spent, worth {formatCents(company.loyaltyRedeemValueCents)} per point redeemed.
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground">The loyalty program isn&apos;t enabled for this company.</p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">Only a Client Admin can change loyalty program settings.</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Logo &amp; brand color</CardTitle>
          <CardDescription>{company.name}</CardDescription>
        </CardHeader>
        <CardContent>
          {isClientAdmin ? (
            <LogoUploader
              variant="panel"
              currentLogoDataUrl={company.logoDataUrl}
              currentAccentColor={company.accentColor ?? DEFAULT_ACCENT_COLOR}
              companyName={company.name}
            />
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
                {company.logoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={company.logoDataUrl} alt={`${company.name} logo`} className="size-full object-contain p-2" />
                ) : (
                  <span className="text-2xl" aria-hidden>
                    🏢
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="size-6 rounded-full border border-border"
                    style={{ background: company.accentColor ?? DEFAULT_ACCENT_COLOR }}
                    aria-hidden
                  />
                  <span className="font-mono text-xs text-muted-foreground">
                    {(company.accentColor ?? DEFAULT_ACCENT_COLOR).toUpperCase()}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Only a Client Admin can change the company logo and brand color.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data backup</CardTitle>
          <CardDescription>
            Download a full logical SQL backup of {company.name}: every company table plus its users, in
            restore order. Run it into an empty database (psql/Supabase SQL editor) when you need it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/api/backup"
              download
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Download backup (.sql)
            </a>
            <p className="text-xs text-muted-foreground">
              Generated on demand — keep the file somewhere safe (cloud drive or external disk).
            </p>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
