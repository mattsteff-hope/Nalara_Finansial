import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://erp.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
for (let attempt = 0; attempt < 4; attempt += 1) {
  await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(3000);
  if (!(await page.locator("body").innerText()).includes("Worker exceeded")) break;
}
await page.getByRole("button", { name: "Sales", exact: true }).first().click();
await page.waitForTimeout(2000);
await page.getByRole("button", { name: "Invoices", exact: true }).first().click();
await page.waitForTimeout(4500);

await page.selectOption('select[name="customerId"]', { index: 1 });
await page.fill('input[name="issueDate"]', "2026-12-10");
await page.fill('input[name="dueDate"]', "2026-12-31");
await page.fill('input[name="memo"]', "Attachment test invoice");
await page.fill('input[name="lineDescription"]', "Test consulting service");
await page.fill('input[name="lineQuantity"]', "1");
await page.fill('input[name="lineUnitPrice"]', "100000");
const revenueSelect = page.locator('select[name="lineRevenueAccountId"]').first();
const revenueOptions = await revenueSelect.locator("option").evaluateAll((els) => els.map((el) => ({ value: el.value, text: el.textContent })));
const revenue = revenueOptions.find((option) => option.text.includes("4101"));
if (revenue) await revenueSelect.selectOption(revenue.value);

console.log("buttons before submit:", JSON.stringify((await page.getByRole("button").allTextContents()).slice(-12)));
const submit = page.getByRole("button", { name: /Issue invoice|Create invoice|Save invoice/i }).first();
if (await submit.count()) {
  await submit.click();
  await page.waitForTimeout(7000);
  console.log("after issue:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 700));
} else {
  console.log("submit button not found; buttons:", JSON.stringify(await page.getByRole("button").allTextContents()));
}
await page.screenshot({ path: `${dir}/p6-04-invoice-created.png`, fullPage: true });
await browser.close();
