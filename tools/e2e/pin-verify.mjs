import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });

async function pinLogin(name, pin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", process.env.TEST_EMAIL);
  await page.fill("#password", process.env.TEST_PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
  await page.goto("https://pos.nalarafinansial.com/pin", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: new RegExp(name) }).first().click();
  await page.waitForTimeout(800);
  for (const digit of pin) {
    await page.getByRole("button", { name: digit, exact: true }).first().click();
    await page.waitForTimeout(250);
  }
  await page.getByRole("button", { name: /Masuk|Sign in|Login/i }).first().click();
  await page.waitForTimeout(12000);
  const url = page.url();
  const text = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ");
  await context.close();
  return { url, hasName: text.includes(name), snippet: text.slice(0, 90) };
}

console.log("Ayu (Waiter):", JSON.stringify(await pinLogin("Ayu", "4173")));
console.log("Kholik (Manager):", JSON.stringify(await pinLogin("Kholik", "7052")));
console.log("Sofii (Kitchen):", JSON.stringify(await pinLogin("Sofii", "1964")));
await browser.close();
