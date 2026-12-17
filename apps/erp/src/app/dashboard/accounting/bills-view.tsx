"use client";

import { useLanguage } from "@nalara/i18n";
import { createVendorAction, toggleVendorActiveAction } from "./contacts-actions";
import { ContactsPanel, type ContactRow } from "./contacts-panel";
import { BillForm, type ExpenseAccountOption } from "./bill-form";
import { BillsTable, type BillRow } from "./bills-table";
import { BatchPaymentPanel } from "./bills-batch-payment";
import type { ItemRow, WarehouseRow } from "./inventory-view";

export function BillsView({
  vendors,
  bills,
  expenseAccounts,
  paidFromAccounts,
  items,
  warehouses,
}: {
  vendors: ContactRow[];
  bills: BillRow[];
  expenseAccounts: ExpenseAccountOption[];
  paidFromAccounts: ExpenseAccountOption[];
  items: ItemRow[];
  warehouses: WarehouseRow[];
}) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-6">
      <ContactsPanel
        title={t("acctPurchases.vendors.title")}
        emptyLabel={t("acctPurchases.vendors.empty")}
        contacts={vendors}
        createAction={createVendorAction}
        toggleAction={toggleVendorActiveAction}
        idFieldName="vendorId"
      />
      <BillForm vendors={vendors} expenseAccounts={expenseAccounts} items={items} warehouses={warehouses} />
      <BatchPaymentPanel bills={bills} paidFromAccounts={paidFromAccounts} />
      <BillsTable bills={bills} paidFromAccounts={paidFromAccounts} />
    </div>
  );
}
