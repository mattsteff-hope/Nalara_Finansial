import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 1100 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);

await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "Sales History", exact: true }).first().click();
await page.waitForTimeout(3000);
const firstOrder = page.locator("div.rounded-lg.border.border-border > button").first();
if (await firstOrder.count()) {
  await firstOrder.click();
  await page.waitForTimeout(1500);
}
const printLink = page.locator('a[href^="/print/"]').first();
if (!(await printLink.count())) {
  console.log("no print link found in sales history");
} else {
  const href = await printLink.getAttribute("href");
  console.log("print link:", href);
  await page.goto(`https://pos.nalarafinansial.com${href}?noprint=1`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(2000);
  const receiptText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("receipt:", receiptText.slice(0, 260));
  await page.screenshot({ path: `${dir}/p7-05-receipt-print.png`, fullPage: true });

  await page.goto(`https://pos.nalarafinansial.com${href}?type=kitchen&noprint=1`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(2000);
  const kitchenText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("kitchen ticket:", kitchenText.slice(0, 200));
  await page.screenshot({ path: `${dir}/p7-06-kitchen-ticket.png`, fullPage: true });
}
await browser.close();
