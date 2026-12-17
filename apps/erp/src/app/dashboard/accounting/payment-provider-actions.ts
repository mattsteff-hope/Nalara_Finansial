"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { paymentProviderConfigs } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";

export type PaymentProviderConfigFormState = { error?: string; success?: string } | undefined;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

function authErrorMessage(error: unknown, t: (key: string) => string): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("read-only in Accounting")) return t("acctOps.error.readOnly");
  if (message.includes("linked to a company")) return t("settingsAuth.error.notLinked");
  return t("acctOps.error.notAuthorized");
}

async function requireCompanyId() {
  const session = await requireAccountingWrite();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Your account isn't linked to a company.");
  return { session, companyId };
}

function revalidateAccounting() {
  revalidatePath("/dashboard/accounting");
}

export async function savePaymentProviderConfigAction(_prevState: PaymentProviderConfigFormState, formData: FormData): Promise<PaymentProviderConfigFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctOps.payment.error.forbidden", { role: roleLabel(session.user.role) }) };
  }

  const provider = String(formData.get("provider") ?? "mock");
  if (!["mock", "xendit", "midtrans"].includes(provider)) return { error: t("acctOps.payment.error.invalidProvider") };
  const merchantName = String(formData.get("merchantName") ?? "").trim();
  const depositAccountIdRaw = String(formData.get("depositAccountId") ?? "").trim();
  const depositAccountId = depositAccountIdRaw ? Number(depositAccountIdRaw) : null;
  const isActive = formData.get("isActive") === "on";

  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(paymentProviderConfigs).where(eq(paymentProviderConfigs.companyId, companyId)).limit(1);
      if (existing) {
        await tx
          .update(paymentProviderConfigs)
          .set({ provider, merchantName: merchantName || null, depositAccountId, isActive, updatedAt: new Date() })
          .where(eq(paymentProviderConfigs.id, existing.id));
      } else {
        await tx.insert(paymentProviderConfigs).values({ companyId, provider, merchantName: merchantName || null, depositAccountId, isActive });
      }
      await logAudit(tx, { companyId, userName: actorName(session), action: "Payment provider settings updated", detail: `${provider}, ${isActive ? "active" : "inactive"}` });
    });
  } catch {
    return { error: t("acctOps.payment.error.save") };
  }

  revalidateAccounting();
  return { success: t("acctOps.payment.success.saved") };
}
