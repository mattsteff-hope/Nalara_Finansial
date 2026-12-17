"use client";

import { useLanguage } from "@nalara/i18n";
import { createCustomerAction, toggleCustomerActiveAction } from "./contacts-actions";
import { ContactsPanel, type ContactRow } from "./contacts-panel";
import { InvoiceForm, type RevenueAccountOption } from "./invoice-form";
import { InvoicesTable, type InvoiceRow } from "./invoices-table";
import type { ItemRow, WarehouseRow } from "./inventory-view";

export function InvoicesView({
  customers,
  invoices,
  revenueAccounts,
  depositAccounts,
  items,
  warehouses,
}: {
  customers: ContactRow[];
  invoices: InvoiceRow[];
  revenueAccounts: RevenueAccountOption[];
  depositAccounts: RevenueAccountOption[];
  items: ItemRow[];
  warehouses: WarehouseRow[];
}) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-6">
      <ContactsPanel
        title={t("acctSales.customers.title")}
        emptyLabel={t("acctSales.customers.empty")}
        contacts={customers}
        createAction={createCustomerAction}
        toggleAction={toggleCustomerActiveAction}
        idFieldName="customerId"
        showTaxIdFields
      />
      <InvoiceForm customers={customers} revenueAccounts={revenueAccounts} items={items} warehouses={warehouses} />
      <InvoicesTable invoices={invoices} depositAccounts={depositAccounts} />
    </div>
  );
}
