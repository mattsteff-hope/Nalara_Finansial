import { chromium } from "@playwright/test";
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/training/assets";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(14000);
await page.goto("https://pos.nalarafinansial.com/?tab=setup", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
const settings = page.locator("details").filter({ hasText: "POS settings" }).first();
if (await settings.count()) { if (!(await settings.evaluate((el) => el.open))) await settings.locator("summary").click(); await page.waitForTimeout(600); await settings.screenshot({ path: `${dir}/ui-pos-settings.png` }); }
const pins = page.locator("details").filter({ hasText: "Staff PINs" }).first();
if (await pins.count()) { if (!(await pins.evaluate((el) => el.open))) await pins.locator("summary").click(); await page.waitForTimeout(600); await pins.screenshot({ path: `${dir}/ui-staff-pins.png` }); }
await page.goto("https://pos.nalarafinansial.com/?tab=menu", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
const tables = page.locator("details").filter({ hasText: "Tables" }).first();
if (await tables.count()) { if (!(await tables.evaluate((el) => el.open))) await tables.locator("summary").click(); await page.waitForTimeout(600); await tables.screenshot({ path: `${dir}/ui-tables-form.png` }); }
await page.goto("https://pos.nalarafinansial.com/floor-layout?outlet=2", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: `${dir}/ui-floor-editor.png`, fullPage: true });
await browser.close();
console.log("targeted screenshots captured");
