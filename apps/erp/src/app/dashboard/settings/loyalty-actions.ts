"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { auditLog, companies } from "@nalara/db/schema";
import { requireClientAdmin } from "@nalara/auth";
import { parseAmountToCents } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";

export type LoyaltySettingsActionState = { error?: string; success?: string } | undefined;

/**
 * Client Admin turns the loyalty program on/off and sets its two rates
 * (Phase 27) — mirrors updateCompanyProfileAction's exact shape:
 * requireClientAdmin -> validate -> update -> audit log entry ->
 * revalidate. Off by default company-wide; a company opts in here and
 * sets its own rates, there is no platform default rate. The rate
 * inputs are plain Rupiah amounts (e.g. "10000"), parsed with the same
 * parseAmountToCents used by every other money field in this app, into
 * the "cents" unit companies.loyaltyEarnRateCents/loyaltyRedeemValueCents
 * are stored in.
 */
export async function updateLoyaltySettingsAction(
  _prevState: LoyaltySettingsActionState,
  formData: FormData,
): Promise<LoyaltySettingsActionState> {
  const session = await requireClientAdmin();
  const companyId = session.user.companyId;
  const { t } = await getServerI18n();
  if (!companyId) {
    return { error: t("settingsAuth.error.notLinked") };
  }

  const enabled = formData.get("loyaltyEnabled") === "on";
  const earnRateInput = String(formData.get("earnRate") ?? "").trim();
  const redeemValueInput = String(formData.get("redeemValue") ?? "").trim();

  const earnRateCents = earnRateInput ? parseAmountToCents(earnRateInput) : 0;
  const redeemValueCents = redeemValueInput ? parseAmountToCents(redeemValueInput) : 0;

  if (earnRateCents === null) return { error: t("settingsAuth.error.invalidEarnRate") };
  if (redeemValueCents === null) return { error: t("settingsAuth.error.invalidRedeemValue") };
  if (earnRateCents < 0 || redeemValueCents < 0) return { error: t("settingsAuth.error.negativeAmount") };
  if (enabled && (earnRateCents === 0 || redeemValueCents === 0)) {
    return { error: t("settingsAuth.error.ratesRequired") };
  }

  await db
    .update(companies)
    .set({ loyaltyEnabled: enabled, loyaltyEarnRateCents: earnRateCents, loyaltyRedeemValueCents: redeemValueCents })
    .where(eq(companies.id, companyId));

  await db.insert(auditLog).values({
    companyId,
    userName: session.user.name ?? session.user.email ?? "Unknown user",
    action: "Loyalty Program Settings Updated",
    detail: `Loyalty ${enabled ? "enabled" : "disabled"}, earn rate ${earnRateCents} cents/point, redeem value ${redeemValueCents} cents/point.`,
  });

  // The POS terminal and settle-tab forms read these settings on every
  // load (see apps/pos/src/app/page.tsx and floor/[orderId]/page.tsx).
  revalidatePath("/dashboard", "layout");

  return { success: t("settingsAuth.success.loyaltySaved") };
}
