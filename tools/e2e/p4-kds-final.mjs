import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

async function login() {
  await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
}
async function settle(orderUrl) {
  await page.goto(orderUrl, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(3500);
  const deposit = page.locator('select[name="depositAccountId"]').first();
  if (await deposit.count()) {
    const options = await deposit.locator("option").evaluateAll((els) => els.map((el) => ({ value: el.value, text: el.textContent ?? "" })));
    const cash = options.find((option) => option.text.includes("1101"));
    if (cash) await deposit.selectOption(cash.value);
  }
  const complete = page.getByRole("button", { name: /Complete Sale/i }).first();
  if (await complete.count()) { await complete.click(); await page.waitForTimeout(9000); console.log("settled", orderUrl); }
}

await login();
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "Floor", exact: true }).first().click();
await page.waitForTimeout(1500);
await page.getByRole("button", { name: /New takeaway tab/i }).first().click();
await page.waitForTimeout(8000);
const orderUrl = page.url();
for (const itemName of ["Nasi Goreng Spesial", "Es Jeruk Segar", "Tahu Crispy", "Pisang Goreng"]) {
  const button = page.getByRole("button", { name: new RegExp(itemName) }).first();
  if (await button.count()) { await button.click(); await page.waitForTimeout(3000); }
}
const send = page.getByRole("button", { name: /Send.*kitchen/i }).first();
if (await send.count()) { await send.click(); await page.waitForTimeout(6000); }

await page.goto("https://pos.nalarafinansial.com/kitchen", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: `${dir}/p4-04-kds.png`, fullPage: true });
console.log("KDS:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 450));
const barTab = page.getByRole("button", { name: "Bar", exact: true }).first();
if (await barTab.count()) {
  await barTab.click();
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${dir}/p4-05-kds-bar.png`, fullPage: true });
}

await settle(orderUrl);
await browser.close();
