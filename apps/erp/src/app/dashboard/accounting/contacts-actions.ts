"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@nalara/db";
import { customers, vendors } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { getServerI18n } from "@/lib/lang-server";
import { salesAuthErrorKey } from "./auth-error-key";

/**
 * Customers and Vendors (Phase 11: invoicing + AP/AR) — lightweight
 * contact lists an invoice or bill attaches to. Deliberately not a CRM:
 * name/email/phone/notes, deactivate instead of delete (an invoice/bill
 * always points at a real row, never delete financial history).
 */

export type ContactFormState = { error?: string; success?: string; createdCustomerId?: number } | undefined;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

async function requireCompanyId() {
  const session = await requireAccountingWrite();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Your account isn't linked to a company.");
  return { session, companyId };
}

const contactSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(200),
  email: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(50).optional(),
  notes: z.string().trim().max(500).optional(),
});

// Phase 20: only customers carry buyer tax identity (npwp/nik), used to
// pre-populate generated e-Faktur documents.
const customerTaxIdSchema = z.object({
  npwp: z.string().trim().max(30).optional(),
  nik: z.string().trim().max(20).optional(),
});

function revalidateAccounting() {
  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard");
}

// ---------- Customers ----------

export async function createCustomerAction(_prevState: ContactFormState, formData: FormData): Promise<ContactFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const parsed = contactSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") || undefined,
    phone: formData.get("phone") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    const nameTooShort = parsed.error.issues.some((issue) => issue.path[0] === "name" && issue.code === "too_small");
    return { error: t(nameTooShort ? "acctSales.contact.error.nameRequired" : "acctSales.contact.error.invalid") };
  }

  const taxIdParsed = customerTaxIdSchema.safeParse({
    npwp: formData.get("npwp") || undefined,
    nik: formData.get("nik") || undefined,
  });

  let createdCustomerId: number | undefined;
  await db.transaction(async (tx) => {
    const inserted = await tx.insert(customers).values({
      companyId,
      name: parsed.data.name,
      email: parsed.data.email ?? null,
      phone: parsed.data.phone ?? null,
      notes: parsed.data.notes ?? null,
      npwp: taxIdParsed.success ? taxIdParsed.data.npwp ?? null : null,
      nik: taxIdParsed.success ? taxIdParsed.data.nik ?? null : null,
    }).returning({ id: customers.id });
    createdCustomerId = inserted[0]?.id;
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Customer added",
      detail: parsed.data.name,
    });
  });

  revalidateAccounting();
  return { success: t("acctSales.contact.success.customerAdded"), createdCustomerId };
}

export async function toggleCustomerActiveAction(
  _prevState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const customerId = Number(formData.get("customerId"));
  if (!Number.isInteger(customerId)) return { error: t("acctSales.error.invalidRequest") };

  const [customer] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.companyId, companyId)))
    .limit(1);
  if (!customer) return { error: t("acctSales.error.customerNotFound") };

  const nextActive = !customer.isActive;

  await db.transaction(async (tx) => {
    await tx.update(customers).set({ isActive: nextActive }).where(eq(customers.id, customer.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: nextActive ? "Customer reactivated" : "Customer deactivated",
      detail: customer.name,
    });
  });

  revalidateAccounting();
}

// ---------- Vendors ----------

export async function createVendorAction(_prevState: ContactFormState, formData: FormData): Promise<ContactFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const parsed = contactSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") || undefined,
    phone: formData.get("phone") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    const nameTooShort = parsed.error.issues.some((issue) => issue.path[0] === "name" && issue.code === "too_small");
    return { error: t(nameTooShort ? "acctSales.contact.error.nameRequired" : "acctSales.contact.error.invalid") };
  }

  await db.transaction(async (tx) => {
    await tx.insert(vendors).values({
      companyId,
      name: parsed.data.name,
      email: parsed.data.email ?? null,
      phone: parsed.data.phone ?? null,
      notes: parsed.data.notes ?? null,
    });
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Vendor added",
      detail: parsed.data.name,
    });
  });

  revalidateAccounting();
  return { success: t("acctSales.contact.success.vendorAdded") };
}

export async function toggleVendorActiveAction(
  _prevState: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(salesAuthErrorKey(error)) };
  }

  const vendorId = Number(formData.get("vendorId"));
  if (!Number.isInteger(vendorId)) return { error: t("acctSales.error.invalidRequest") };

  const [vendor] = await db
    .select()
    .from(vendors)
    .where(and(eq(vendors.id, vendorId), eq(vendors.companyId, companyId)))
    .limit(1);
  if (!vendor) return { error: t("acctSales.contact.error.vendorNotFound") };

  const nextActive = !vendor.isActive;

  await db.transaction(async (tx) => {
    await tx.update(vendors).set({ isActive: nextActive }).where(eq(vendors.id, vendor.id));
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: nextActive ? "Vendor reactivated" : "Vendor deactivated",
      detail: vendor.name,
    });
  });

  revalidateAccounting();
}
