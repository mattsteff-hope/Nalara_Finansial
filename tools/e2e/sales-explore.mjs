import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://erp.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);

for (let attempt = 0; attempt < 3; attempt += 1) {
  await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(2500);
  if (!(await page.locator("body").innerText()).includes("Worker exceeded")) break;
}
await page.getByRole("button", { name: "Sales", exact: true }).first().click();
await page.waitForTimeout(2500);
await page.getByRole("button", { name: "Invoices", exact: true }).first().click();
await page.waitForTimeout(4500);
await page.screenshot({ path: `${dir}/p6-01-sales.png`, fullPage: true });
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("sales text:", text.slice(0, 900));
console.log("buttons:", JSON.stringify((await page.getByRole("button").allTextContents()).slice(0, 30)));
const fields = await page.locator("input, select, textarea").evaluateAll((els) => els.map((el) => ({ tag: el.tagName, name: el.getAttribute("name"), id: el.id, placeholder: el.getAttribute("placeholder"), type: el.getAttribute("type") })));
console.log("fields:", JSON.stringify(fields).slice(0, 2500));
const submits = await page.locator("input[type=submit], button").evaluateAll((els) => els.map((el) => ({ tag: el.tagName, text: (el.textContent||"").trim(), value: el.value, name: el.name })).filter((x) => x.text || x.value));
console.log("submits:", JSON.stringify(submits).slice(0, 2500));
await browser.close();
