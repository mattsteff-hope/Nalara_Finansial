import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1300 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://pos.nalarafinansial.com/dashboard?outlet=2&days=7", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(4000);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("historical panel:", text.includes("Performa historis"), "| top historical:", text.includes("Menu terlaris historis"), "| csv link:", text.includes("Unduh CSV"), "| typo fixed:", !text.includes("dashor"));
await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p14-01-owner-dashboard.png", fullPage: true });
const csv = await page.request.get("https://pos.nalarafinansial.com/dashboard/export?outlet=2&days=7");
const body = await csv.text();
console.log("CSV:", csv.status(), "| header ok:", body.includes("Tanggal,Omzet"), "| bytes:", body.length);
const dark = page.getByRole("button", { name: "Mode gelap" }).first();
if (await dark.count()) { await dark.click(); await page.waitForTimeout(900); await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p14-02-owner-dashboard-dark.png", fullPage: true }); }
await browser.close();
