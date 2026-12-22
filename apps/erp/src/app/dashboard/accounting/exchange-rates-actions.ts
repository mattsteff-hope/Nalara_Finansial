"use server";

import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { exchangeRates } from "@nalara/db/schema";
import { requireSession } from "@nalara/auth";
import { requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { isForeignCurrency, parseRateToMicros } from "@/lib/exchange-rates";

export type ExchangeRateFormState = { error?: string; success?: string } | undefined;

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

/**
 * Enters (or overwrites) one currency's Bank-Indonesia-sourced rate for
 * one date — an upsert on (companyId, currency, rateDate), so re-entering
 * the same day's rate just corrects it rather than erroring.
 */
export async function setExchangeRateAction(_prevState: ExchangeRateFormState, formData: FormData): Promise<ExchangeRateFormState> {
  let session, companyId;
  try {
    ({ session, companyId } = await requireCompanyId());
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }

  const currency = String(formData.get("currency") ?? "").trim();
  const rateDate = String(formData.get("rateDate") ?? "").trim();
  const source = String(formData.get("source") ?? "").trim() || "Bank Indonesia";
  if (!isForeignCurrency(currency)) return { error: "Choose a valid currency." };
  if (!rateDate) return { error: "Rate date is required." };

  const rateToIdrMicros = parseRateToMicros(String(formData.get("rate") ?? ""));
  if (rateToIdrMicros === null) return { error: "Enter a valid rate (IDR per 1 unit of the foreign currency)." };

  await db.transaction(async (tx) => {
    await tx
      .insert(exchangeRates)
      .values({ companyId, currency, rateDate, rateToIdrMicros, source, createdByUserId: session.user.id })
      .onConflictDoUpdate({
        target: [exchangeRates.companyId, exchangeRates.currency, exchangeRates.rateDate],
        set: { rateToIdrMicros, source, createdByUserId: session.user.id },
      });
    await logAudit(tx, {
      companyId,
      userName: actorName(session),
      action: "Exchange rate set",
      detail: `1 ${currency} = Rp ${(rateToIdrMicros / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 4 })} as of ${rateDate} (${source}).`,
    });
  });

  revalidateAccounting();
  return { success: "Rate saved." };
}
