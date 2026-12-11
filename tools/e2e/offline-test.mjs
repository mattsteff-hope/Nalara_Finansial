import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3500);

const sw = await page.evaluate(async () => {
  const regs = await navigator.serviceWorker.getRegistrations();
  return regs.length;
});
const manifest = await page.locator('link[rel="manifest"]').count();
console.log("service workers:", sw, "| manifest:", manifest);

// draft persistence: add an item, reload, cart should survive
await page.getByRole("button", { name: /Nasi Goreng Spesial/ }).first().click();
await page.waitForTimeout(1200);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(3000);
const cartText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("draft restored after reload:", cartText.includes("Nasi Goreng Spesial") && cartText.includes("item"));

// choose a deposit account so the form is submittable
const deposit = page.locator('select[name="depositAccountId"]').first();
const options = await deposit.locator("option").evaluateAll((els) => els.map((el) => ({ value: el.value, text: el.textContent })));
const cash = options.find((option) => option.text.includes("1101"));
if (cash) await deposit.selectOption(cash.value);

// go offline: banner + queued sale
await context.setOffline(true);
await page.waitForTimeout(1500);
const banner = (await page.locator("body").innerText()).includes("Mode offline");
console.log("offline banner:", banner);
await page.screenshot({ path: `${dir}/p12-01-offline-banner.png`, fullPage: true });
await page.getByRole("button", { name: /Complete Sale/i }).first().click();
await page.waitForTimeout(2000);
const after = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("offline queued note:", after.includes("disimpan offline"), "| queue text:", after.includes("Kirim antrean offline"));
const queued = await page.evaluate(() => JSON.parse(localStorage.getItem("nalara-pos-offline-queue") ?? "[]").length);
console.log("queued sales in storage:", queued);

// clean the queue and restore connectivity
await page.evaluate(() => localStorage.removeItem("nalara-pos-offline-queue"));
await context.setOffline(false);
await browser.close();
