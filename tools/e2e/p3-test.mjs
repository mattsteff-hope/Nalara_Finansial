import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

async function login() {
  await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
}
async function tab(name) {
  await page.getByRole("button", { name, exact: true }).first().click();
  await page.waitForTimeout(2500);
}

await login();
await page.goto("https://pos.nalarafinansial.com/reports?days=90&group=day", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${dir}/p3-01-sales-day.png`, fullPage: true });
console.log("SALES DAY:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 900));

await page.goto("https://pos.nalarafinansial.com/reports?days=90&group=category", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: `${dir}/p3-02-sales-category.png`, fullPage: true });
console.log("SALES CATEGORY:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 700));

await page.goto("https://pos.nalarafinansial.com/reports?days=90&group=item", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: `${dir}/p3-03-sales-item.png`, fullPage: true });

await tab("Margin");
await page.waitForTimeout(2500);
await page.screenshot({ path: `${dir}/p3-04-margin.png`, fullPage: true });
console.log("MARGIN:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 700));

await page.goto("https://pos.nalarafinansial.com/manager?days=30", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${dir}/p3-05-manager-90.png`, fullPage: true });
console.log("MANAGER 90:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 800));

await browser.close();
