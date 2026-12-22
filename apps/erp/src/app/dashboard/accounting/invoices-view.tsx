"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@nalara/i18n";
import { createCustomerAction, toggleCustomerActiveAction } from "./contacts-actions";
import { ContactsPanel, type ContactRow } from "./contacts-panel";
import { InvoiceForm, type InvoiceLineSuggestion, type RevenueAccountOption } from "./invoice-form";
import { InvoicesTable, type InvoiceFocusRequest, type InvoiceRow } from "./invoices-table";
import type { ItemRow, WarehouseRow } from "./inventory-view";

function buildInvoiceLineSuggestions(invoices: InvoiceRow[]): InvoiceLineSuggestion[] {
  const grouped = new Map<string, InvoiceLineSuggestion>();
  for (const invoice of invoices) {
    if (invoice.status === "Voided") continue;
    for (const line of invoice.lines) {
      const description = line.description.trim();
      if (!description) continue;
      const key = [
        description.toLowerCase(),
        invoice.currency,
        line.unitPriceCents,
        line.revenueAccountId,
        line.itemId ?? "",
        line.warehouseId ?? "",
      ].join("|");
      const existing = grouped.get(key);
      if (existing) {
        existing.usageCount += 1;
      } else {
        grouped.set(key, {
          key,
          description,
          quantity: Math.max(1, line.quantity),
          unitPriceCents: line.unitPriceCents,
          revenueAccountId: line.revenueAccountId,
          currency: invoice.currency,
          itemId: line.itemId,
          warehouseId: line.warehouseId,
          usageCount: 1,
        });
      }
    }
  }
  return [...grouped.values()].sort((a, b) => b.usageCount - a.usageCount).slice(0, 40);
}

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
  const searchParams = useSearchParams();
  const invoiceParam = searchParams.get("invoice");
  const customerParam = searchParams.get("customer") ?? "";
  const deepLinkKey = searchParams.toString();
  const appliedDeepLink = useRef("");
  const lineSuggestions = useMemo(() => buildInvoiceLineSuggestions(invoices), [invoices]);
  const [invoiceFocus, setInvoiceFocus] = useState<InvoiceFocusRequest | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!deepLinkKey || appliedDeepLink.current === deepLinkKey) return;
    appliedDeepLink.current = deepLinkKey;
    const invoiceId = Number(invoiceParam);
    if (Number.isInteger(invoiceId) && invoiceId > 0 && invoices.some((invoice) => invoice.id === invoiceId)) {
      setInvoiceFocus((previous) => ({
        id: invoiceId,
        pay: false,
        token: (previous?.token ?? 0) + 1,
      }));
    }
  }, [deepLinkKey, invoiceParam, invoices]);
  /* eslint-enable react-hooks/set-state-in-effect */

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
      <InvoiceForm
        customers={customers}
        revenueAccounts={revenueAccounts}
        items={items}
        warehouses={warehouses}
        lineSuggestions={lineSuggestions}
        onViewInvoice={(invoiceId, pay) =>
          setInvoiceFocus((previous) => ({
            id: invoiceId,
            pay,
            token: (previous?.token ?? 0) + 1,
          }))
        }
      />
      <InvoicesTable
        invoices={invoices}
        depositAccounts={depositAccounts}
        focusInvoice={invoiceFocus}
        initialQuery={customerParam}
      />
    </div>
  );
}
