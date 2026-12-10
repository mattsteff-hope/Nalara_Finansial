import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

async function tab(name) {
  const link = page.getByRole("link", { name, exact: true }).first();
  if (await link.count()) { await link.click(); } else { await page.getByRole("button", { name, exact: true }).first().click(); }
  await page.waitForTimeout(5000);
}

async function login(base) {
  await page.goto(`${base}/login`, { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForTimeout(15000);
  console.log("login ->", page.url());
}

await login("https://pos.nalarafinansial.com");

// ── 1. category + menu item + table ─────────────────────────────────
await tab("Menu");
await page.fill("#categoryName", "Mains");
await page.getByRole("button", { name: "Add", exact: true }).first().click();
await page.waitForTimeout(5000);

await page.fill("#itemName", "Nasi Goreng Spesial");
await page.fill("#itemPrice", "35000");
const categorySelect = page.locator("select#itemCategory");
await categorySelect.selectOption({ label: "Mains" }).catch(async () => {
  const options = await categorySelect.locator("option").allTextContents();
  console.log("category options:", options);
});
const revenueSelect = page.locator("select#itemRevenueAccount");
await revenueSelect.selectOption({ label: "4101 Sales Revenue" }).catch(async () => {
  const options = await revenueSelect.locator("option").allTextContents();
  console.log("revenue options:", options);
  await revenueSelect.selectOption({ index: 1 });
});
await page.locator('input[name="isTaxable"]').check().catch(() => {});
await page.getByRole("button", { name: "Add menu item" }).click();
await page.waitForTimeout(6000);
console.log("menu item added");

await page.fill("#tableName", "Table 1");
await page.fill("#tableSection", "Main");
await page.fill("#tableSeats", "4");
await page.getByRole("button", { name: "Add table" }).click();
await page.waitForTimeout(6000);
await page.screenshot({ path: `${dir}/e2e-01-menu-setup.png` });
console.log("table added");

// ── 2. ring a sale at the terminal ─────────────────────────────────
await tab("Terminal");
await page.waitForTimeout(3000);
await page.getByText("Nasi Goreng Spesial", { exact: false }).first().click();
await page.waitForTimeout(3000);
await page.screenshot({ path: `${dir}/e2e-02-order-draft.png` });

const tableInput = page.locator('input[placeholder*="Table 4"]').first();
if (await tableInput.count()) { await tableInput.fill("Table 1"); }

const selects = page.locator("select");
const count = await selects.count();
console.log("selects on terminal:", count);
for (let index = 0; index < count; index += 1) {
  const options = await selects.nth(index).locator("option").allTextContents();
  if (options.some((o) => o.includes("1101 Cash"))) {
    await selects.nth(index).selectOption({ label: "1101 Cash" }).catch(() => {});
    console.log("selected deposited account 1101 Cash at select", index);
    break;
  }
}
await page.waitForTimeout(1500);
const complete = page.getByRole("button", { name: /Complete Sale/i }).first();
if (await complete.count()) {
  await complete.click();
  await page.waitForTimeout(9000);
  console.log("sale completed, url:", page.url());
} else {
  console.log("Complete Sale button not found");
}
await page.screenshot({ path: `${dir}/e2e-03-sale-completed.png` });

// ── 3. sales history ───────────────────────────────────────────────
await tab("Sales History");
await page.screenshot({ path: `${dir}/e2e-04-sales-history.png` });
console.log("sales history:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 500));

// ── 4. ERP journal ─────────────────────────────────────────────────
await login("https://erp.nalarafinansial.com");
await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(8000);
const journalTab = page.getByText("Journal Entries", { exact: false }).first();
if (await journalTab.count()) { await journalTab.click(); await page.waitForTimeout(6000); }
await page.screenshot({ path: `${dir}/e2e-05-erp-journal.png` });
const erpText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("erp journal page:", erpText.slice(0, 700));

await browser.close();
