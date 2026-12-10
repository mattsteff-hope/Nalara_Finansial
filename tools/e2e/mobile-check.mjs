import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.screenshot({ path: `${dir}/mobile-01-login.png` });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(15000);
console.log("mobile after login:", page.url());
await page.screenshot({ path: `${dir}/mobile-02-terminal.png`, fullPage: true });

await page.goto("https://pos.nalarafinansial.com/kitchen", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${dir}/mobile-03-kitchen.png`, fullPage: true });
console.log("kitchen text:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 200));

await context.close();
await browser.close();
