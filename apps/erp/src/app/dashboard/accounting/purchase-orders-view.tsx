"use client";

import { PurchaseOrderForm } from "./purchase-order-form";
import { PurchaseOrdersTable, type PurchaseOrderRow } from "./purchase-orders-table";
import type { ContactRow } from "./contacts-panel";
import type { ExpenseAccountOption } from "./bill-form";
import type { ItemRow, WarehouseRow } from "./inventory-view";

export function PurchaseOrdersView({
  vendors,
  purchaseOrders,
  expenseAccounts,
  items,
  warehouses,
}: {
  vendors: ContactRow[];
  purchaseOrders: PurchaseOrderRow[];
  expenseAccounts: ExpenseAccountOption[];
  items: ItemRow[];
  warehouses: WarehouseRow[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <PurchaseOrderForm vendors={vendors} expenseAccounts={expenseAccounts} items={items} warehouses={warehouses} />
      <PurchaseOrdersTable purchaseOrders={purchaseOrders} />
    </div>
  );
}
