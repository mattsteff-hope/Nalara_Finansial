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
await page.waitForTimeout(500);
await page.getByRole("button", { name: /Ketik untuk buka/i }).first().click();
await page.waitForURL(/\/floor\/\d+/, { timeout: 30000 });
const item = page.locator("button").filter({ hasText: "Nasi Goreng Jawa" }).first();
await item.waitFor({ timeout: 15000 });
await page.waitForTimeout(800);
const t0 = Date.now();
await item.click();
await page.getByText(/× Nasi Goreng Jawa/).first().waitFor({ timeout: 10000 }).catch(() => {});
console.log("add line -> rendered:", Date.now() - t0, "ms");
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("line present:", /× Nasi Goreng Jawa/.test(text));
const send = page.getByRole("button", { name: /Send to kitchen/i }).first();
if (await send.count()) {
  const t1 = Date.now();
  await send.click();
  await page.getByText("DIKIRIM").first().waitFor({ timeout: 10000 }).catch(() => {});
  console.log("send to kitchen -> status:", Date.now() - t1, "ms");
}
const cancel = page.getByRole("button", { name: /Cancel tab/i }).first();
console.log("cancel disabled (has sent lines):", await cancel.isDisabled().catch(() => null));
await browser.close();
