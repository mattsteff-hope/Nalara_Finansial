import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://pos.nalarafinansial.com/?tab=floor", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(4000);
const logoOk = await page.locator('aside img[alt="Nalara POS"]').first().evaluate((el) => el.complete && el.naturalWidth > 0).catch(() => false);
console.log("logo loaded:", logoOk);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("cards:", text.includes("Kosong"), "| zones:", text.includes("Semua zona"), "| takeaway:", text.includes("Buat bawa pulang") || text.includes("New takeaway tab"));
await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p10-06-floor-cards.png", fullPage: true });
// dark
const toggle = page.getByRole("button", { name: "Mode gelap" }).first();
if (await toggle.count()) await toggle.click();
await page.waitForTimeout(1000);
await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p10-07-floor-cards-dark.png", fullPage: true });
if (await toggle.count()) { const light = page.getByRole("button", { name: "Mode terang" }).first(); if (await light.count()) await light.click(); }
await browser.close();
