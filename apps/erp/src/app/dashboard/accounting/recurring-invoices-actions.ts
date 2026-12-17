"use server";

import { and, eq, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { chartOfAccounts, customers, invoiceLines, invoices, recurringInvoiceLines, recurringInvoiceRuns, recurringInvoices } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { DEFAULT_PPN_RATE, postJournalEntry } from "@nalara/accounting-core";
import { parseAmountToCents } from "@nalara/accounting-core";
import { addDays, addInterval, RECURRING_DUE_DAYS } from "@/lib/recurring";
import { getServerI18n } from "@/lib/lang-server";

/**
 * Recurring Invoices (Phase 17). A saved template + schedule — creating
 * one posts nothing. "Generate due now" finds every Active template whose
 * nextRunDate is on or before the chosen as-of date and posts one real
 * invoice per template (same Dr AR / Cr revenue+VAT posting a manual
 * invoice would make), using the template's nextRunDate as that invoice's
 * issue date, then advances nextRunDate by one interval — click again to
 * catch up further overdue periods. No background job runs this
 * automatically; see recurring.ts for the scoping notes (IDR-only, no
 * inventory items, fixed 14-day due term).
 */

export type RecurringInvoiceFormState = { error?: string; success?: string } | undefined;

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
  revalidatePath("/dashboard");
}

async function findAccountByCode(companyId: number, code: string): Promise<typeof chartOfAccounts.$inferSelect | null> {
  const [account] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, code)))
    .limit(1);
  return account ?? null;
}

export async function createRecurringInvoiceAction(
  _prevState: RecurringInvoiceFormState,
  formData: FormData,
): Promise<RecurringInvoiceFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const customerId = Number(formData.get("customerId"));
  const templateName = String(formData.get("templateName") ?? "").trim();
  const frequency = String(formData.get("frequency") ?? "");
  const startDate = String(formData.get("startDate") ?? "");
  const endDateRaw = String(formData.get("endDate") ?? "").trim();
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(customerId)) return { error: t("acctOps.error.chooseCustomer") };
  if (!templateName) return { error: t("acctOps.recurring.error.templateName") };
  if (!["Weekly", "Monthly", "Quarterly", "Yearly"].includes(frequency)) return { error: t("acctOps.error.chooseFrequency") };
  if (!startDate) return { error: t("acctOps.recurring.error.startDate") };

  const [customer] = await db.select().from(customers).where(and(eq(customers.id, customerId), eq(customers.companyId, companyId))).limit(1);
  if (!customer) return { error: t("acctOps.error.customerNotFound") };

  const descriptions = formData.getAll("lineDescription").map(String);
  const quantities = formData.getAll("lineQuantity").map(String);
  const unitPrices = formData.getAll("lineUnitPrice").map(String);
  const revenueAccountIds = formData.getAll("lineRevenueAccountId").map(String);

  const lines: { description: string; quantity: number; unitPriceCents: number; revenueAccountId: number }[] = [];
  for (let i = 0; i < descriptions.length; i++) {
    const description = descriptions[i]?.trim();
    const rawUnitPrice = unitPrices[i];
    if (!description && (!rawUnitPrice || !rawUnitPrice.trim())) continue;
    if (!description) return { error: t("acctOps.recurring.error.lineDescription", { line: i + 1 }) };
    const quantity = Number(quantities[i] ?? "1");
    if (!Number.isInteger(quantity) || quantity <= 0) return { error: t("acctOps.recurring.error.lineQuantity", { line: i + 1 }) };
    const unitPriceCents = parseAmountToCents(rawUnitPrice ?? "");
    if (unitPriceCents === null || unitPriceCents <= 0) return { error: t("acctOps.recurring.error.lineUnitPrice", { line: i + 1 }) };
    const revenueAccountId = Number(revenueAccountIds[i]);
    if (!Number.isInteger(revenueAccountId)) return { error: t("acctOps.recurring.error.lineRevenueAccount", { line: i + 1 }) };
    lines.push({ description, quantity, unitPriceCents, revenueAccountId });
  }
  if (lines.length === 0) return { error: t("acctOps.recurring.error.noLines") };

  const includePpn = formData.get("includePpn") === "on";
  let ppnRatePercent: number | null = null;
  if (includePpn) {
    const ratePercent = Number(String(formData.get("ppnRatePercent") ?? ""));
    ppnRatePercent = Number.isFinite(ratePercent) && ratePercent > 0 ? ratePercent : Math.round(DEFAULT_PPN_RATE * 100);
  }

  try {
    await db.transaction(async (tx) => {
      const [template] = await tx
        .insert(recurringInvoices)
        .values({
          companyId,
          customerId,
          templateName,
          frequency,
          startDate,
          nextRunDate: startDate,
          endDate: endDateRaw || null,
          includePpn,
          ppnRatePercent,
          memo: memo || null,
          status: "Active",
          createdByUserId: session.user.id,
        })
        .returning({ id: recurringInvoices.id });

      await tx.insert(recurringInvoiceLines).values(
        lines.map((l, index) => ({
          recurringInvoiceId: template.id,
          description: l.description,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          revenueAccountId: l.revenueAccountId,
          sortOrder: index,
        })),
      );

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Recurring invoice template created",
        detail: `${templateName} — ${customer.name}, ${frequency}, starting ${startDate}.`,
      });
    });
  } catch {
    return { error: t("acctOps.recurring.error.createTemplate") };
  }

  revalidateAccounting();
  return { success: t("acctOps.recurring.success.invoiceSaved") };
}

async function setRecurringInvoiceStatus(companyId: number, session: Awaited<ReturnType<typeof requireSession>>, recurringInvoiceId: number, allowedFrom: string[], newStatus: string) {
  const { t } = await getServerI18n();
  const [template] = await db.select().from(recurringInvoices).where(and(eq(recurringInvoices.id, recurringInvoiceId), eq(recurringInvoices.companyId, companyId))).limit(1);
  if (!template) return { error: t("acctOps.error.templateNotFound") };
  if (!allowedFrom.includes(template.status)) {
    return { error: t("acctOps.recurring.error.alreadyStatus", { status: t(`acctOps.status.${template.status}`).toLowerCase() }) };
  }
  await db.transaction(async (tx) => {
    await tx.update(recurringInvoices).set({ status: newStatus }).where(eq(recurringInvoices.id, recurringInvoiceId));
    await logAudit(tx, { companyId, userName: actorName(session), action: `Recurring invoice ${newStatus.toLowerCase()}`, detail: template.templateName });
  });
  revalidateAccounting();
  return { success: t("acctOps.recurring.success.status", { status: t(`acctOps.status.${newStatus}`).toLowerCase() }) };
}

export async function pauseRecurringInvoiceAction(_prevState: RecurringInvoiceFormState, formData: FormData): Promise<RecurringInvoiceFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }
  const id = Number(formData.get("recurringInvoiceId"));
  if (!Number.isInteger(id)) return { error: t("settingsAuth.error.invalidRequest") };
  return setRecurringInvoiceStatus(companyId, session, id, ["Active"], "Paused");
}

export async function resumeRecurringInvoiceAction(_prevState: RecurringInvoiceFormState, formData: FormData): Promise<RecurringInvoiceFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }
  const id = Number(formData.get("recurringInvoiceId"));
  if (!Number.isInteger(id)) return { error: t("settingsAuth.error.invalidRequest") };
  return setRecurringInvoiceStatus(companyId, session, id, ["Paused"], "Active");
}

export async function endRecurringInvoiceAction(_prevState: RecurringInvoiceFormState, formData: FormData): Promise<RecurringInvoiceFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }
  const id = Number(formData.get("recurringInvoiceId"));
  if (!Number.isInteger(id)) return { error: t("settingsAuth.error.invalidRequest") };
  return setRecurringInvoiceStatus(companyId, session, id, ["Active", "Paused"], "Ended");
}

export async function generateDueRecurringInvoicesAction(
  _prevState: RecurringInvoiceFormState,
  formData: FormData,
): Promise<RecurringInvoiceFormState> {
  const { t, tCount, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctOps.recurring.error.forbiddenGenerateInvoices", { role: roleLabel(session.user.role) }) };
  }

  const asOfDate = String(formData.get("asOfDate") ?? "").trim() || new Date().toISOString().slice(0, 10);

  const due = await db
    .select()
    .from(recurringInvoices)
    .where(and(eq(recurringInvoices.companyId, companyId), eq(recurringInvoices.status, "Active"), lte(recurringInvoices.nextRunDate, asOfDate)));
  if (due.length === 0) return { error: t("acctOps.recurring.error.nothingDue") };

  const arAccount = await findAccountByCode(companyId, "1103");
  if (!arAccount) return { error: t("acctOps.recurring.error.noArAccount") };
  const ppnAccount = due.some((t) => t.includePpn) ? await findAccountByCode(companyId, "2103") : null;
  if (due.some((t) => t.includePpn) && !ppnAccount) {
    return { error: t("acctOps.recurring.error.noVatOutAccount") };
  }

  let postedCount = 0;
  try {
    await db.transaction(async (tx) => {
      for (const template of due) {
        const lines = await tx.select().from(recurringInvoiceLines).where(eq(recurringInvoiceLines.recurringInvoiceId, template.id)).orderBy(recurringInvoiceLines.sortOrder);
        if (lines.length === 0) continue;

        const [customer] = await tx.select().from(customers).where(eq(customers.id, template.customerId)).limit(1);
        if (!customer) continue;

        const computedLines = lines.map((l) => ({ ...l, amountCents: l.quantity * l.unitPriceCents }));
        const subtotalCents = computedLines.reduce((sum, l) => sum + l.amountCents, 0);
        const ppnCents = template.includePpn ? Math.round(subtotalCents * ((template.ppnRatePercent ?? Math.round(DEFAULT_PPN_RATE * 100)) / 100)) : 0;
        const totalCents = subtotalCents + ppnCents;
        const issueDate = template.nextRunDate;
        const dueDate = addDays(issueDate, RECURRING_DUE_DAYS);

        const journalLines = [
          { coaAccountId: arAccount.id, direction: "debit" as const, amountCents: totalCents, memo: `Invoice — ${customer.name}` },
          ...computedLines.map((l) => ({ coaAccountId: l.revenueAccountId, direction: "credit" as const, amountCents: l.amountCents, memo: l.description })),
        ];
        if (ppnCents > 0 && ppnAccount) {
          journalLines.push({ coaAccountId: ppnAccount.id, direction: "credit" as const, amountCents: ppnCents, memo: "PPN Keluaran" });
        }

        const entryId = await postJournalEntry(tx, {
          companyId,
          entryDate: issueDate,
          memo: template.memo || `Recurring invoice — ${template.templateName}`,
          lines: journalLines,
          source: "manual",
          createdByUserId: session.user.id,
          actorName: actorName(session),
        });

        const [invoice] = await tx
          .insert(invoices)
          .values({
            companyId,
            customerId: template.customerId,
            invoiceNumber: "PENDING",
            issueDate,
            dueDate,
            memo: template.memo,
            subtotalCents,
            ppnCents,
            totalCents,
            status: "Unpaid",
            journalEntryId: entryId,
            createdByUserId: session.user.id,
          })
          .returning({ id: invoices.id });
        const invoiceNumber = `INV-${String(invoice.id).padStart(6, "0")}`;
        await tx.update(invoices).set({ invoiceNumber }).where(eq(invoices.id, invoice.id));

        await tx.insert(invoiceLines).values(
          computedLines.map((l, index) => ({
            invoiceId: invoice.id,
            description: l.description,
            quantity: l.quantity,
            unitPriceCents: l.unitPriceCents,
            amountCents: l.amountCents,
            revenueAccountId: l.revenueAccountId,
            sortOrder: index,
          })),
        );

        await tx.insert(recurringInvoiceRuns).values({ recurringInvoiceId: template.id, runDate: issueDate, invoiceId: invoice.id });

        const nextRunDate = addInterval(template.nextRunDate, template.frequency);
        const nowEnded = template.endDate !== null && nextRunDate > template.endDate;
        await tx.update(recurringInvoices).set({ nextRunDate, status: nowEnded ? "Ended" : "Active" }).where(eq(recurringInvoices.id, template.id));

        postedCount += 1;
      }

      if (postedCount > 0) {
        await logAudit(tx, {
          companyId,
          userName: actorName(session),
          action: "Recurring invoices generated",
          detail: `${postedCount} invoice(s) as of ${asOfDate}.`,
        });
      }
    });
  } catch {
    return { error: t("acctOps.recurring.error.generateInvoices") };
  }

  revalidateAccounting();
  if (postedCount === 0) return { error: t("acctOps.recurring.error.nothingGeneratedInvoices") };
  return { success: tCount("acctOps.recurring.generatedInvoices", postedCount) };
}
