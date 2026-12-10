import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

async function login(base) {
  await page.goto(`${base}/login`, { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
}
async function tab(name) {
  await page.getByRole("button", { name, exact: true }).first().click();
  await page.waitForTimeout(1500);
}
async function stockRows() {
  return page.locator("table tbody tr").evaluateAll((rows) =>
    rows.map((row) => Array.from(row.querySelectorAll("td")).map((cell) => (cell.textContent ?? "").trim())),
  );
}
async function gotoInventory() {
  await page.goto("https://pos.nalarafinansial.com/inventory", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(3000);
}

await login("https://pos.nalarafinansial.com");
await gotoInventory();
console.log("STOCK BEFORE:", JSON.stringify(await stockRows()));

// ── sell one Nasi Goreng Spesial ────────────────────────────────────
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.getByText("Nasi Goreng Spesial", { exact: false }).first().click();
await page.waitForTimeout(2500);
const selects = page.locator("select");
const count = await selects.count();
for (let index = 0; index < count; index += 1) {
  const options = await selects.nth(index).locator("option").allTextContents();
  if (options.some((option) => option.includes("1101 Cash"))) {
    await selects.nth(index).selectOption({ label: "1101 Cash" }).catch(() => {});
    break;
  }
}
const complete = page.getByRole("button", { name: /Complete Sale/i }).first();
console.log("complete button:", await complete.count());
await complete.click();
await page.waitForTimeout(12000);
console.log("after sale:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 200));

await gotoInventory();
console.log("STOCK AFTER SALE:", JSON.stringify(await stockRows()));
await page.screenshot({ path: `${dir}/inv-07-stock-after-sale.png`, fullPage: true });

await tab("Movements");
const movementRows = await page.locator("table tbody tr").evaluateAll((rows) =>
  rows.slice(0, 8).map((row) => Array.from(row.querySelectorAll("td")).map((cell) => (cell.textContent ?? "").trim())),
);
console.log("MOVEMENTS:", JSON.stringify(movementRows));
await page.screenshot({ path: `${dir}/inv-08-movements.png`, fullPage: true });

// ── stock take: count rice 50 g short ───────────────────────────────
await tab("Stock take");
await page.getByLabel("Rice (gram) Counted").fill("9750");
await page.locator("#takeMemo").fill("P1 test count");
await page.screenshot({ path: `${dir}/inv-09-count.png`, fullPage: true });
await page.getByRole("button", { name: "Post stock take" }).click();
await page.waitForTimeout(9000);
console.log("after take:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 250));
await page.screenshot({ path: `${dir}/inv-10-take-posted.png`, fullPage: true });

await tab("Stock");
console.log("STOCK AFTER TAKE:", JSON.stringify(await stockRows()));

// ── ERP journal check ───────────────────────────────────────────────
await login("https://erp.nalarafinansial.com");
await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(8000);
const journalTab = page.getByText("Journal Entries", { exact: true }).first();
if (await journalTab.count()) { await journalTab.click(); await page.waitForTimeout(6000); }
await page.screenshot({ path: `${dir}/inv-11-erp-journal.png`, fullPage: true });
const erpText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("ERP HAS COGS:", /Cost of goods sold/i.test(erpText), "| HAS STOCK TAKE:", /Stock take/i.test(erpText));
console.log("ERP TAIL:", erpText.slice(0, 900));

await browser.close();
