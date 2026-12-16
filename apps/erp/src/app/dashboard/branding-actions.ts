"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { auditLog, companies } from "@nalara/db/schema";
import { requireClientAdmin } from "@nalara/auth";
import { isValidHexColor } from "@/lib/color-utils";

export type BrandingActionState = { error?: string; success?: string } | undefined;

// Generous but bounded: a data URL this size is roughly a ~730KB decoded
// image, plenty for a logo (the client already downsizes to <=256px on
// its longest side before encoding, see logo-uploader.tsx) while keeping
// the companies row small.
const MAX_LOGO_DATA_URL_LENGTH = 1_000_000;

/**
 * Client Admin updates their company's logo and/or brand accent color
 * (Phase 6, "every client can upload their logo and make the dashboard
 * their own"). Called directly from the client after the image has
 * already been resized and dominant-color-sampled in the browser (see
 * logo-uploader.tsx) — this action only validates and persists.
 */
export async function updateCompanyBrandingAction(formData: FormData): Promise<BrandingActionState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  if (!companyId) {
    return { error: "Your account isn't linked to a company." };
  }

  const logoDataUrlRaw = formData.get("logoDataUrl");
  const accentColorRaw = formData.get("accentColor");

  const updates: { logoDataUrl?: string; accentColor?: string } = {};
  const changedParts: string[] = [];

  if (typeof logoDataUrlRaw === "string" && logoDataUrlRaw.length > 0) {
    if (!logoDataUrlRaw.startsWith("data:image/")) {
      return { error: "That doesn't look like an image file." };
    }
    if (logoDataUrlRaw.length > MAX_LOGO_DATA_URL_LENGTH) {
      return { error: "That logo is too large. Try a smaller image (under ~700KB)." };
    }
    updates.logoDataUrl = logoDataUrlRaw;
    changedParts.push("logo");
  }

  if (typeof accentColorRaw === "string" && accentColorRaw.length > 0) {
    if (!isValidHexColor(accentColorRaw)) {
      return { error: "Accent color must be a hex code like #1C2B4A." };
    }
    updates.accentColor = accentColorRaw;
    changedParts.push(`accent color to ${accentColorRaw}`);
  }

  if (Object.keys(updates).length === 0) {
    return { error: "Nothing to save." };
  }

  await db.update(companies).set(updates).where(eq(companies.id, companyId));

  await db.insert(auditLog).values({
    companyId,
    userName: session.user.name ?? session.user.email ?? "Unknown user",
    action: "Company Branding Updated",
    detail: `Updated ${changedParts.join(" and ")}.`,
  });

  // The topbar/logo/accent live in the shared dashboard layout, so every
  // page under it needs to pick up the new branding immediately.
  revalidatePath("/dashboard", "layout");

  return { success: "Branding updated." };
}
