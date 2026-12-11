import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3500);
for (const item of ["Nasi Goreng Spesial", "Es Jeruk Segar", "Tahu Crispy"]) {
  const button = page.getByRole("button", { name: new RegExp(item) }).first();
  if (await button.count()) { await button.click(); await page.waitForTimeout(900); }
}
const plus = page.getByRole("button", { name: "+", exact: true }).first();
await page.waitForTimeout(800);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("terminal:", text.includes("Pesanan sekarang") || text.includes("Current Order"), "| items:", text.includes("Nasi Goreng"), "| PB1:", text.includes("PB1"));
await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p11-03-terminal.png", fullPage: true });
const dark = page.getByRole("button", { name: "Mode gelap" }).first();
if (await dark.count()) { await dark.click(); await page.waitForTimeout(1000); await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p11-04-terminal-dark.png", fullPage: true }); }
await browser.close();
