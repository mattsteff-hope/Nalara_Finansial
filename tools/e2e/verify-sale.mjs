import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

async function login(base) {
  await page.goto(`${base}/login`, { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForTimeout(15000);
}

await login("https://pos.nalarafinansial.com");
const salesTab = page.getByRole("link", { name: "Sales History", exact: true }).first();
if (await salesTab.count()) await salesTab.click(); else await page.getByRole("button", { name: "Sales History", exact: true }).first().click();
await page.waitForTimeout(6000);
await page.screenshot({ path: `${dir}/e2e-04-sales-history.png` });
console.log("POS sales history:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 500));

await login("https://erp.nalarafinansial.com");
await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(9000);
const journalTab = page.getByText("Journal Entries", { exact: false }).first();
if (await journalTab.count()) { await journalTab.click(); await page.waitForTimeout(7000); }
await page.screenshot({ path: `${dir}/e2e-05-erp-journal.png` });
console.log("ERP accounting:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 900));

await browser.close();
