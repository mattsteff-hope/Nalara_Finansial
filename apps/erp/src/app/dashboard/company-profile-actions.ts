"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { auditLog, companies } from "@nalara/db/schema";
import { requireClientAdmin } from "@nalara/auth";
import { getServerI18n } from "@/lib/lang-server";

export type CompanyProfileActionState = { error?: string; success?: string } | undefined;

const MAX_FIELD_LENGTH = 500;
// Loose on purpose (formal Indonesian addresses run long — kelurahan,
// kecamatan, kabupaten/kota, kode pos on one line) and permissive of the
// "+62" / spaces / parens phone formats people actually type.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Client Admin sets the company's postal address, phone, and a contact
 * email — used on invoice/bill PDFs (task #128) and anywhere else the
 * company's own particulars need to be shown, not just its logo/brand
 * color (branding-actions.ts). Mirrors that action's exact shape:
 * requireClientAdmin -> validate -> partial update -> audit log entry ->
 * revalidate the dashboard layout.
 */
export async function updateCompanyProfileAction(
  _prevState: CompanyProfileActionState,
  formData: FormData,
): Promise<CompanyProfileActionState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  const { t } = await getServerI18n();
  if (!companyId) {
    return { error: t("settingsAuth.error.notLinked") };
  }

  const addressRaw = formData.get("address");
  const phoneRaw = formData.get("phone");
  const contactEmailRaw = formData.get("contactEmail");

  const updates: { address?: string | null; phone?: string | null; contactEmail?: string | null } = {};
  const changedParts: string[] = [];

  if (typeof addressRaw === "string") {
    const address = addressRaw.trim();
    if (address.length > MAX_FIELD_LENGTH) {
      return { error: t("settingsAuth.error.addressTooLong") };
    }
    updates.address = address.length > 0 ? address : null;
    changedParts.push("address");
  }

  if (typeof phoneRaw === "string") {
    const phone = phoneRaw.trim();
    if (phone.length > MAX_FIELD_LENGTH) {
      return { error: t("settingsAuth.error.phoneTooLong") };
    }
    updates.phone = phone.length > 0 ? phone : null;
    changedParts.push("phone");
  }

  if (typeof contactEmailRaw === "string") {
    const contactEmail = contactEmailRaw.trim();
    if (contactEmail.length > 0 && !EMAIL_RE.test(contactEmail)) {
      return { error: t("settingsAuth.error.contactEmailInvalid") };
    }
    updates.contactEmail = contactEmail.length > 0 ? contactEmail : null;
    changedParts.push("contact email");
  }

  if (Object.keys(updates).length === 0) {
    return { error: t("settingsAuth.error.nothingToSave") };
  }

  await db.update(companies).set(updates).where(eq(companies.id, companyId));

  await db.insert(auditLog).values({
    companyId,
    userName: session.user.name ?? session.user.email ?? "Unknown user",
    action: "Company Profile Updated",
    detail: `Updated ${changedParts.join(", ")}.`,
  });

  // The company address/phone/email will feed invoice & bill PDFs
  // (task #128), which live outside /dashboard/settings too.
  revalidatePath("/dashboard", "layout");

  return { success: t("settingsAuth.success.profileSaved") };
}
