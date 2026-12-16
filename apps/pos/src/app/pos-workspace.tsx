"use client";

import { useEffect, useState } from "react";
import { Tabs } from "@nalara/ui/components/ui/tabs";
import { POS_TAB_EVENT } from "@/lib/pos-tab-events";
import { useLanguage } from "@nalara/i18n";
import { PosTerminal, type MenuItemForSale, type PosCategoryOption, type DepositAccountOption } from "./pos-terminal";
import type { LoyaltySettings } from "./loyalty-customer-field";
import { MenuManager, type PosCategoryRow, type PosMenuItemRow, type RevenueAccountOption, type InventoryItemOption, type WarehouseOption } from "./menu-manager";
import type { AccountOption } from "./inventory-purchasing-panel";
import { OrdersTable, type PosOrderRow } from "./orders-table";
import { FloorGrid, type FloorTakeawayTicket, type PosTableRow } from "./floor-grid";
import { StoreSetupPanel, type OutletRow } from "./store-setup-panel";
import { PosSettingsPanel } from "./pos-settings-panel";
import type { PosSettings } from "@/lib/pos-settings";
import { PinManagementPanel, type StaffPinRow } from "./pin-management-panel";

export function PosWorkspace({
  menuItems,
  activeCategories,
  depositAccounts,
  allCategories,
  fullMenuItems,
  revenueAccounts,
  inventoryItems,
  warehouses,
  outlets,
  warehouseId,
  tables,
  floorLayout,
  posSettings,
  staff,
  takeawayTickets,
  initialTab,
  orders,
  canApprove,
  canOperate,
  canManage,
  loyaltySettings,
  accounts,
  defaultRevenueAccountId,
  defaultInventoryAccountId,
  defaultCogsAccountId,
}: {
  menuItems: MenuItemForSale[];
  activeCategories: PosCategoryOption[];
  depositAccounts: DepositAccountOption[];
  allCategories: PosCategoryRow[];
  fullMenuItems: PosMenuItemRow[];
  revenueAccounts: RevenueAccountOption[];
  inventoryItems: InventoryItemOption[];
  warehouses: WarehouseOption[];
  outlets: OutletRow[];
  warehouseId: number;
  tables: PosTableRow[];
  floorLayout: { imageData: string; imageWidth: number; imageHeight: number } | null;
  posSettings: PosSettings;
  staff: StaffPinRow[];
  takeawayTickets: FloorTakeawayTicket[];
  initialTab?: string;
  orders: PosOrderRow[];
  canApprove: boolean;
  canOperate: boolean;
  canManage: boolean;
  loyaltySettings: LoyaltySettings | null;
  accounts: AccountOption[];
  defaultRevenueAccountId: number | null;
  defaultInventoryAccountId: number | null;
  defaultCogsAccountId: number | null;
}) {
  const { t } = useLanguage();
  const [currentTab, setCurrentTab] = useState(initialTab);

  // Sidebar tab links switch client-side (see PosChrome) — no RSC round trip.
  useEffect(() => {
    const handler = (event: Event) => {
      const key = (event as CustomEvent<string>).detail;
      if (key) setCurrentTab(key);
    };
    window.addEventListener(POS_TAB_EVENT, handler);
    return () => window.removeEventListener(POS_TAB_EVENT, handler);
  }, []);

  const tabs = [];
  if (canOperate) {
    tabs.push({
      key: "terminal",
      label: t("pos.tab.terminal"),
      content: <PosTerminal menuItems={menuItems} categories={activeCategories} depositAccounts={depositAccounts} warehouseId={warehouseId} loyaltySettings={loyaltySettings} taxMode={posSettings.taxMode} taxRateBps={posSettings.taxRateBps} />,
    });
    tabs.push({
      key: "floor",
      label: t("pos.tab.floor"),
      content: <FloorGrid tables={tables} takeawayTickets={takeawayTickets} warehouseId={warehouseId} canManage={canManage} layout={floorLayout} />,
    });
  }
  if (canManage) {
    tabs.push({
      key: "setup",
      label: t("pos.tab.setup"),
      content: (
        <div className="flex flex-col gap-4">
          <PosSettingsPanel warehouseId={warehouseId} settings={posSettings} canManage={canManage} />
          {canManage && <PinManagementPanel staff={staff} />}
          <StoreSetupPanel outlets={outlets} />
        </div>
      ),
    });
    tabs.push({
      key: "menu",
      label: t("pos.tab.menu"),
      content: (
        <MenuManager
          categories={allCategories}
          items={fullMenuItems}
          revenueAccounts={revenueAccounts}
          inventoryItems={inventoryItems}
          warehouses={warehouses}
          tables={tables}
          currentOutletId={warehouseId}
          accounts={accounts}
          defaultRevenueAccountId={defaultRevenueAccountId}
          defaultInventoryAccountId={defaultInventoryAccountId}
          defaultCogsAccountId={defaultCogsAccountId}
        />
      ),
    });
  }
  tabs.push({
    key: "history",
    label: t("pos.tab.history"),
    content: <OrdersTable orders={orders} canApprove={canApprove} />,
  });

  return <Tabs tabs={tabs} defaultTab={currentTab} showTabBar={false} />;
}
