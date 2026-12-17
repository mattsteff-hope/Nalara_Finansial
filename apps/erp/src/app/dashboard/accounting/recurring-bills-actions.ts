"use server";

import { and, eq, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { billLines, bills, chartOfAccounts, recurringBillLines, recurringBillRuns, recurringBills, vendors } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { DEFAULT_PPN_RATE, postJournalEntry } from "@nalara/accounting-core";
import { parseAmountToCents } from "@nalara/accounting-core";
import { addDays, addInterval, RECURRING_DUE_DAYS } from "@/lib/recurring";
import { getServerI18n } from "@/lib/lang-server";

/**
 * Recurring Bills (Phase 18) — the purchase-side mirror of Recurring
 * Invoices, see recurring-invoices-actions.ts for the full rationale.
 */

export type RecurringBillFormState = { error?: string; success?: string } | undefined;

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

export async function createRecurringBillAction(_prevState: RecurringBillFormState, formData: FormData): Promise<RecurringBillFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  const vendorId = Number(formData.get("vendorId"));
  const templateName = String(formData.get("templateName") ?? "").trim();
  const frequency = String(formData.get("frequency") ?? "");
  const startDate = String(formData.get("startDate") ?? "");
  const endDateRaw = String(formData.get("endDate") ?? "").trim();
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(vendorId)) return { error: t("acctOps.error.chooseVendor") };
  if (!templateName) return { error: t("acctOps.recurring.error.templateName") };
  if (!["Weekly", "Monthly", "Quarterly", "Yearly"].includes(frequency)) return { error: t("acctOps.error.chooseFrequency") };
  if (!startDate) return { error: t("acctOps.recurring.error.startDate") };

  const [vendor] = await db.select().from(vendors).where(and(eq(vendors.id, vendorId), eq(vendors.companyId, companyId))).limit(1);
  if (!vendor) return { error: t("acctOps.error.vendorNotFound") };

  const descriptions = formData.getAll("lineDescription").map(String);
  const quantities = formData.getAll("lineQuantity").map(String);
  const unitPrices = formData.getAll("lineUnitPrice").map(String);
  const expenseAccountIds = formData.getAll("lineExpenseAccountId").map(String);

  const lines: { description: string; quantity: number; unitPriceCents: number; expenseAccountId: number }[] = [];
  for (let i = 0; i < descriptions.length; i++) {
    const description = descriptions[i]?.trim();
    const rawUnitPrice = unitPrices[i];
    if (!description && (!rawUnitPrice || !rawUnitPrice.trim())) continue;
    if (!description) return { error: t("acctOps.recurring.error.lineDescription", { line: i + 1 }) };
    const quantity = Number(quantities[i] ?? "1");
    if (!Number.isInteger(quantity) || quantity <= 0) return { error: t("acctOps.recurring.error.lineQuantity", { line: i + 1 }) };
    const unitPriceCents = parseAmountToCents(rawUnitPrice ?? "");
    if (unitPriceCents === null || unitPriceCents <= 0) return { error: t("acctOps.recurring.error.lineUnitPrice", { line: i + 1 }) };
    const expenseAccountId = Number(expenseAccountIds[i]);
    if (!Number.isInteger(expenseAccountId)) return { error: t("acctOps.recurring.error.lineExpenseAccount", { line: i + 1 }) };
    lines.push({ description, quantity, unitPriceCents, expenseAccountId });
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
        .insert(recurringBills)
        .values({
          companyId,
          vendorId,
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
        .returning({ id: recurringBills.id });

      await tx.insert(recurringBillLines).values(
        lines.map((l, index) => ({
          recurringBillId: template.id,
          description: l.description,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          expenseAccountId: l.expenseAccountId,
          sortOrder: index,
        })),
      );

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Recurring bill template created",
        detail: `${templateName} — ${vendor.name}, ${frequency}, starting ${startDate}.`,
      });
    });
  } catch {
    return { error: t("acctOps.recurring.error.createTemplate") };
  }

  revalidateAccounting();
  return { success: t("acctOps.recurring.success.billSaved") };
}

async function setRecurringBillStatus(companyId: number, session: Awaited<ReturnType<typeof requireSession>>, recurringBillId: number, allowedFrom: string[], newStatus: string) {
  const { t } = await getServerI18n();
  const [template] = await db.select().from(recurringBills).where(and(eq(recurringBills.id, recurringBillId), eq(recurringBills.companyId, companyId))).limit(1);
  if (!template) return { error: t("acctOps.error.templateNotFound") };
  if (!allowedFrom.includes(template.status)) {
    return { error: t("acctOps.recurring.error.alreadyStatus", { status: t(`acctOps.status.${template.status}`).toLowerCase() }) };
  }
  await db.transaction(async (tx) => {
    await tx.update(recurringBills).set({ status: newStatus }).where(eq(recurringBills.id, recurringBillId));
    await logAudit(tx, { companyId, userName: actorName(session), action: `Recurring bill ${newStatus.toLowerCase()}`, detail: template.templateName });
  });
  revalidateAccounting();
  return { success: t("acctOps.recurring.success.status", { status: t(`acctOps.status.${newStatus}`).toLowerCase() }) };
}

export async function pauseRecurringBillAction(_prevState: RecurringBillFormState, formData: FormData): Promise<RecurringBillFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }
  const id = Number(formData.get("recurringBillId"));
  if (!Number.isInteger(id)) return { error: t("settingsAuth.error.invalidRequest") };
  return setRecurringBillStatus(companyId, session, id, ["Active"], "Paused");
}

export async function resumeRecurringBillAction(_prevState: RecurringBillFormState, formData: FormData): Promise<RecurringBillFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }
  const id = Number(formData.get("recurringBillId"));
  if (!Number.isInteger(id)) return { error: t("settingsAuth.error.invalidRequest") };
  return setRecurringBillStatus(companyId, session, id, ["Paused"], "Active");
}

export async function endRecurringBillAction(_prevState: RecurringBillFormState, formData: FormData): Promise<RecurringBillFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }
  const id = Number(formData.get("recurringBillId"));
  if (!Number.isInteger(id)) return { error: t("settingsAuth.error.invalidRequest") };
  return setRecurringBillStatus(companyId, session, id, ["Active", "Paused"], "Ended");
}

export async function generateDueRecurringBillsAction(_prevState: RecurringBillFormState, formData: FormData): Promise<RecurringBillFormState> {
  const { t, tCount, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: authErrorMessage(error, t) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctOps.recurring.error.forbiddenGenerateBills", { role: roleLabel(session.user.role) }) };
  }

  const asOfDate = String(formData.get("asOfDate") ?? "").trim() || new Date().toISOString().slice(0, 10);

  const due = await db
    .select()
    .from(recurringBills)
    .where(and(eq(recurringBills.companyId, companyId), eq(recurringBills.status, "Active"), lte(recurringBills.nextRunDate, asOfDate)));
  if (due.length === 0) return { error: t("acctOps.recurring.error.nothingDue") };

  const apAccount = await findAccountByCode(companyId, "2101");
  if (!apAccount) return { error: t("acctOps.recurring.error.noApAccount") };
  const ppnAccount = due.some((t) => t.includePpn) ? await findAccountByCode(companyId, "1107") : null;
  if (due.some((t) => t.includePpn) && !ppnAccount) {
    return { error: t("acctOps.recurring.error.noVatInAccount") };
  }

  let postedCount = 0;
  try {
    await db.transaction(async (tx) => {
      for (const template of due) {
        const lines = await tx.select().from(recurringBillLines).where(eq(recurringBillLines.recurringBillId, template.id)).orderBy(recurringBillLines.sortOrder);
        if (lines.length === 0) continue;

        const [vendor] = await tx.select().from(vendors).where(eq(vendors.id, template.vendorId)).limit(1);
        if (!vendor) continue;

        const computedLines = lines.map((l) => ({ ...l, amountCents: l.quantity * l.unitPriceCents }));
        const subtotalCents = computedLines.reduce((sum, l) => sum + l.amountCents, 0);
        const ppnCents = template.includePpn ? Math.round(subtotalCents * ((template.ppnRatePercent ?? Math.round(DEFAULT_PPN_RATE * 100)) / 100)) : 0;
        const totalCents = subtotalCents + ppnCents;
        const billDate = template.nextRunDate;
        const dueDate = addDays(billDate, RECURRING_DUE_DAYS);

        const journalLines = [
          ...computedLines.map((l) => ({ coaAccountId: l.expenseAccountId, direction: "debit" as const, amountCents: l.amountCents, memo: l.description })),
          { coaAccountId: apAccount.id, direction: "credit" as const, amountCents: totalCents, memo: `Bill — ${vendor.name}` },
        ];
        if (ppnCents > 0 && ppnAccount) {
          journalLines.unshift({ coaAccountId: ppnAccount.id, direction: "debit" as const, amountCents: ppnCents, memo: "PPN Masukan" });
        }

        const entryId = await postJournalEntry(tx, {
          companyId,
          entryDate: billDate,
          memo: template.memo || `Recurring bill — ${template.templateName}`,
          lines: journalLines,
          source: "manual",
          createdByUserId: session.user.id,
          actorName: actorName(session),
        });

        const [bill] = await tx
          .insert(bills)
          .values({
            companyId,
            vendorId: template.vendorId,
            billNumber: "PENDING",
            billDate,
            dueDate,
            memo: template.memo,
            subtotalCents,
            ppnCents,
            totalCents,
            status: "Unpaid",
            journalEntryId: entryId,
            createdByUserId: session.user.id,
            // Recurring bills don't offer PPh 23 withholding — full total
            // is payable, same as before Phase 20.
            netPayableCents: totalCents,
          })
          .returning({ id: bills.id });
        const billNumber = `BILL-${String(bill.id).padStart(6, "0")}`;
        await tx.update(bills).set({ billNumber }).where(eq(bills.id, bill.id));

        await tx.insert(billLines).values(
          computedLines.map((l, index) => ({
            billId: bill.id,
            description: l.description,
            quantity: l.quantity,
            unitPriceCents: l.unitPriceCents,
            amountCents: l.amountCents,
            expenseAccountId: l.expenseAccountId,
            sortOrder: index,
          })),
        );

        await tx.insert(recurringBillRuns).values({ recurringBillId: template.id, runDate: billDate, billId: bill.id });

        const nextRunDate = addInterval(template.nextRunDate, template.frequency);
        const nowEnded = template.endDate !== null && nextRunDate > template.endDate;
        await tx.update(recurringBills).set({ nextRunDate, status: nowEnded ? "Ended" : "Active" }).where(eq(recurringBills.id, template.id));

        postedCount += 1;
      }

      if (postedCount > 0) {
        await logAudit(tx, {
          companyId,
          userName: actorName(session),
          action: "Recurring bills generated",
          detail: `${postedCount} bill(s) as of ${asOfDate}.`,
        });
      }
    });
  } catch {
    return { error: t("acctOps.recurring.error.generateBills") };
  }

  revalidateAccounting();
  if (postedCount === 0) return { error: t("acctOps.recurring.error.nothingGeneratedBills") };
  return { success: tCount("acctOps.recurring.generatedBills", postedCount) };
}
