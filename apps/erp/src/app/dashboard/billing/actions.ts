"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROLES, requireSession } from "@nalara/auth";
import {
  BillingCheckoutError,
  startBillingCheckout,
  type StartedBillingCheckout,
} from "@/lib/billing/checkout";
import { getConfiguredBillingCheckoutProvider } from "@/lib/billing/checkout-provider-config";
import { getErpBaseUrl } from "@/lib/billing/erp-url";
import {
  cancelMockCheckout,
  completeMockCheckout,
  MockCheckoutError,
} from "@/lib/billing/mock-checkout";

function fail(code: string): never {
  redirect(`/dashboard/billing?checkoutError=${encodeURIComponent(code)}`);
}

async function requireCheckoutAdmin() {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) fail("notLinked");
  if (session.user.role !== ROLES.CLIENT_ADMIN) fail("forbidden");
  return { session, companyId };
}

export async function startBillingCheckoutAction(formData: FormData): Promise<void> {
  const { session, companyId } = await requireCheckoutAdmin();
  const provider = getConfiguredBillingCheckoutProvider();
  if (!provider) fail("unavailable");

  const planCode = String(formData.get("planCode") ?? "");
  const base = getErpBaseUrl();
  let started: StartedBillingCheckout;
  try {
    started = await startBillingCheckout({
      companyId,
      planCode,
      createdByUserId: session.user.id,
      provider,
      successUrl: `${base}/dashboard/billing?checkout=success`,
      cancelUrl: `${base}/dashboard/billing?checkout=cancelled`,
    });
  } catch (error) {
    if (error instanceof BillingCheckoutError) {
      console.error(`Billing checkout start failed (${error.code}).`);
      fail(error.code);
    }
    throw error;
  }
  redirect(started.checkoutUrl);
}

async function requireMockCheckout(formData: FormData) {
  const { companyId } = await requireCheckoutAdmin();
  const provider = getConfiguredBillingCheckoutProvider();
  if (!provider || provider.name !== "mock") fail("unavailable");
  const checkoutId = Number(formData.get("checkoutId"));
  if (!Number.isSafeInteger(checkoutId) || checkoutId <= 0) fail("invalid");
  return { companyId, checkoutId };
}

export async function completeMockCheckoutAction(formData: FormData): Promise<void> {
  const { companyId, checkoutId } = await requireMockCheckout(formData);
  try {
    await completeMockCheckout({ checkoutId, companyId });
  } catch (error) {
    if (error instanceof MockCheckoutError) fail(error.code);
    throw error;
  }
  revalidatePath("/dashboard/billing");
  redirect("/dashboard/billing?checkout=success");
}

export async function cancelMockCheckoutAction(formData: FormData): Promise<void> {
  const { companyId, checkoutId } = await requireMockCheckout(formData);
  try {
    await cancelMockCheckout({ checkoutId, companyId });
  } catch (error) {
    if (error instanceof MockCheckoutError) fail(error.code);
    throw error;
  }
  revalidatePath("/dashboard/billing");
  redirect("/dashboard/billing?checkout=cancelled");
}
