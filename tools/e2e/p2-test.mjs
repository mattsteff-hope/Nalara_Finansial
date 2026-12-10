import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

async function login(base) {
  await page.goto(`${base}/login`, { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
}

await login("https://pos.nalarafinansial.com");
await page.goto(`https://pos.nalarafinansial.com/closing?date=${today}`, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(5000);
const closingText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("CLOSING PAGE:", closingText.slice(0, 700));
await page.screenshot({ path: `${dir}/p2-01-closing.png`, fullPage: true });

const counted = page.locator("#countedCash");
if (await counted.count()) {
  await page.locator("#openingFloat").fill("0");
  await counted.fill("34500");
  await page.locator("#checkedBy").fill("Apiy");
  await page.locator("#closeMemo").fill("P2 test close");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dir}/p2-02-closing-form.png`, fullPage: true });
  await page.getByRole("button", { name: "Close the day" }).click();
  await page.waitForTimeout(10000);
  console.log("AFTER CLOSE URL:", page.url());
  console.log("AFTER CLOSE:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(-700));
  await page.screenshot({ path: `${dir}/p2-03-closed.png`, fullPage: true });
} else {
  console.log("countedCash input not found (already closed?)");
}

await page.goto("https://pos.nalarafinansial.com/manager?days=7", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${dir}/p2-04-manager.png`, fullPage: true });
console.log("MANAGER:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 900));

await login("https://erp.nalarafinansial.com");
await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(8000);
const journalTab = page.getByText("Journal Entries", { exact: true }).first();
if (await journalTab.count()) { await journalTab.click(); await page.waitForTimeout(6000); }
await page.screenshot({ path: `${dir}/p2-05-erp-journal.png`, fullPage: true });
const erpText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("ERP HAS OVER/SHORT:", /Cash over\/short/i.test(erpText));
console.log("ERP TAIL:", erpText.slice(-600));

await browser.close();
