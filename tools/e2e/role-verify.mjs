import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });

async function withPin(name, pin, fn) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", process.env.TEST_EMAIL);
  await page.fill("#password", process.env.TEST_PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
  await page.goto("https://pos.nalarafinansial.com/pin", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: new RegExp(name) }).first().click();
  for (const d of pin) { await page.getByRole("button", { name: d, exact: true }).first().click(); await page.waitForTimeout(200); }
  await page.getByRole("button", { name: /Masuk|Sign in|Login/i }).first().click();
  await page.waitForTimeout(12000);
  const result = await fn(page);
  await context.close();
  return result;
}

const kholik = await withPin("Kholik", "7052", async (page) => {
  let text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  const nav = { url: page.url(), dasbor: text.includes("Dasbor pemilik"), kasir: text.includes("Kasir"), riwayat: text.includes("Riwayat penjualan"), shift: text.includes("Shift kasir"), laporan: text.includes("Laporan"), stok: text.includes("Stok gudang"), hariIni: text.includes("Hari ini ·") };
  const redirects = {};
  for (const path of ["/dashboard", "/reports?outlet=2", "/closing?outlet=2", "/shift"]) {
    await page.goto(`https://pos.nalarafinansial.com${path}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(2500);
    redirects[path] = new URL(page.url()).pathname + new URL(page.url()).search;
  }
  await page.goto("https://pos.nalarafinansial.com/inventory?outlet=2", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(2000);
  const stockOk = (await page.locator("body").innerText()).includes("Stok") || page.url().includes("inventory");
  return { nav, redirects, stockOk, stockUrl: page.url() };
});
console.log("KHOLIK:", JSON.stringify(kholik));

const jani = await withPin("Jani", "5093", async (page) => {
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  return { url: page.url(), dashboard: text.includes("Dasbor pemilik") };
});
console.log("JANI:", JSON.stringify(jani));

const ayu = await withPin("Ayu", "4173", async (page) => {
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  return { url: page.url(), hariIni: text.includes("Hari ini ·"), laporan: text.includes("Laporan"), name: text.includes("Ayu") };
});
console.log("AYU:", JSON.stringify(ayu));
await browser.close();
