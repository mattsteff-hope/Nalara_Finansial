"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { billLines, billPayments, bills, chartOfAccounts, inventoryItems, vendors } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { DEFAULT_PPN_RATE, postJournalEntry, voidJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { convertForeignCentsToIdrCents, getEffectiveExchangeRate, isForeignCurrency } from "@/lib/exchange-rates";
import { applyStockMovement } from "./inventory-actions";

/**
 * Bills (Accounts Payable, Phase 11) — the mirror image of invoices
 * (src/app/dashboard/accounting/invoices-actions.ts): entering a bill
 * posts Dr one line per bill line's expense account / Dr VAT Input if
 * PPN applies / Cr Accounts Payable (the total). Each payment made posts
 * Dr Accounts Payable / Cr the paid-from account, partial payments
 * supported the same way invoice payments are.
 */

export type BillFormState = { error?: string; success?: string } | undefined;

function actorName(session: Awaited<ReturnType<typeof requireSession>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

async function requireCompanyId() {
  const session = await requireAccountingWrite();
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Your account isn't linked to a company.");
  return { session, companyId };
}

function revalidateAccounting() {
  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard/annual-budget");
  revalidatePath("/dashboard/company-wide");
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

export async function createBillAction(_prevState: BillFormState, formData: FormData): Promise<BillFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const vendorId = Number(formData.get("vendorId"));
  const billDate = String(formData.get("billDate") ?? "");
  const dueDate = String(formData.get("dueDate") ?? "");
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(vendorId)) return { error: "Choose a vendor." };
  if (!billDate) return { error: "Bill date is required." };
  if (!dueDate) return { error: "Due date is required." };

  const [vendor] = await db
    .select()
    .from(vendors)
    .where(and(eq(vendors.id, vendorId), eq(vendors.companyId, companyId)))
    .limit(1);
  if (!vendor) return { error: "Vendor not found." };

  const descriptions = formData.getAll("lineDescription").map(String);
  const quantities = formData.getAll("lineQuantity").map(String);
  const unitPrices = formData.getAll("lineUnitPrice").map(String);
  const expenseAccountIds = formData.getAll("lineExpenseAccountId").map(String);
  // Phase 12 (Inventory): optional per line. When present the line
  // receives that quantity of stock (Dr the item's Inventory account
  // instead of an expense account) and blends the cost into the item's
  // moving average — see the block after billLines are inserted below.
  const itemIdsRaw = formData.getAll("lineItemId").map(String);
  const warehouseIdsRaw = formData.getAll("lineWarehouseId").map(String);

  const lines: {
    description: string;
    quantity: number;
    unitPriceCents: number;
    amountCents: number;
    expenseAccountId: number | null;
    itemId: number | null;
    warehouseId: number | null;
  }[] = [];
  for (let i = 0; i < descriptions.length; i++) {
    const description = descriptions[i]?.trim();
    const rawUnitPrice = unitPrices[i];
    if (!description && (!rawUnitPrice || !rawUnitPrice.trim())) continue;

    if (!description) return { error: `Line ${i + 1}: enter a description.` };

    const quantity = Number(quantities[i] ?? "1");
    if (!Number.isInteger(quantity) || quantity <= 0) return { error: `Line ${i + 1}: enter a valid quantity.` };

    const unitPriceCents = parseAmountToCents(rawUnitPrice ?? "");
    if (unitPriceCents === null || unitPriceCents <= 0) return { error: `Line ${i + 1}: enter a valid unit price.` };

    let itemId: number | null = null;
    let warehouseId: number | null = null;
    const rawItemId = itemIdsRaw[i];
    if (rawItemId && rawItemId.trim()) {
      itemId = Number(rawItemId);
      if (!Number.isInteger(itemId)) return { error: `Line ${i + 1}: invalid inventory item.` };
      warehouseId = Number(warehouseIdsRaw[i]);
      if (!Number.isInteger(warehouseId)) return { error: `Line ${i + 1}: choose a warehouse to receive this item into.` };
    }

    let expenseAccountId: number | null = null;
    if (itemId === null) {
      expenseAccountId = Number(expenseAccountIds[i]);
      if (!Number.isInteger(expenseAccountId)) return { error: `Line ${i + 1}: choose an expense account.` };
    }

    lines.push({ description, quantity, unitPriceCents, amountCents: quantity * unitPriceCents, expenseAccountId, itemId, warehouseId });
  }
  if (lines.length === 0) return { error: "Add at least one line item." };

  const itemIdsToFetch = [...new Set(lines.filter((l) => l.itemId !== null).map((l) => l.itemId as number))];
  const itemRows = itemIdsToFetch.length
    ? await db.select().from(inventoryItems).where(and(eq(inventoryItems.companyId, companyId), inArray(inventoryItems.id, itemIdsToFetch)))
    : [];
  const itemById = new Map(itemRows.map((it) => [it.id, it]));
  for (const l of lines) {
    if (l.itemId !== null && !itemById.has(l.itemId)) return { error: "One of the selected inventory items wasn't found." };
  }

  // Phase 15 (Multi-currency): line unit prices above were entered in
  // whatever currency was chosen. If foreign, capture the face-value
  // foreign subtotal now, then convert every line's unitPriceCents/
  // amountCents to IDR in place — everything below (subtotal, PPN,
  // journal lines, and applyStockMovement's unitCostCents for item lines)
  // already treats those fields as IDR and needs no further changes.
  const currency = String(formData.get("currency") ?? "IDR").trim() || "IDR";
  let exchangeRateMicros = 1_000_000;
  let foreignSubtotalCents: number | null = null;
  if (currency !== "IDR") {
    if (!isForeignCurrency(currency)) return { error: "Unsupported currency." };
    const rateDateInput = String(formData.get("rateDate") ?? "").trim() || billDate;
    const rate = await getEffectiveExchangeRate(db, { companyId, currency, onOrBeforeDate: rateDateInput });
    if (!rate) {
      return { error: `No exchange rate on file for ${currency} on or before ${rateDateInput} — add one on the Exchange Rates tab first.` };
    }
    exchangeRateMicros = rate.rateToIdrMicros;
    foreignSubtotalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);
    for (const l of lines) {
      l.unitPriceCents = convertForeignCentsToIdrCents(l.unitPriceCents, exchangeRateMicros);
      l.amountCents = l.quantity * l.unitPriceCents;
    }
  }

  const subtotalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);

  const includePpn = formData.get("includePpn") === "on";
  let ppnCents = 0;
  let ppnAccount: Awaited<ReturnType<typeof findAccountByCode>> = null;
  let ppnRateUsed = 0;
  if (includePpn) {
    ppnAccount = await findAccountByCode(companyId, "1107");
    if (!ppnAccount) return { error: 'No "VAT Input (PPN Masukan)" account found on your Chart of Accounts (code 1107).' };
    const ratePercent = Number(String(formData.get("ppnRatePercent") ?? ""));
    ppnRateUsed = Number.isFinite(ratePercent) && ratePercent > 0 ? ratePercent / 100 : DEFAULT_PPN_RATE;
    ppnCents = Math.round(subtotalCents * ppnRateUsed);
  }
  const totalCents = subtotalCents + ppnCents;

  const foreignPpnCents = foreignSubtotalCents !== null && includePpn ? Math.round(foreignSubtotalCents * ppnRateUsed) : foreignSubtotalCents !== null ? 0 : null;
  const foreignTotalCents = foreignSubtotalCents !== null ? foreignSubtotalCents + (foreignPpnCents ?? 0) : null;

  const apAccount = await findAccountByCode(companyId, "2101");
  if (!apAccount) return { error: 'No "Accounts Payable" account found on your Chart of Accounts (code 2101).' };

  // Phase 20 (PPh 23 withholding): when the vendor's services are subject
  // to Art. 23, the company withholds pph23RateBps of the subtotal
  // instead of paying it out — the vendor only receives netPayableCents,
  // and the withheld amount is credited straight to Income Tax Payable —
  // Art. 23 (2105) rather than passing through Accounts Payable.
  const pph23Applicable = formData.get("pph23Applicable") === "on";
  let pph23RateBps = 200; // 2%
  let pph23Cents = 0;
  let pph23Account: Awaited<ReturnType<typeof findAccountByCode>> = null;
  if (pph23Applicable) {
    // Form field is a whole percent (e.g. "2" for 2%) — convert to basis
    // points for storage, same convention as PPN's ratePercent above.
    const rawRatePercent = Number(String(formData.get("pph23RateBps") ?? ""));
    pph23RateBps = Number.isFinite(rawRatePercent) && rawRatePercent > 0 ? Math.round(rawRatePercent * 100) : 200;
    pph23Cents = Math.round((subtotalCents * pph23RateBps) / 10000);
    pph23Account = await findAccountByCode(companyId, "2105");
    if (!pph23Account) return { error: 'No "Income Tax Payable — Art. 23" account found on your Chart of Accounts (code 2105).' };
  }
  const netPayableCents = totalCents - pph23Cents;

  const journalLines = [
    ...lines.map((l) => ({
      coaAccountId: l.itemId !== null ? (itemById.get(l.itemId)?.inventoryAccountId as number) : (l.expenseAccountId as number),
      direction: "debit" as const,
      amountCents: l.amountCents,
      memo: l.description,
    })),
    { coaAccountId: apAccount.id, direction: "credit" as const, amountCents: netPayableCents, memo: `Bill — ${vendor.name}` },
  ];
  if (ppnCents > 0 && ppnAccount) {
    journalLines.unshift({ coaAccountId: ppnAccount.id, direction: "debit" as const, amountCents: ppnCents, memo: "PPN Masukan" });
  }
  if (pph23Cents > 0 && pph23Account) {
    journalLines.push({ coaAccountId: pph23Account.id, direction: "credit" as const, amountCents: pph23Cents, memo: "PPh 23 withheld" });
  }

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: billDate,
        memo: memo || `Bill from ${vendor.name}`,
        lines: journalLines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      const [bill] = await tx
        .insert(bills)
        .values({
          companyId,
          vendorId,
          billNumber: "PENDING",
          billDate,
          dueDate,
          memo: memo || null,
          subtotalCents,
          ppnCents,
          totalCents,
          status: "Unpaid",
          journalEntryId: entryId,
          createdByUserId: session.user.id,
          currency,
          exchangeRateMicros,
          foreignSubtotalCents,
          foreignPpnCents,
          foreignTotalCents,
          pph23Applicable,
          pph23RateBps,
          pph23Cents,
          netPayableCents,
        })
        .returning({ id: bills.id });

      const billNumber = `BILL-${String(bill.id).padStart(6, "0")}`;
      await tx.update(bills).set({ billNumber }).where(eq(bills.id, bill.id));

      await tx.insert(billLines).values(
        lines.map((l, index) => ({
          billId: bill.id,
          description: l.description,
          quantity: l.quantity,
          unitPriceCents: l.unitPriceCents,
          amountCents: l.amountCents,
          expenseAccountId: l.expenseAccountId,
          sortOrder: index,
          itemId: l.itemId,
          warehouseId: l.warehouseId,
        })),
      );

      // Phase 12 (Inventory): each item line receives that quantity of
      // stock into its chosen warehouse at this line's unit price,
      // blending into the item's moving-average cost. No separate entry
      // needed — the Dr Inventory / Cr Accounts Payable posting above
      // already is the receipt.
      for (const l of lines) {
        if (l.itemId === null || l.warehouseId === null) continue;
        const item = itemById.get(l.itemId);
        if (!item) throw new Error("Inventory item not found.");
        await applyStockMovement(tx, {
          companyId,
          itemId: l.itemId,
          warehouseId: l.warehouseId,
          quantity: l.quantity,
          unitCostCents: l.unitPriceCents,
          movementType: "Receipt",
          referenceType: "bill",
          referenceId: bill.id,
          journalEntryId: entryId,
          memo: `${billNumber} — ${item.sku}`,
          createdByUserId: session.user.id,
        });
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Bill entered",
        detail: `${billNumber} from ${vendor.name}, ${formatCents(totalCents)}, due ${dueDate}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create this bill." };
  }

  revalidateAccounting();
  return { success: "Bill entered." };
}

export async function recordBillPaymentAction(_prevState: BillFormState, formData: FormData): Promise<BillFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const billId = Number(formData.get("billId"));
  const paymentDate = String(formData.get("paymentDate") ?? "");
  const paidFromAccountId = Number(formData.get("paidFromAccountId"));
  if (!Number.isInteger(billId)) return { error: "Invalid request." };
  if (!paymentDate) return { error: "Payment date is required." };
  if (!Number.isInteger(paidFromAccountId)) return { error: "Choose which account this was paid from." };

  const amountCents = parseAmountToCents(String(formData.get("amount") ?? ""));
  if (amountCents === null || amountCents <= 0) return { error: "Enter a valid, positive amount." };

  const [bill] = await db
    .select()
    .from(bills)
    .where(and(eq(bills.id, billId), eq(bills.companyId, companyId)))
    .limit(1);
  if (!bill) return { error: "Bill not found." };
  if (bill.status === "Voided") return { error: "This bill was voided." };
  if (bill.status === "Paid") return { error: "This bill is already fully paid." };

  const [{ paidSoFar }] = await db
    .select({ paidSoFar: sql<string>`COALESCE(SUM(${billPayments.amountCents}), 0)` })
    .from(billPayments)
    .where(eq(billPayments.billId, billId));
  // Phase 20: remaining balance is against netPayableCents (totalCents
  // minus any PPh 23 withheld), not the invoice's face-value totalCents —
  // the withheld portion was never going to be paid to the vendor.
  const remainingCents = bill.netPayableCents - Number(paidSoFar);
  if (amountCents > remainingCents) {
    return { error: `That's more than the remaining balance of ${formatCents(remainingCents)}.` };
  }

  const [paidFromAccount] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.id, paidFromAccountId), eq(chartOfAccounts.companyId, companyId)))
    .limit(1);
  if (!paidFromAccount) return { error: "Paid-from account not found." };

  const [apAccount] = await db
    .select()
    .from(chartOfAccounts)
    .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, "2101")))
    .limit(1);
  if (!apAccount) return { error: 'No "Accounts Payable" account found (code 2101).' };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: paymentDate,
        memo: `Bill payment — ${bill.billNumber}`,
        lines: [
          { coaAccountId: apAccount.id, direction: "debit", amountCents },
          { coaAccountId: paidFromAccount.id, direction: "credit", amountCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      await tx.insert(billPayments).values({
        billId,
        paymentDate,
        amountCents,
        paidFromAccountId,
        journalEntryId: entryId,
        createdByUserId: session.user.id,
      });

      const newPaidTotal = Number(paidSoFar) + amountCents;
      const newStatus = newPaidTotal >= bill.netPayableCents ? "Paid" : "PartiallyPaid";
      await tx.update(bills).set({ status: newStatus }).where(eq(bills.id, billId));

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Bill payment recorded",
        detail: `${bill.billNumber}: ${formatCents(amountCents)} paid, now ${newStatus}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not record this payment." };
  }

  revalidateAccounting();
  return { success: "Payment recorded." };
}

export async function voidBillAction(_prevState: BillFormState, formData: FormData): Promise<BillFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: voiding a bill requires the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const billId = Number(formData.get("billId"));
  if (!Number.isInteger(billId)) return { error: "Invalid request." };

  const [bill] = await db
    .select()
    .from(bills)
    .where(and(eq(bills.id, billId), eq(bills.companyId, companyId)))
    .limit(1);
  if (!bill) return { error: "Bill not found." };
  if (bill.status === "Voided") return { error: "This bill is already voided." };

  const [{ paymentCount }] = await db
    .select({ paymentCount: sql<string>`COUNT(*)` })
    .from(billPayments)
    .where(eq(billPayments.billId, billId));
  if (Number(paymentCount) > 0) {
    return { error: "This bill has payments recorded — void those first." };
  }

  try {
    await db.transaction(async (tx) => {
      await voidJournalEntry(tx, {
        entryId: bill.journalEntryId,
        companyId,
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });
      await tx.update(bills).set({ status: "Voided" }).where(eq(bills.id, billId));
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Bill voided",
        detail: bill.billNumber,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not void this bill." };
  }

  revalidateAccounting();
  return { success: "Bill voided." };
}

/**
 * Batch Bill Payments (Phase 18) — pay several bills in one bank run
 * instead of one at a time. Needs no new table: it pays each selected
 * bill's FULL remaining balance from one account on one date, posting a
 * SINGLE balanced journal entry (Dr Accounts Payable for the combined
 * total / Cr the paid-from account), then inserts one bill_payments row
 * per bill, all sharing that one journal_entry_id — the bills tab groups
 * payments with the same journal entry to show they were paid together.
 */
export async function payBillsBatchAction(_prevState: BillFormState, formData: FormData): Promise<BillFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: `Forbidden: batch bill payments require the Accountant or Client Admin role (your role is ${session.user.role}).` };
  }

  const billIds = formData.getAll("billIds").map(Number).filter((n) => Number.isInteger(n));
  const paymentDate = String(formData.get("paymentDate") ?? "");
  const paidFromAccountId = Number(formData.get("paidFromAccountId"));
  if (billIds.length === 0) return { error: "Select at least one bill to pay." };
  if (!paymentDate) return { error: "Payment date is required." };
  if (!Number.isInteger(paidFromAccountId)) return { error: "Choose which account these were paid from." };

  const selectedBills = await db.select().from(bills).where(and(eq(bills.companyId, companyId), inArray(bills.id, billIds)));
  if (selectedBills.length !== billIds.length) return { error: "One or more selected bills weren't found." };

  const paidByBillId = new Map<number, number>();
  if (selectedBills.length > 0) {
    const sums = await db
      .select({ billId: billPayments.billId, paid: sql<string>`COALESCE(SUM(${billPayments.amountCents}), 0)` })
      .from(billPayments)
      .where(inArray(billPayments.billId, billIds))
      .groupBy(billPayments.billId);
    for (const s of sums) paidByBillId.set(s.billId, Number(s.paid));
  }

  const toPay: { bill: (typeof selectedBills)[number]; remainingCents: number }[] = [];
  for (const bill of selectedBills) {
    if (bill.status === "Voided") return { error: `${bill.billNumber} is voided — deselect it.` };
    if (bill.status === "Paid") return { error: `${bill.billNumber} is already fully paid — deselect it.` };
    const remainingCents = bill.netPayableCents - (paidByBillId.get(bill.id) ?? 0);
    if (remainingCents <= 0) return { error: `${bill.billNumber} has nothing left to pay — deselect it.` };
    toPay.push({ bill, remainingCents });
  }

  const totalCents = toPay.reduce((sum, t) => sum + t.remainingCents, 0);

  const [paidFromAccount] = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.id, paidFromAccountId), eq(chartOfAccounts.companyId, companyId))).limit(1);
  if (!paidFromAccount) return { error: "Paid-from account not found." };

  const [apAccount] = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, "2101"))).limit(1);
  if (!apAccount) return { error: 'No "Accounts Payable" account found (code 2101).' };

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: paymentDate,
        memo: `Batch bill payment — ${toPay.length} bill(s)`,
        lines: [
          { coaAccountId: apAccount.id, direction: "debit", amountCents: totalCents },
          { coaAccountId: paidFromAccount.id, direction: "credit", amountCents: totalCents },
        ],
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      for (const { bill, remainingCents } of toPay) {
        await tx.insert(billPayments).values({
          billId: bill.id,
          paymentDate,
          amountCents: remainingCents,
          paidFromAccountId,
          journalEntryId: entryId,
          createdByUserId: session.user.id,
        });
        await tx.update(bills).set({ status: "Paid" }).where(eq(bills.id, bill.id));
      }

      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Batch bill payment recorded",
        detail: `${toPay.length} bill(s), ${formatCents(totalCents)} from ${paidFromAccount.code} ${paidFromAccount.nameEn}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not record this batch payment." };
  }

  revalidateAccounting();
  return { success: `Paid ${toPay.length} bill(s), ${formatCents(totalCents)} total.` };
}
