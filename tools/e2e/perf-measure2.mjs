import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
console.log("--- direct loads (fresh navigation) ---");
for (const path of ["/?tab=terminal", "/?tab=floor", "/?tab=menu", "/?tab=setup", "/?tab=history", "/dashboard", "/kitchen", "/inventory?outlet=2"]) {
  const t0 = Date.now();
  const res = await page.goto(`https://pos.nalarafinansial.com${path}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  const dom = Date.now() - t0;
  await page.waitForTimeout(150);
  const t1 = Date.now();
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  console.log(`${path}: status=${res?.status()} dom=${dom}ms idle=${Date.now() - t1}ms total=${Date.now() - t0}ms`);
}
// PIN login as Ayu to test real sidebar clicks (waiter: terminal/floor/history)
await page.goto("https://pos.nalarafinansial.com/pin", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(1200);
await page.getByRole("button", { name: /Ayu/ }).first().click();
for (const d of "4173") { await page.getByRole("button", { name: d, exact: true }).first().click(); await page.waitForTimeout(150); }
await page.getByRole("button", { name: /Masuk|Sign in|Login/i }).first().click();
await page.waitForTimeout(9000);
console.log("--- sidebar clicks as waiter (after prefetch warmup) ---");
await page.waitForTimeout(2500);
async function clickMeasure(label, locator, waitText) {
  const t0 = Date.now();
  await locator.click();
  await page.getByText(waitText, { exact: false }).first().waitFor({ timeout: 30000 }).catch(() => {});
  console.log(`${label}: ${Date.now() - t0}ms (url=${page.url()})`);
}
await clickMeasure("Kasir -> Lantai", page.getByRole("link", { name: "Lantai & pesanan" }).first(), "Ketik untuk buka");
await clickMeasure("Lantai -> Riwayat", page.getByRole("link", { name: "Riwayat penjualan" }).first(), "Riwayat");
await clickMeasure("Riwayat -> Kasir", page.getByRole("link", { name: "Kasir", exact: true }).first(), "Current Order");
await browser.close();
