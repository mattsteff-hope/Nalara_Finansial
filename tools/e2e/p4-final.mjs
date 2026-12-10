import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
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

// open a takeaway tab: the menu should now be the short real menu only
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3500);
await page.getByRole("button", { name: "Floor", exact: true }).first().click();
await page.waitForTimeout(1500);
await page.getByRole("button", { name: /New takeaway tab/i }).first().click();
await page.waitForTimeout(8000);
const firstOrderUrl = page.url();
console.log("first tab:", firstOrderUrl);
const menuButtons = await page.getByRole("button").allTextContents();
console.log("ticket menu buttons sample:", JSON.stringify(menuButtons.slice(0, 25)));
await page.screenshot({ path: `${dir}/p4-03-ticket.png`, fullPage: true });

for (const itemName of ["Nasi Goreng Spesial", "Es Jeruk Segar", "Tahu Crispy"]) {
  const button = page.getByRole("button", { name: new RegExp(itemName) }).first();
  if (await button.count()) { await button.click(); await page.waitForTimeout(3200); console.log("added", itemName); }
  else console.log("missing", itemName);
}
const send = page.getByRole("button", { name: /Send.*kitchen/i }).first();
if (await send.count()) { await send.click(); await page.waitForTimeout(6000); }
await page.screenshot({ path: `${dir}/p4-03-ticket-sent.png`, fullPage: true });

// KDS: stations + courses
await page.goto("https://pos.nalarafinansial.com/kitchen", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: `${dir}/p4-04-kds.png`, fullPage: true });
console.log("KDS:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 500));
const barTab = page.getByRole("button", { name: "Bar", exact: true }).first();
if (await barTab.count()) {
  await barTab.click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${dir}/p4-05-kds-bar.png`, fullPage: true });
}

// merge: second tab into the first
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "Floor", exact: true }).first().click();
await page.waitForTimeout(1500);
await page.getByRole("button", { name: /New takeaway tab/i }).first().click();
await page.waitForTimeout(7000);
const secondOrderUrl = page.url();
console.log("second tab:", secondOrderUrl);
const secondAdd = page.getByRole("button", { name: /Es Jeruk Segar/ }).first();
if (await secondAdd.count()) { await secondAdd.click(); await page.waitForTimeout(3500); }

await page.goto(firstOrderUrl, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
const mergeSelect = page.locator('select[name="targetOrderId"]').first();
if (await mergeSelect.count()) {
  await mergeSelect.selectOption({ index: 1 });
  await page.screenshot({ path: `${dir}/p4-06-merge-form.png`, fullPage: true });
  await page.getByRole("button", { name: /Merge tabs/i }).click();
  await page.waitForTimeout(9000);
  console.log("merged into:", page.url());
  await page.screenshot({ path: `${dir}/p4-07-merged.png`, fullPage: true });
}

await browser.close();
