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

await login("https://pos.nalarafinansial.com");
await page.goto("https://pos.nalarafinansial.com/inventory", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
const stockRows = await page.locator("table tbody tr").evaluateAll((rows) => rows.map((row) => Array.from(row.querySelectorAll("td")).map((c) => (c.textContent ?? "").trim())));
console.log("STOCK:", JSON.stringify(stockRows));

await page.getByRole("button", { name: "Movements", exact: true }).first().click();
await page.waitForTimeout(1500);
const movements = await page.locator("table tbody tr").evaluateAll((rows) => rows.slice(0, 6).map((row) => Array.from(row.querySelectorAll("td")).map((c) => (c.textContent ?? "").trim())));
console.log("MOVEMENTS:", JSON.stringify(movements));
await page.screenshot({ path: `${dir}/inv-08-movements.png`, fullPage: true });

await page.getByRole("button", { name: "Stock take", exact: true }).first().click();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${dir}/inv-09-count.png`, fullPage: true });
const takesText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("TAKES AREA:", takesText.slice(-400));

await login("https://erp.nalarafinansial.com");
await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(8000);
const journalTab = page.getByText("Journal Entries", { exact: true }).first();
if (await journalTab.count()) { await journalTab.click(); await page.waitForTimeout(6000); }
await page.screenshot({ path: `${dir}/inv-11-erp-journal.png`, fullPage: true });
const erpText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("ERP HAS COGS:", /Cost of goods sold/i.test(erpText), "| HAS STOCK TAKE:", /Stock take/i.test(erpText));
console.log("ERP JOURNAL TAIL:", erpText.slice(-900));

await browser.close();
