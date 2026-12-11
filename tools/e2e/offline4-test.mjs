import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(14000);
await page.goto("https://pos.nalarafinansial.com/?tab=floor", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(4000);
const available = page.getByRole("button", { name: /Ketik untuk buka/i }).first();
console.log("available tables:", await available.count());
await context.setOffline(true);
await page.waitForTimeout(1000);
await available.click();
await page.waitForTimeout(1500);
const ops = await page.evaluate(() => JSON.parse(localStorage.getItem("nalara-pos-offline-ops") ?? "[]"));
console.log("openOrder queued:", ops.some((o) => o.type === "openOrder"), "| feedback:", (await page.locator("body").innerText()).includes("Dibuka offline"));
await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p17-01-offline-open-table.png", fullPage: true });
await context.setOffline(false);
await page.waitForTimeout(9000);
const remaining = await page.evaluate(() => JSON.parse(localStorage.getItem("nalara-pos-offline-ops") ?? "[]").length);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("outbox after sync:", remaining, "| floor now has occupied:", text.includes("Occupied") || text.includes("Rp "));
await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p17-02-open-table-synced.png", fullPage: true });
// find and cancel the newly opened empty tab
const occupiedCard = page.locator("a[href^='/floor/']").first();
if (await occupiedCard.count()) {
  await occupiedCard.click();
  await page.waitForTimeout(5000);
  const cancel = page.getByRole("button", { name: /Cancel tab/i }).first();
  if (await cancel.count() && !(await cancel.isDisabled().catch(() => true))) { await cancel.click(); await page.waitForTimeout(4000); console.log("empty tab cancelled"); }
}
await browser.close();
