import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 300)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(15000);
console.log("logged in, url:", page.url());

await page.getByText("Nasi Goreng Spesial", { exact: false }).first().click();
await page.waitForTimeout(3000);
const tableInput = page.locator('input[placeholder*="Table 4"]').first();
if (await tableInput.count()) await tableInput.fill("Table 1");
const selects = page.locator("select");
const count = await selects.count();
for (let index = 0; index < count; index += 1) {
  const options = await selects.nth(index).locator("option").allTextContents();
  if (options.some((o) => o.includes("1101 Cash"))) {
    await selects.nth(index).selectOption({ label: "1101 Cash" }).catch(() => {});
    break;
  }
}
await page.waitForTimeout(1000);
await page.screenshot({ path: `${dir}/sale-replay-before.png` });
const complete = page.getByRole("button", { name: /Complete Sale/i }).first();
console.log("complete button count:", await complete.count());
await complete.click();
await page.waitForTimeout(12000);
console.log("after sale url:", page.url());
console.log("body:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 500));
await page.screenshot({ path: `${dir}/sale-replay-after.png` });
await browser.close();
