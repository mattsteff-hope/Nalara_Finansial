"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { Tabs } from "@nalara/ui/components/ui/tabs";
import { useLanguage } from "@nalara/i18n";
import { createPosInventoryItemAction, type PosFormState } from "../pos-actions";
import { createStockReceiptAction, createStockTakeAction, saveRecipeAction, type InventoryFormState } from "../inventory-actions";

type Money = (cents: number) => string;

export type InventoryItemView = {
  id: number;
  sku: string;
  name: string;
  unit: string;
  category: string;
  parLevel: number;
  reorderQuantity: number;
  isActive: boolean;
  inventoryAccountId: number;
  cogsAccountId: number;
  quantityOnHand: number;
  averageCostCents: number;
  valueCents: number;
};

export type MenuMarginView = {
  id: number;
  name: string;
  priceCents: number;
  costCents: number;
  marginCents: number;
  marginPercent: number;
  hasRecipe: boolean;
  recipe: { inventoryItemId: number; quantity: number }[];
};

type AccountOption = { id: number; code: string; nameEn: string; accountType: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense" };
type VendorOption = { id: number; name: string };

function money(cents: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(cents / 100);
}

function FormMessage({ state }: { state: InventoryFormState | PosFormState }) {
  if (!state?.error && !state?.success) return null;
  return (
    <p className={`text-sm ${state.error ? "text-destructive" : "text-emerald-600"}`}>
      {state.error ?? state.success}
    </p>
  );
}

// ---------- Stock tab ----------

function StockTab({
  items,
  accounts,
  defaultInventoryAccountId,
  defaultCogsAccountId,
}: {
  items: InventoryItemView[];
  accounts: AccountOption[];
  defaultInventoryAccountId: number | null;
  defaultCogsAccountId: number | null;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(createPosInventoryItemAction, undefined);
  const assetAccounts = accounts.filter((a) => a.accountType === "Asset");
  const expenseAccounts = accounts.filter((a) => a.accountType === "Expense");
  const lowStock = items.filter((item) => item.isActive && item.parLevel > 0 && item.quantityOnHand < item.parLevel);

  return (
    <div className="flex flex-col gap-5">
      <details className="rounded-lg border border-border bg-card p-4" open>
        <summary className="cursor-pointer font-heading font-semibold">{t("pos.inventory.itemsTitle")}</summary>
        <form action={formAction} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invSku">{t("pos.inventory.sku")}</Label>
            <Input id="invSku" name="sku" placeholder="RICE-G" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invName">{t("pos.inventory.itemName")}</Label>
            <Input id="invName" name="name" placeholder="Rice (gram)" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invUnit">{t("pos.inventory.unit")}</Label>
            <Input id="invUnit" name="unit" defaultValue="g" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invCategory">{t("pos.inventory.category")}</Label>
            <Input id="invCategory" name="category" defaultValue="Food" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invPar">{t("pos.inventory.parLevel")}</Label>
            <Input id="invPar" name="parLevel" type="number" min="0" defaultValue="0" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invReorder">{t("pos.inventory.reorderQuantity")}</Label>
            <Input id="invReorder" name="reorderQuantity" type="number" min="0" defaultValue="0" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invInventoryAccount">{t("pos.inventory.inventoryAccount")}</Label>
            <Select id="invInventoryAccount" name="inventoryAccountId" required defaultValue={defaultInventoryAccountId ?? ""}>
              <option value="" disabled>{t("pos.inventory.chooseAccount")}</option>
              {assetAccounts.map((a) => (
                <option key={a.id} value={a.id}>{a.code} {a.nameEn}</option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invCogsAccount">{t("pos.inventory.cogsAccount")}</Label>
            <Select id="invCogsAccount" name="cogsAccountId" required defaultValue={defaultCogsAccountId ?? ""}>
              <option value="" disabled>{t("pos.inventory.chooseAccount")}</option>
              {expenseAccounts.map((a) => (
                <option key={a.id} value={a.id}>{a.code} {a.nameEn}</option>
              ))}
            </Select>
          </div>
          <div className="flex items-end">
            <Button type="submit" size="sm" disabled={pending}>{pending ? t("pos.inventory.saving") : t("pos.inventory.addItem")}</Button>
          </div>
        </form>
        <FormMessage state={state} />
      </details>

      {lowStock.length > 0 && (
        <p className="text-sm text-amber-700">
          {lowStock.length} item(s) {t("pos.inventory.lowStock").toLowerCase()}: {lowStock.map((i) => i.name).slice(0, 5).join(", ")}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">{t("pos.inventory.sku")}</th>
              <th className="px-3 py-2">{t("pos.inventory.itemName")}</th>
              <th className="px-3 py-2 text-right">{t("pos.inventory.onHand")}</th>
              <th className="px-3 py-2">{t("pos.inventory.unit")}</th>
              <th className="px-3 py-2 text-right">{t("pos.inventory.avgCost")}</th>
              <th className="px-3 py-2 text-right">{t("pos.inventory.stockValue")}</th>
              <th className="px-3 py-2 text-right">{t("pos.inventory.parLevel")}</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr><td className="px-3 py-4 text-muted-foreground" colSpan={7}>{t("pos.inventory.noStockItems")}</td></tr>
            )}
            {items.map((item) => {
              const belowPar = item.parLevel > 0 && item.quantityOnHand < item.parLevel;
              return (
                <tr key={item.id} className="border-b border-border/60 last:border-0">
                  <td className="px-3 py-2 font-mono text-xs">{item.sku}</td>
                  <td className="px-3 py-2 font-medium">
                    {item.name}
                    {belowPar && <Badge className="ml-2 bg-amber-100 text-amber-800">{t("pos.inventory.lowStock")}</Badge>}
                    {!item.isActive && <Badge className="ml-2 bg-muted text-muted-foreground">inactive</Badge>}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{item.quantityOnHand}</td>
                  <td className="px-3 py-2">{item.unit}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(item.averageCostCents)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(item.valueCents)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{item.parLevel}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- Receiving tab ----------

type ReceiveLine = { inventoryItemId: string; quantity: string; unitCost: string };

function ReceiveTab({
  items,
  vendors,
  accounts,
  receipts,
  warehouseId,
}: {
  items: InventoryItemView[];
  vendors: VendorOption[];
  accounts: AccountOption[];
  receipts: { id: number; memo: string | null; totalCents: number; lineCount: number; createdAt: string }[];
  warehouseId: number;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<InventoryFormState, FormData>(createStockReceiptAction, undefined);
  const [lines, setLines] = useState<ReceiveLine[]>([{ inventoryItemId: "", quantity: "", unitCost: "" }]);
  const assetAccounts = accounts.filter((a) => a.accountType === "Asset");
  const activeItems = items.filter((item) => item.isActive);

  const total = lines.reduce((sum, line) => {
    const qty = Number(line.quantity);
    const unitCost = Number(line.unitCost);
    return sum + (Number.isFinite(qty) && Number.isFinite(unitCost) ? Math.round(qty * unitCost * 100) : 0);
  }, 0);

  const linesJson = JSON.stringify(
    lines.filter((line) => line.inventoryItemId && Number(line.quantity) > 0 && line.unitCost !== ""),
  );

  return (
    <div className="flex flex-col gap-5">
      <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
        <div>
          <h2 className="font-heading text-base font-semibold">{t("pos.inventory.receivingTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("pos.inventory.receivingHint")}</p>
        </div>
        <input type="hidden" name="warehouseId" value={warehouseId} />
        <input type="hidden" name="linesJson" value={linesJson} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="receiptVendor">{t("pos.inventory.supplier")}</Label>
            <Select id="receiptVendor" name="vendorId" defaultValue="">
              <option value="">{t("pos.inventory.chooseSupplier")}</option>
              {vendors.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="receiptPayment">{t("pos.inventory.paymentSource")}</Label>
            <Select id="receiptPayment" name="paymentAccountId" required defaultValue="">
              <option value="" disabled>{t("pos.inventory.chooseAccount")}</option>
              {assetAccounts.map((account) => (
                <option key={account.id} value={account.id}>{account.code} {account.nameEn}</option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="receiptMemo">{t("pos.inventory.memo")}</Label>
            <Input id="receiptMemo" name="memo" placeholder={t("pos.inventory.memoPlaceholder")} />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {lines.map((line, index) => (
            <div key={index} className="grid grid-cols-2 gap-2 sm:grid-cols-12">
              <div className="col-span-2 sm:col-span-5">
                <Select
                  aria-label={t("pos.inventory.lineItem")}
                  value={line.inventoryItemId}
                  onChange={(event) => setLines((prev) => prev.map((row, i) => (i === index ? { ...row, inventoryItemId: event.target.value } : row)))}
                >
                  <option value="">{t("pos.inventory.chooseItem")}</option>
                  {activeItems.map((item) => (
                    <option key={item.id} value={item.id}>{item.sku} — {item.name} ({item.unit})</option>
                  ))}
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Input
                  aria-label={t("pos.inventory.quantity")}
                  type="number"
                  min="1"
                  placeholder={t("pos.inventory.quantity")}
                  value={line.quantity}
                  onChange={(event) => setLines((prev) => prev.map((row, i) => (i === index ? { ...row, quantity: event.target.value } : row)))}
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  aria-label={t("pos.inventory.unitCost")}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder={t("pos.inventory.unitCost")}
                  value={line.unitCost}
                  onChange={(event) => setLines((prev) => prev.map((row, i) => (i === index ? { ...row, unitCost: event.target.value } : row)))}
                />
              </div>
              <div className="flex items-center justify-between gap-2 sm:col-span-3">
                <span className="text-sm tabular-nums text-muted-foreground">
                  {money(Math.round((Number(line.quantity) || 0) * (Number(line.unitCost) || 0) * 100))}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLines((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== index)))}
                >
                  {t("pos.inventory.removeLine")}
                </Button>
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <Button type="button" size="sm" variant="outline" onClick={() => setLines((prev) => [...prev, { inventoryItemId: "", quantity: "", unitCost: "" }])}>
              {t("pos.inventory.addLine")}
            </Button>
            <p className="text-sm font-semibold">{t("pos.inventory.receiptTotal")}: <span className="tabular-nums">{money(total)}</span></p>
          </div>
        </div>

        <FormMessage state={state} />
        <div>
          <Button type="submit" disabled={pending}>{pending ? t("pos.inventory.saving") : t("pos.inventory.postReceiving")}</Button>
        </div>
      </form>

      <div>
        <h3 className="mb-2 font-heading text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t("pos.inventory.recentReceipts")}</h3>
        {receipts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pos.inventory.noReceipts")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {receipts.map((receipt) => (
              <li key={receipt.id} className="flex flex-wrap justify-between gap-2 border-b border-border/60 py-1.5 last:border-0">
                <span>{receipt.memo || `#${receipt.id}`} · {receipt.lineCount} line(s)</span>
                <span className="tabular-nums">{money(receipt.totalCents)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------- Stock take tab ----------

function CountTab({
  items,
  takes,
  warehouseId,
}: {
  items: InventoryItemView[];
  takes: { id: number; memo: string | null; netVarianceCents: number; createdAt: string }[];
  warehouseId: number;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<InventoryFormState, FormData>(createStockTakeAction, undefined);
  const activeItems = items.filter((item) => item.isActive);
  const [counted, setCounted] = useState<Record<number, string>>({});

  const linesJson = JSON.stringify(
    Object.entries(counted)
      .filter(([, value]) => value !== "")
      .map(([inventoryItemId, value]) => ({ inventoryItemId: Number(inventoryItemId), countedQuantity: Number(value) })),
  );

  return (
    <div className="flex flex-col gap-5">
      <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
        <div>
          <h2 className="font-heading text-base font-semibold">{t("pos.inventory.countTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("pos.inventory.countHint")}</p>
        </div>
        <input type="hidden" name="warehouseId" value={warehouseId} />
        <input type="hidden" name="linesJson" value={linesJson} />
        <div className="max-h-[420px] overflow-auto rounded-md border border-border">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-card text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">{t("pos.inventory.itemName")}</th>
                <th className="px-3 py-2">{t("pos.inventory.unit")}</th>
                <th className="px-3 py-2 text-right">{t("pos.inventory.systemQty")}</th>
                <th className="px-3 py-2 text-right">{t("pos.inventory.countedQty")}</th>
                <th className="px-3 py-2 text-right">{t("pos.inventory.variance")}</th>
              </tr>
            </thead>
            <tbody>
              {activeItems.map((item) => {
                const countedValue = counted[item.id] ?? "";
                const variance = countedValue === "" ? null : Number(countedValue) - item.quantityOnHand;
                return (
                  <tr key={item.id} className="border-t border-border/60">
                    <td className="px-3 py-1.5">{item.sku} — {item.name}</td>
                    <td className="px-3 py-1.5">{item.unit}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{item.quantityOnHand}</td>
                    <td className="px-3 py-1.5 text-right">
                      <Input
                        aria-label={`${item.name} ${t("pos.inventory.countedQty")}`}
                        type="number"
                        min="0"
                        className="ml-auto h-8 w-24 text-right"
                        value={countedValue}
                        onChange={(event) => setCounted((prev) => ({ ...prev, [item.id]: event.target.value }))}
                      />
                    </td>
                    <td className={`px-3 py-1.5 text-right tabular-nums ${variance && variance < 0 ? "text-destructive" : ""}`}>
                      {variance === null ? "—" : variance > 0 ? `+${variance}` : variance}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-1.5 sm:max-w-sm">
          <Label htmlFor="takeMemo">{t("pos.inventory.memo")}</Label>
          <Input id="takeMemo" name="memo" placeholder="e.g. Friday close count" />
        </div>
        <FormMessage state={state} />
        <div>
          <Button type="submit" disabled={pending}>{pending ? t("pos.inventory.saving") : t("pos.inventory.postCount")}</Button>
        </div>
      </form>

      <div>
        <h3 className="mb-2 font-heading text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t("pos.inventory.recentTakes")}</h3>
        {takes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pos.inventory.noTakes")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {takes.map((take) => (
              <li key={take.id} className="flex flex-wrap justify-between gap-2 border-b border-border/60 py-1.5 last:border-0">
                <span>{take.memo || `#${take.id}`}</span>
                <span className="tabular-nums">{money(take.netVarianceCents)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------- Recipes / margins tab ----------

function RecipesTab({ items, menuItems }: { items: InventoryItemView[]; menuItems: MenuMarginView[] }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<InventoryFormState, FormData>(saveRecipeAction, undefined);
  const activeItems = items.filter((item) => item.isActive);
  const [menuItemId, setMenuItemId] = useState<string>("");
  const [lines, setLines] = useState<{ inventoryItemId: string; quantity: string }[]>([{ inventoryItemId: "", quantity: "" }]);

  const selected = menuItems.find((item) => String(item.id) === menuItemId);
  const linesJson = JSON.stringify(
    lines.filter((line) => line.inventoryItemId && Number(line.quantity) > 0),
  );

  function chooseMenu(value: string) {
    setMenuItemId(value);
    const menu = menuItems.find((item) => String(item.id) === value);
    if (menu && menu.recipe.length > 0) {
      setLines(menu.recipe.map((line) => ({ inventoryItemId: String(line.inventoryItemId), quantity: String(line.quantity) })));
    } else {
      setLines([{ inventoryItemId: "", quantity: "" }]);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <form action={formAction} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
        <div>
          <h2 className="font-heading text-base font-semibold">{t("pos.inventory.recipeTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("pos.inventory.recipeHint")}</p>
        </div>
        <input type="hidden" name="menuItemId" value={menuItemId} />
        <input type="hidden" name="linesJson" value={linesJson} />
        <div className="flex flex-col gap-1.5 sm:max-w-sm">
          <Label htmlFor="recipeMenu">{t("pos.inventory.chooseMenuItem")}</Label>
          <Select id="recipeMenu" value={menuItemId} onChange={(event) => chooseMenu(event.target.value)}>
            <option value="" disabled>{t("pos.inventory.chooseMenuItem")}</option>
            {menuItems.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </Select>
        </div>

        {selected && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              {t("pos.inventory.currentRecipe")}: {selected.hasRecipe ? `${selected.recipe.length} ${t("pos.inventory.ingredients").toLowerCase()}` : t("pos.inventory.noRecipe")}
            </p>
            {lines.map((line, index) => (
              <div key={index} className="flex flex-wrap items-end gap-2">
                <div className="min-w-48 flex-1">
                  <Select
                    aria-label={t("pos.inventory.ingredients")}
                    value={line.inventoryItemId}
                    onChange={(event) => setLines((prev) => prev.map((row, i) => (i === index ? { ...row, inventoryItemId: event.target.value } : row)))}
                  >
                    <option value="">{t("pos.inventory.chooseItem")}</option>
                    {activeItems.map((item) => (
                      <option key={item.id} value={item.id}>{item.sku} — {item.name} ({item.unit})</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Input
                    aria-label={t("pos.inventory.quantity")}
                    type="number"
                    min="1"
                    className="w-28"
                    placeholder={t("pos.inventory.quantity")}
                    value={line.quantity}
                    onChange={(event) => setLines((prev) => prev.map((row, i) => (i === index ? { ...row, quantity: event.target.value } : row)))}
                  />
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => setLines((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== index)))}>
                  {t("pos.inventory.removeLine")}
                </Button>
              </div>
            ))}
            <div>
              <Button type="button" size="sm" variant="outline" onClick={() => setLines((prev) => [...prev, { inventoryItemId: "", quantity: "" }])}>
                {t("pos.inventory.addIngredient")}
              </Button>
            </div>
          </div>
        )}

        <FormMessage state={state} />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending || !menuItemId}>{pending ? t("pos.inventory.saving") : t("pos.inventory.saveRecipe")}</Button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">{t("pos.inventory.menuItem")}</th>
              <th className="px-3 py-2 text-right">{t("pos.inventory.price")}</th>
              <th className="px-3 py-2 text-right">{t("pos.inventory.theoreticalCost")}</th>
              <th className="px-3 py-2 text-right">{t("pos.inventory.margin")}</th>
              <th className="px-3 py-2 text-right">{t("pos.inventory.marginPct")}</th>
            </tr>
          </thead>
          <tbody>
            {menuItems.length === 0 && (
              <tr><td className="px-3 py-4 text-muted-foreground" colSpan={5}>{t("pos.inventory.noMenuItems")}</td></tr>
            )}
            {menuItems.map((item) => (
              <tr key={item.id} className="border-b border-border/60 last:border-0">
                <td className="px-3 py-2 font-medium">
                  {item.name}
                  {!item.hasRecipe && <Badge className="ml-2 bg-muted text-muted-foreground">{t("pos.inventory.noRecipe")}</Badge>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{money(item.priceCents)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(item.costCents)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(item.marginCents)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{item.marginPercent}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- Movements tab ----------

function MovementsTab({ movements }: { movements: { id: number; movementType: string; quantity: number; unitCostCents: number; totalCostCents: number; memo: string | null; referenceType: string | null; itemName: string; sku: string; createdAt: string }[] }) {
  const { t } = useLanguage();
  const label = (type: string) => {
    if (type === "Receipt") return t("pos.inventory.movementReceipt");
    if (type === "Issue") return t("pos.inventory.movementIssue");
    return t("pos.inventory.movementAdjustment");
  };
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">{t("pos.inventory.itemName")}</th>
            <th className="px-3 py-2">{t("pos.inventory.movementType")}</th>
            <th className="px-3 py-2 text-right">{t("pos.inventory.quantity")}</th>
            <th className="px-3 py-2 text-right">{t("pos.inventory.unitCost")}</th>
            <th className="px-3 py-2 text-right">{t("pos.inventory.lineTotal")}</th>
            <th className="px-3 py-2">{t("pos.inventory.reference")}</th>
          </tr>
        </thead>
        <tbody>
          {movements.length === 0 && (
            <tr><td className="px-3 py-4 text-muted-foreground" colSpan={6}>{t("pos.inventory.noMovements")}</td></tr>
          )}
          {movements.map((movement) => (
            <tr key={movement.id} className="border-b border-border/60 last:border-0">
              <td className="px-3 py-2">{movement.sku} — {movement.itemName}</td>
              <td className="px-3 py-2">{label(movement.movementType)}</td>
              <td className={`px-3 py-2 text-right tabular-nums ${movement.quantity < 0 ? "text-destructive" : ""}`}>{movement.quantity}</td>
              <td className="px-3 py-2 text-right tabular-nums">{money(movement.unitCostCents)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{money(movement.totalCostCents)}</td>
              <td className="px-3 py-2 text-xs text-muted-foreground">{movement.referenceType ?? "—"} · {movement.memo ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- workspace ----------

export function InventoryWorkspace({
  outlets,
  warehouseId,
  items,
  menuItems,
  receipts,
  takes,
  movements,
  vendors,
  accounts,
  defaultInventoryAccountId,
  defaultCogsAccountId,
}: {
  outlets: { id: number; name: string }[];
  warehouseId: number;
  items: InventoryItemView[];
  menuItems: MenuMarginView[];
  receipts: { id: number; memo: string | null; totalCents: number; lineCount: number; createdAt: string }[];
  takes: { id: number; memo: string | null; netVarianceCents: number; createdAt: string }[];
  movements: { id: number; movementType: string; quantity: number; unitCostCents: number; totalCostCents: number; memo: string | null; referenceType: string | null; itemName: string; sku: string; createdAt: string }[];
  vendors: VendorOption[];
  accounts: AccountOption[];
  defaultInventoryAccountId: number | null;
  defaultCogsAccountId: number | null;
}) {
  const { t } = useLanguage();
  const router = useRouter();

  const tabs = useMemo(
    () => [
      { key: "stock", label: t("pos.inventory.tab.stock"), content: <StockTab items={items} accounts={accounts} defaultInventoryAccountId={defaultInventoryAccountId} defaultCogsAccountId={defaultCogsAccountId} /> },
      { key: "receive", label: t("pos.inventory.tab.receive"), content: <ReceiveTab items={items} vendors={vendors} accounts={accounts} receipts={receipts} warehouseId={warehouseId} /> },
      { key: "count", label: t("pos.inventory.tab.count"), content: <CountTab items={items} takes={takes} warehouseId={warehouseId} /> },
      { key: "recipes", label: t("pos.inventory.tab.recipes"), content: <RecipesTab items={items} menuItems={menuItems} /> },
      { key: "movements", label: t("pos.inventory.tab.movements"), content: <MovementsTab movements={movements} /> },
    ],
    [items, accounts, defaultInventoryAccountId, defaultCogsAccountId, vendors, receipts, warehouseId, takes, menuItems, movements, t],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold">{t("pos.inventory.pageTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("pos.inventory.pageSubtitle")}</p>
        </div>
        <div className="flex items-center gap-3">
          {outlets.length > 1 && (
            <Select
              aria-label="Outlet"
              value={String(warehouseId)}
              onChange={(event) => router.push(`/inventory?outlet=${event.target.value}`)}
              className="w-44"
            >
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>{outlet.name}</option>
              ))}
            </Select>
          )}
          <Link href="/" className="text-sm font-medium text-brand underline-offset-4 hover:underline">
            {t("pos.inventory.backToPos")}
          </Link>
        </div>
      </div>
      <Tabs tabs={tabs} />
    </div>
  );
}
