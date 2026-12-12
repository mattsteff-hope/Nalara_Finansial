import { chromium } from "@playwright/test";
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/training/assets";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(14000);
// Setup tab (settings + staff PIN)
await page.goto("https://pos.nalarafinansial.com/?tab=setup", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3500);
await page.screenshot({ path: `${dir}/ui-setup.png`, fullPage: true });
// Menu & meja tab (tables form)
await page.goto("https://pos.nalarafinansial.com/?tab=menu", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3500);
const tablesSummary = page.locator("details summary").filter({ hasText: "Tables" }).first();
if (await tablesSummary.count()) { await tablesSummary.click(); await page.waitForTimeout(1000); }
await page.screenshot({ path: `${dir}/ui-tables.png`, fullPage: true });
// floor layout editor
await page.goto("https://pos.nalarafinansial.com/floor-layout?outlet=2", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3500);
await page.screenshot({ path: `${dir}/ui-floor-layout.png`, fullPage: true });
// terminal print buttons (ticket/sales)
await page.goto("https://pos.nalarafinansial.com/?tab=history", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: `${dir}/ui-history.png`, fullPage: true });
await browser.close();
console.log("setup screenshots captured");
