import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

// Forgot-password flow exercises the real Resend integration in the ERP app.
await page.goto("https://erp.nalarafinansial.com/forgot-password", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
console.log("forgot-password page:", page.url());
const emailInput = page.locator('input[type="email"], input[name="email"]').first();
if (await emailInput.count()) {
  await emailInput.fill(email);
  const submit = page.getByRole("button", { name: /send|reset/i }).first();
  if (await submit.count()) {
    await submit.click();
    await page.waitForTimeout(8000);
    console.log("after submit:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 400));
  } else {
    console.log("submit button missing; buttons:", JSON.stringify(await page.getByRole("button").allTextContents()));
  }
} else {
  console.log("email input missing:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300));
}

await browser.close();
