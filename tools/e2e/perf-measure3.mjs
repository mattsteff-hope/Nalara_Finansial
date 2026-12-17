import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(11000);
console.log("--- direct loads ---");
for (const path of ["/?tab=terminal", "/?tab=floor", "/?tab=menu", "/?tab=history", "/dashboard", "/inventory?outlet=2"]) {
  const t0 = Date.now();
  const res = await page.goto(`https://pos.nalarafinansial.com${path}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  const dom = Date.now() - t0;
  await page.waitForTimeout(150);
  const t1 = Date.now();
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  console.log(`${path}: status=${res?.status()} dom=${dom}ms idle=${Date.now() - t1}ms total=${Date.now() - t0}ms`);
}
// PIN as Ayu for client-side tab switching
await page.goto("https://pos.nalarafinansial.com/pin", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(1000);
await page.getByRole("button", { name: /Ayu/ }).first().click();
for (const d of "4173") { await page.getByRole("button", { name: d, exact: true }).first().click(); await page.waitForTimeout(150); }
await page.getByRole("button", { name: /Masuk|Sign in|Login/i }).first().click();
await page.waitForTimeout(8000);
console.log("--- sidebar clicks (client-side) ---");
async function clickMeasure(label, name, waitText) {
  const t0 = Date.now();
  await page.getByRole("link", { name, exact: name === "Kasir" }).first().click();
  let hit = false;
  try { await page.getByText(waitText, { exact: false }).first().waitFor({ timeout: 15000 }); hit = true; } catch {}
  console.log(`${label}: ${Date.now() - t0}ms hit=${hit} url=${page.url()}`);
}
await page.waitForTimeout(2000);
await clickMeasure("Kasir -> Lantai", "Lantai & pesanan", "Ketik untuk buka");
await clickMeasure("Lantai -> Riwayat", "Riwayat penjualan", "POS-");
await clickMeasure("Riwayat -> Kasir", "Kasir", "Current Order");
await clickMeasure("Kasir -> Lantai (again)", "Lantai & pesanan", "Ketik untuk buka");
await browser.close();
