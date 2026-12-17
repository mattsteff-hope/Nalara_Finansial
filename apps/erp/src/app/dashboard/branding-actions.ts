"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { auditLog, companies } from "@nalara/db/schema";
import { requireClientAdmin } from "@nalara/auth";
import { getServerI18n } from "@/lib/lang-server";

export type BrandingActionState = { error?: string; success?: string } | undefined;

// Generous but bounded: a data URL this size is roughly a ~730KB decoded
// image, plenty for a logo (the client already downsizes to <=256px on
// its longest side before encoding, see logo-uploader.tsx) while keeping
// the companies row small.
const MAX_LOGO_DATA_URL_LENGTH = 1_000_000;

/**
 * Client Admin updates their company's logo. The palette itself is fixed
 * by Brand Book Vol. 02 Option 24 — a company keeps its identity through
 * its name and logo, never by recolouring primary buttons or navigation.
 * Called directly from the client after the image has already been
 * resized in the browser (see logo-uploader.tsx); this action validates
 * and persists.
 */
export async function updateCompanyBrandingAction(formData: FormData): Promise<BrandingActionState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  const { t } = await getServerI18n();
  if (!companyId) {
    return { error: t("settingsAuth.error.notLinked") };
  }

  const logoDataUrlRaw = formData.get("logoDataUrl");

  const updates: { logoDataUrl?: string } = {};
  const changedParts: string[] = [];

  if (typeof logoDataUrlRaw === "string" && logoDataUrlRaw.length > 0) {
    if (!logoDataUrlRaw.startsWith("data:image/")) {
      return { error: t("settingsAuth.error.invalidImage") };
    }
    if (logoDataUrlRaw.length > MAX_LOGO_DATA_URL_LENGTH) {
      return { error: t("settingsAuth.error.logoTooLarge") };
    }
    updates.logoDataUrl = logoDataUrlRaw;
    changedParts.push("logo");
  }

  if (Object.keys(updates).length === 0) {
    return { error: t("settingsAuth.error.nothingToSave") };
  }

  await db.update(companies).set(updates).where(eq(companies.id, companyId));

  await db.insert(auditLog).values({
    companyId,
    userName: session.user.name ?? session.user.email ?? "Unknown user",
    action: "Company Branding Updated",
    detail: `Updated ${changedParts.join(" and ")}.`,
  });

  // The sidebar/logo live in the shared dashboard layout, so every
  // page under it needs to pick up the new branding immediately.
  revalidatePath("/dashboard", "layout");

  return { success: t("settingsAuth.success.brandingSaved") };
}
