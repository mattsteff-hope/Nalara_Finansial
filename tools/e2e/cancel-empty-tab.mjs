import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);

await page.goto("https://pos.nalarafinansial.com/floor/8397", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4500);
const cancel = page.getByRole("button", { name: /Cancel tab/i }).first();
console.log("cancel disabled:", await cancel.isDisabled().catch(() => "missing"));
await cancel.click();
await page.waitForTimeout(7000);
console.log("after cancel url:", page.url());
console.log("after cancel text:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 260));

await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "Floor", exact: true }).first().click();
await page.waitForTimeout(2500);
const floorText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("floor:", floorText.slice(0, 420));
await page.screenshot({ path: `${dir}/p6-09-floor-clean.png`, fullPage: true });

await page.goto("https://pos.nalarafinansial.com/kitchen", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
console.log("kitchen:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300));
await browser.close();
