import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 300)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://pos.nalarafinansial.com/inventory", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
await page.getByRole("button", { name: "Stock take", exact: true }).first().click();
await page.waitForTimeout(2000);
await page.getByLabel("Rice (gram) Counted").fill("9750");
await page.locator("#takeMemo").fill("P1 test count");
console.log("submitting stock take...");
await page.getByRole("button", { name: "Post stock take" }).click();
await page.waitForTimeout(12000);
console.log("url:", page.url());
console.log("body:", (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 400));
await browser.close();
