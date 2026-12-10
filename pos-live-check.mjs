import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);

console.log("=== terminal ===");
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(4000);
let text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("terminal has Complete Sale:", text.includes("Complete Sale"), "| Floor tab:", text.includes("Floor"), "| Kitchen link:", text.includes("Kitchen Display"));
console.log("quick buttons:", JSON.stringify((await page.getByRole("button").allTextContents()).slice(0, 18)));

console.log("=== floor / waiter ===");
await page.getByRole("button", { name: "Floor", exact: true }).first().click();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${dir}/p6-07-floor.png`, fullPage: true });
const floorText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("floor text:", floorText.slice(0, 500));
await page.getByRole("button", { name: /New takeaway tab/i }).first().click();
await page.waitForTimeout(7000);
const tabText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("tab:", page.url());
console.log("tab has Send to kitchen:", tabText.includes("Send to kitchen"), "| Split:", tabText.includes("Split selected"), "| Complete Sale:", tabText.includes("Complete Sale"), "| Merge:", tabText.includes("Merge"));
await page.screenshot({ path: `${dir}/p6-08-waiter-tab.png`, fullPage: true });
// leave a clean state: cancel the empty tab
const cancel = page.getByRole("button", { name: /Cancel tab/i }).first();
if (await cancel.count()) {
  await cancel.click();
  await page.waitForTimeout(4000);
  console.log("empty tab cancelled");
}

console.log("=== kitchen ===");
await page.goto("https://pos.nalarafinansial.com/kitchen", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(4000);
text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("kitchen:", text.slice(0, 300));
await browser.close();
