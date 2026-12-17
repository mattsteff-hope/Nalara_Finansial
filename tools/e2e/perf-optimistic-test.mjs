import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(11000);
await page.goto("https://pos.nalarafinansial.com/pin", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(1000);
await page.getByRole("button", { name: /Ayu/ }).first().click();
for (const d of "4173") { await page.getByRole("button", { name: d, exact: true }).first().click(); await page.waitForTimeout(150); }
await page.getByRole("button", { name: /Masuk|Sign in|Login/i }).first().click();
await page.waitForTimeout(7000);
await page.getByRole("link", { name: "Lantai & pesanan" }).first().click();
await page.waitForTimeout(600);
// clean up any leftover open tab first
const leftover = page.locator("a[href^='/floor/']").first();
if (await leftover.count()) {
  await leftover.click();
  await page.waitForTimeout(3500);
  const c = page.getByRole("button", { name: /Cancel tab/i }).first();
  if (await c.count() && !(await c.isDisabled().catch(() => true))) { await c.click(); await page.waitForTimeout(2500); console.log("leftover tab cancelled"); }
  await page.goto("https://pos.nalarafinansial.com/?tab=floor", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1200);
}
await page.getByRole("button", { name: /Ketik untuk buka/i }).first().click();
await page.waitForURL(/\/floor\/\d+/, { timeout: 30000 });
const item = page.locator("button").filter({ hasText: "Nasi Goreng Jawa" }).first();
await item.waitFor({ timeout: 15000 });
await page.waitForTimeout(900);
const t0 = Date.now();
await item.click();
await page.getByText(/× Nasi Goreng Jawa/).first().waitFor({ timeout: 10000 });
console.log("optimistic line visible:", Date.now() - t0, "ms");
await page.waitForTimeout(5000);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("persisted line:", /× Nasi Goreng Jawa/.test(text), "| saving badge gone:", !text.includes("Menyimpan…"));
const cancel = page.getByRole("button", { name: /Cancel tab/i }).first();
if (await cancel.count() && !(await cancel.isDisabled().catch(() => true))) { await cancel.click(); await page.waitForTimeout(3000); console.log("test tab cancelled"); } else { console.log("cancel disabled?"); }
await browser.close();
