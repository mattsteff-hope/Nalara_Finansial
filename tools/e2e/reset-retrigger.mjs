import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

await page.goto("https://erp.nalarafinansial.com/forgot-password", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2500);
const emailInput = page.locator('input[type="email"], input[name="email"]').first();
await emailInput.fill(email);
await page.getByRole("button", { name: /send|reset/i }).first().click();
await page.waitForTimeout(8000);
console.log("forgot-password:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300));
await browser.close();
