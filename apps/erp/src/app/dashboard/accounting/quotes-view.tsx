"use client";

import { QuoteForm } from "./quote-form";
import { QuotesTable, type QuoteRow } from "./quotes-table";
import type { ContactRow } from "./contacts-panel";
import type { RevenueAccountOption } from "./invoice-form";
import type { ItemRow, WarehouseRow } from "./inventory-view";

export function QuotesView({
  customers,
  quotes,
  revenueAccounts,
  items,
  warehouses,
}: {
  customers: ContactRow[];
  quotes: QuoteRow[];
  revenueAccounts: RevenueAccountOption[];
  items: ItemRow[];
  warehouses: WarehouseRow[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <QuoteForm customers={customers} revenueAccounts={revenueAccounts} items={items} warehouses={warehouses} />
      <QuotesTable quotes={quotes} />
    </div>
  );
}
