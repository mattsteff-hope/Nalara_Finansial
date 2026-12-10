import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);

// add one line so the empty tab can be cancelled (Cancel is only enabled when every line is New)
await page.goto("https://pos.nalarafinansial.com/floor/8397", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
const item = page.getByRole("button", { name: /Nasi Goreng Spesial/ }).first();
if (await item.count()) { await item.click(); await page.waitForTimeout(3500); }
const cancel = page.getByRole("button", { name: /Cancel tab/i }).first();
console.log("cancel disabled:", await cancel.isDisabled().catch(() => "n/a"));
if (!(await cancel.isDisabled().catch(() => true))) {
  await cancel.click();
  await page.waitForTimeout(6000);
  console.log("cancelled ->", page.url());
} else {
  console.log("cancel still disabled");
}

await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "Floor", exact: true }).first().click();
await page.waitForTimeout(2500);
console.log("floor after cleanup:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 420));

await page.goto("https://pos.nalarafinansial.com/kitchen", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
console.log("kitchen:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 260));
await browser.close();
