import { chromium } from "@playwright/test";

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

await page.goto("https://pos.nalarafinansial.com/floor/8395", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
const deposit = page.locator('select[name="depositAccountId"]').first();
if (await deposit.count()) {
  const options = await deposit.locator("option").evaluateAll((els) => els.map((el) => ({ value: el.value, text: el.textContent ?? "" })));
  const cash = options.find((option) => option.text.includes("1101"));
  if (cash) await deposit.selectOption(cash.value);
}
const complete = page.getByRole("button", { name: /Complete Sale/i }).first();
if (await complete.count()) {
  await complete.click();
  await page.waitForTimeout(10000);
  console.log("settled ->", page.url());
} else {
  console.log("no settle button; body:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300));
}
await browser.close();
