"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { billLines, bills, chartOfAccounts, inventoryItems, purchaseOrderLines, purchaseOrders, vendors } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { canApproveAccounting, requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { DEFAULT_PPN_RATE, postJournalEntry } from "@nalara/accounting-core";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { convertForeignCentsToIdrCents, getEffectiveExchangeRate, isForeignCurrency } from "@/lib/exchange-rates";
import { getServerI18n } from "@/lib/lang-server";
import { applyStockMovement } from "./inventory-actions";

/**
 * Purchase Orders (Phase 18, purchase automation) — the mirror of Quotes
 * on the purchase side, see quotes-actions.ts for the full rationale.
 * Draft -> Sent; "Convert to bill" posts exactly what entering that bill
 * by hand would (createBillAction), including the inventory-receipt
 * block for item lines, checked fresh at conversion time.
 */

export type PurchaseOrderFormState = { error?: string; success?: string } | undefined;

const STATUS_KEYS: Record<string, string> = {
  Draft: "acctPurchases.po.status.Draft",
  Sent: "acctPurchases.po.status.Sent",
  ConvertedToBill: "acctPurchases.po.status.ConvertedToBill",
  Voided: "acctPurchases.po.status.Voided",
};

function authErrorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("read-only")) return "acctPurchases.error.readOnly";
  if (message.includes("linked to a company")) return "acctPurchases.error.notLinked";
  return "acctPurchases.error.notAuthorized";
}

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

export async function createPurchaseOrderAction(_prevState: PurchaseOrderFormState, formData: FormData): Promise<PurchaseOrderFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(authErrorKey(error)) };
  }

  const vendorId = Number(formData.get("vendorId"));
  const issueDate = String(formData.get("issueDate") ?? "");
  const expectedDate = String(formData.get("expectedDate") ?? "").trim() || null;
  const memo = String(formData.get("memo") ?? "").trim();
  if (!Number.isInteger(vendorId)) return { error: t("acctPurchases.error.chooseVendor") };
  if (!issueDate) return { error: t("acctPurchases.po.error.issueDateRequired") };

  const [vendor] = await db.select().from(vendors).where(and(eq(vendors.id, vendorId), eq(vendors.companyId, companyId))).limit(1);
  if (!vendor) return { error: t("acctPurchases.error.vendorNotFound") };

  const descriptions = formData.getAll("lineDescription").map(String);
  const quantities = formData.getAll("lineQuantity").map(String);
  const unitPrices = formData.getAll("lineUnitPrice").map(String);
  const expenseAccountIds = formData.getAll("lineExpenseAccountId").map(String);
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
    if (!description) return { error: t("acctPurchases.line.error.description", { line: i + 1 }) };
    const quantity = Number(quantities[i] ?? "1");
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return { error: t("acctPurchases.line.error.quantity", { line: i + 1 }) };
    }
    const unitPriceCents = parseAmountToCents(rawUnitPrice ?? "");
    if (unitPriceCents === null || unitPriceCents <= 0) {
      return { error: t("acctPurchases.line.error.unitPrice", { line: i + 1 }) };
    }

    let itemId: number | null = null;
    let warehouseId: number | null = null;
    const rawItemId = itemIdsRaw[i];
    if (rawItemId && rawItemId.trim()) {
      itemId = Number(rawItemId);
      if (!Number.isInteger(itemId)) return { error: t("acctPurchases.line.error.item", { line: i + 1 }) };
      warehouseId = Number(warehouseIdsRaw[i]);
      if (!Number.isInteger(warehouseId)) {
        return { error: t("acctPurchases.line.error.warehouse", { line: i + 1 }) };
      }
    }
    let expenseAccountId: number | null = null;
    if (itemId === null) {
      expenseAccountId = Number(expenseAccountIds[i]);
      if (!Number.isInteger(expenseAccountId)) {
        return { error: t("acctPurchases.line.error.expenseAccount", { line: i + 1 }) };
      }
    }
    lines.push({ description, quantity, unitPriceCents, amountCents: quantity * unitPriceCents, expenseAccountId, itemId, warehouseId });
  }
  if (lines.length === 0) return { error: t("acctPurchases.line.error.noLines") };

  const currency = String(formData.get("currency") ?? "IDR").trim() || "IDR";
  let exchangeRateMicros = 1_000_000;
  let foreignSubtotalCents: number | null = null;
  if (currency !== "IDR") {
    if (!isForeignCurrency(currency)) return { error: t("acctPurchases.error.unsupportedCurrency") };
    const rateDateInput = String(formData.get("rateDate") ?? "").trim() || issueDate;
    const rate = await getEffectiveExchangeRate(db, { companyId, currency, onOrBeforeDate: rateDateInput });
    if (!rate) {
      return { error: t("acctPurchases.error.noExchangeRate", { currency, date: rateDateInput }) };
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
  let ppnRateUsed = 0;
  if (includePpn) {
    const ratePercent = Number(String(formData.get("ppnRatePercent") ?? ""));
    ppnRateUsed = Number.isFinite(ratePercent) && ratePercent > 0 ? ratePercent / 100 : DEFAULT_PPN_RATE;
    ppnCents = Math.round(subtotalCents * ppnRateUsed);
  }
  const totalCents = subtotalCents + ppnCents;
  const foreignPpnCents = foreignSubtotalCents !== null && includePpn ? Math.round(foreignSubtotalCents * ppnRateUsed) : foreignSubtotalCents !== null ? 0 : null;
  const foreignTotalCents = foreignSubtotalCents !== null ? foreignSubtotalCents + (foreignPpnCents ?? 0) : null;

  try {
    await db.transaction(async (tx) => {
      const [po] = await tx
        .insert(purchaseOrders)
        .values({
          companyId,
          vendorId,
          poNumber: "PENDING",
          issueDate,
          expectedDate,
          memo: memo || null,
          subtotalCents,
          ppnCents,
          totalCents,
          status: "Draft",
          createdByUserId: session.user.id,
          currency,
          exchangeRateMicros,
          foreignSubtotalCents,
          foreignPpnCents,
          foreignTotalCents,
        })
        .returning({ id: purchaseOrders.id });

      const poNumber = `PO-${String(po.id).padStart(6, "0")}`;
      await tx.update(purchaseOrders).set({ poNumber }).where(eq(purchaseOrders.id, po.id));

      await tx.insert(purchaseOrderLines).values(
        lines.map((l, index) => ({
          purchaseOrderId: po.id,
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

      await logAudit(tx, { companyId, userName: actorName(session), action: "Purchase order created", detail: `${poNumber} from ${vendor.name}, ${formatCents(totalCents)}.` });
    });
  } catch {
    return { error: t("acctPurchases.po.error.createFailed") };
  }

  revalidateAccounting();
  return { success: t("acctPurchases.po.success.created") };
}

async function setPoStatus(params: {
  poId: number;
  companyId: number;
  session: Awaited<ReturnType<typeof requireSession>>;
  allowedFrom: string[];
  newStatus: string;
  actionLabel: string;
  t: Awaited<ReturnType<typeof getServerI18n>>["t"];
}): Promise<PurchaseOrderFormState> {
  const { poId, companyId, session, allowedFrom, newStatus, actionLabel, t } = params;
  const [po] = await db.select().from(purchaseOrders).where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.companyId, companyId))).limit(1);
  if (!po) return { error: t("acctPurchases.po.error.notFound") };
  if (!allowedFrom.includes(po.status)) {
    const status = STATUS_KEYS[po.status] ? t(STATUS_KEYS[po.status]) : po.status;
    const action = newStatus === "Sent" ? t("acctPurchases.po.action.sent") : t("acctPurchases.po.action.voided");
    return { error: t("acctPurchases.po.error.transition", { status, action }) };
  }
  try {
    await db.transaction(async (tx) => {
      await tx.update(purchaseOrders).set({ status: newStatus }).where(eq(purchaseOrders.id, poId));
      await logAudit(tx, { companyId, userName: actorName(session), action: actionLabel, detail: po.poNumber });
    });
  } catch {
    return { error: t("acctPurchases.po.error.updateFailed") };
  }
  revalidateAccounting();
  return { success: t(newStatus === "Sent" ? "acctPurchases.po.success.sent" : "acctPurchases.po.success.voided") };
}

export async function sendPurchaseOrderAction(_prevState: PurchaseOrderFormState, formData: FormData): Promise<PurchaseOrderFormState> {
  const { t } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(authErrorKey(error)) };
  }
  const poId = Number(formData.get("poId"));
  if (!Number.isInteger(poId)) return { error: t("acctPurchases.error.invalidRequest") };
  return setPoStatus({
    poId,
    companyId,
    session,
    allowedFrom: ["Draft"],
    newStatus: "Sent",
    actionLabel: "Purchase order sent",
    t,
  });
}

export async function voidPurchaseOrderAction(_prevState: PurchaseOrderFormState, formData: FormData): Promise<PurchaseOrderFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(authErrorKey(error)) };
  }
  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctPurchases.po.error.voidForbidden", { role: roleLabel(session.user.role) }) };
  }
  const poId = Number(formData.get("poId"));
  if (!Number.isInteger(poId)) return { error: t("acctPurchases.error.invalidRequest") };
  return setPoStatus({
    poId,
    companyId,
    session,
    allowedFrom: ["Draft", "Sent"],
    newStatus: "Voided",
    actionLabel: "Purchase order voided",
    t,
  });
}

export async function convertPurchaseOrderToBillAction(_prevState: PurchaseOrderFormState, formData: FormData): Promise<PurchaseOrderFormState> {
  const { t, roleLabel } = await getServerI18n();
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: t(authErrorKey(error)) };
  }

  if (!canApproveAccounting(session.user.role)) {
    return { error: t("acctPurchases.po.error.convertForbidden", { role: roleLabel(session.user.role) }) };
  }

  const poId = Number(formData.get("poId"));
  const billDate = String(formData.get("billDate") ?? "");
  const dueDate = String(formData.get("dueDate") ?? "");
  if (!Number.isInteger(poId)) return { error: t("acctPurchases.error.invalidRequest") };
  if (!billDate) return { error: t("acctPurchases.error.billDateRequired") };
  if (!dueDate) return { error: t("acctPurchases.error.dueDateRequired") };

  const [po] = await db.select().from(purchaseOrders).where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.companyId, companyId))).limit(1);
  if (!po) return { error: t("acctPurchases.po.error.notFound") };
  if (po.status !== "Draft" && po.status !== "Sent") return { error: t("acctPurchases.po.error.notConvertible") };

  const [vendor] = await db.select().from(vendors).where(eq(vendors.id, po.vendorId)).limit(1);
  if (!vendor) return { error: t("acctPurchases.error.vendorNotFound") };

  const lines = await db.select().from(purchaseOrderLines).where(eq(purchaseOrderLines.purchaseOrderId, poId)).orderBy(purchaseOrderLines.sortOrder);
  if (lines.length === 0) return { error: t("acctPurchases.po.error.hasNoLines") };

  const itemIdsToFetch = [...new Set(lines.filter((l) => l.itemId !== null).map((l) => l.itemId as number))];
  const itemRows = itemIdsToFetch.length
    ? await db.select().from(inventoryItems).where(and(eq(inventoryItems.companyId, companyId), inArray(inventoryItems.id, itemIdsToFetch)))
    : [];
  const itemById = new Map(itemRows.map((it) => [it.id, it]));
  for (const l of lines) {
    if (l.itemId !== null && !itemById.has(l.itemId)) {
      return { error: t("acctPurchases.line.error.itemNotFound") };
    }
  }

  const apAccount = await findAccountByCode(companyId, "2101");
  if (!apAccount) return { error: t("acctPurchases.error.noApAccount") };
  let ppnAccount: Awaited<ReturnType<typeof findAccountByCode>> = null;
  if (po.ppnCents > 0) {
    ppnAccount = await findAccountByCode(companyId, "1107");
    if (!ppnAccount) return { error: t("acctPurchases.error.noVatInputAccount") };
  }

  const journalLines = [
    ...lines.map((l) => ({
      coaAccountId: l.itemId !== null ? (itemById.get(l.itemId)?.inventoryAccountId as number) : (l.expenseAccountId as number),
      direction: "debit" as const,
      amountCents: l.amountCents,
      memo: l.description,
    })),
    { coaAccountId: apAccount.id, direction: "credit" as const, amountCents: po.totalCents, memo: `Bill — ${vendor.name}` },
  ];
  if (po.ppnCents > 0 && ppnAccount) {
    journalLines.unshift({ coaAccountId: ppnAccount.id, direction: "debit" as const, amountCents: po.ppnCents, memo: "PPN Masukan" });
  }

  try {
    await db.transaction(async (tx) => {
      const entryId = await postJournalEntry(tx, {
        companyId,
        entryDate: billDate,
        memo: po.memo || `Bill from ${vendor.name}`,
        lines: journalLines,
        source: "manual",
        createdByUserId: session.user.id,
        actorName: actorName(session),
      });

      const [bill] = await tx
        .insert(bills)
        .values({
          companyId,
          vendorId: po.vendorId,
          billNumber: "PENDING",
          billDate,
          dueDate,
          memo: po.memo,
          subtotalCents: po.subtotalCents,
          ppnCents: po.ppnCents,
          totalCents: po.totalCents,
          status: "Unpaid",
          journalEntryId: entryId,
          createdByUserId: session.user.id,
          currency: po.currency,
          exchangeRateMicros: po.exchangeRateMicros,
          foreignSubtotalCents: po.foreignSubtotalCents,
          foreignPpnCents: po.foreignPpnCents,
          foreignTotalCents: po.foreignTotalCents,
          // Purchase-order-to-bill conversion doesn't offer PPh 23
          // withholding — the full total is payable, same as before Phase 20.
          netPayableCents: po.totalCents,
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

      await tx.update(purchaseOrders).set({ status: "ConvertedToBill", convertedBillId: bill.id }).where(eq(purchaseOrders.id, poId));

      await logAudit(tx, { companyId, userName: actorName(session), action: "Purchase order converted to bill", detail: `${po.poNumber} -> ${billNumber}, ${formatCents(po.totalCents)}.` });
    });
  } catch {
    return { error: t("acctPurchases.po.error.convertFailed") };
  }

  revalidateAccounting();
  return { success: t("acctPurchases.po.success.converted") };
}
