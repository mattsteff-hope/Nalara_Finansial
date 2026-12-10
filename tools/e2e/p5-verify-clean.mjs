import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
console.log("login:", page.url());

await page.goto("https://pos.nalarafinansial.com/inventory", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
await page.screenshot({ path: `${dir}/p5-01-inventory-clean.png`, fullPage: true });
console.log("inventory:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 350));

await page.goto("https://pos.nalarafinansial.com/manager?days=30", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: `${dir}/p5-02-manager-clean.png`, fullPage: true });
console.log("manager:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 350));

await page.goto("https://pos.nalarafinansial.com/reports?days=90&group=day", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(5000);
const reportText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("reports has imported history:", /2026-1[01]-\d\d/.test(reportText), "|", reportText.slice(0, 220));

await page.goto("https://pos.nalarafinansial.com/closing", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
console.log("closing:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300));

await browser.close();
