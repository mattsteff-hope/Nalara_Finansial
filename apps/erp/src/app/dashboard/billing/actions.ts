"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROLES, requireSession } from "@nalara/auth";
import {
  approveManualBillingRequest,
  canUserReviewManualBilling,
  createManualBillingRequest,
  ManualBillingError,
  rejectManualBillingRequest,
  withdrawManualBillingRequest,
} from "@/lib/billing/manual-billing";

function fail(code: string): never {
  redirect(`/dashboard/billing?billingError=${encodeURIComponent(code)}`);
}

function actorOf(session: Awaited<ReturnType<typeof requireSession>>) {
  return {
    userId: session.user.id,
    userName: session.user.name ?? session.user.email ?? "Unknown",
  };
}

async function requireCompanyAdmin() {
  const session = await requireSession();
  const companyId = session.user.companyId;
  if (!companyId) fail("notLinked");
  if (session.user.role !== ROLES.CLIENT_ADMIN) fail("forbidden");
  return { session, companyId };
}

async function requireBillingReviewer() {
  const session = await requireSession();
  if (!(await canUserReviewManualBilling(session.user.id))) fail("forbidden");
  return session;
}

export async function submitManualBillingRequestAction(formData: FormData): Promise<void> {
  const { session, companyId } = await requireCompanyAdmin();
  const planCode = String(formData.get("planCode") ?? "");
  const rawReference = formData.get("paymentReference");
  const paymentReference = typeof rawReference === "string" ? rawReference : null;

  try {
    await createManualBillingRequest({
      companyId,
      planCode,
      actor: actorOf(session),
      paymentReference,
    });
  } catch (error) {
    if (error instanceof ManualBillingError) fail(error.code);
    throw error;
  }
  revalidatePath("/dashboard/billing");
  redirect("/dashboard/billing?billingRequest=submitted");
}

export async function withdrawManualBillingRequestAction(formData: FormData): Promise<void> {
  const { session, companyId } = await requireCompanyAdmin();
  const requestId = Number(formData.get("requestId"));
  if (!Number.isSafeInteger(requestId) || requestId <= 0) fail("not_found");

  try {
    await withdrawManualBillingRequest({
      requestId,
      companyId,
      actor: actorOf(session),
    });
  } catch (error) {
    if (error instanceof ManualBillingError) fail(error.code);
    throw error;
  }
  revalidatePath("/dashboard/billing");
  redirect("/dashboard/billing?billingRequest=withdrawn");
}

export async function approveManualBillingRequestAction(formData: FormData): Promise<void> {
  const session = await requireBillingReviewer();
  const requestId = Number(formData.get("requestId"));
  if (!Number.isSafeInteger(requestId) || requestId <= 0) fail("not_found");
  const rawNote = formData.get("decisionNote");
  const decisionNote = typeof rawNote === "string" ? rawNote : null;

  try {
    await approveManualBillingRequest({
      requestId,
      reviewer: actorOf(session),
      decisionNote,
    });
  } catch (error) {
    if (error instanceof ManualBillingError) fail(error.code);
    throw error;
  }
  revalidatePath("/dashboard/billing");
  redirect("/dashboard/billing?billingReview=approved");
}

export async function rejectManualBillingRequestAction(formData: FormData): Promise<void> {
  const session = await requireBillingReviewer();
  const requestId = Number(formData.get("requestId"));
  if (!Number.isSafeInteger(requestId) || requestId <= 0) fail("not_found");
  const rawNote = formData.get("decisionNote");
  const decisionNote = typeof rawNote === "string" ? rawNote : null;

  try {
    await rejectManualBillingRequest({
      requestId,
      reviewer: actorOf(session),
      decisionNote,
    });
  } catch (error) {
    if (error instanceof ManualBillingError) fail(error.code);
    throw error;
  }
  revalidatePath("/dashboard/billing");
  redirect("/dashboard/billing?billingReview=rejected");
}
