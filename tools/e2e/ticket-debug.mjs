import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext();
const page = await context.newPage();
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(11000);
// open a table from floor API path directly? create via page UI quickly
await page.goto("https://pos.nalarafinansial.com/?tab=floor", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(1200);
await page.getByRole("button", { name: /Ketik untuk buka/i }).first().click();
await page.waitForURL(/\/floor\/\d+/, { timeout: 30000 });
await page.waitForTimeout(2500);
const url = page.url();
const res = await context.request.get(url);
const html = await res.text();
console.log("ticket:", url, "| status", res.status(), "| bytes", html.length, "| html has Ayam Goreng:", html.includes("Ayam Goreng"), "| html has Nasi Goreng Jawa:", html.includes("Nasi Goreng Jawa"));
const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("rendered has Ayam:", body.includes("Ayam"), "| rendered len:", body.length, "| snippet:", body.slice(250, 550));
// cleanup empty tab
const cancel = page.getByRole("button", { name: /Cancel tab/i }).first();
if (await cancel.count() && !(await cancel.isDisabled().catch(() => true))) { await cancel.click(); await page.waitForTimeout(2000); console.log("cancelled"); }
await browser.close();
