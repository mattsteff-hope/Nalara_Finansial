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
await page.waitForTimeout(2000);
await page.getByRole("button", { name: "Invoices", exact: true }).first().click();
await page.waitForTimeout(4000);

// open the Customers <details> block
const summary = page.locator("details summary").filter({ hasText: "Customers" }).first();
if (await summary.count()) {
  await summary.click();
  await page.waitForTimeout(1500);
  console.log("customer block opened");
}
const nameInput = page.locator("#customerId-name");
if (await nameInput.count()) {
  await nameInput.fill("Nalara Attachment Test");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.waitForTimeout(5000);
  console.log("after add:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 800));
}
const details = await page.locator("details").evaluateAll((els) => els.map((d) => ({ open: d.open, text: d.textContent?.slice(0, 60) })));
console.log("details:", JSON.stringify(details));
const fields = await page.locator("input, select, textarea").evaluateAll((els) =>
  els.map((el) => ({ tag: el.tagName, name: el.getAttribute("name"), id: el.id, placeholder: el.getAttribute("placeholder"), type: el.getAttribute("type") })),
);
console.log("fields:", JSON.stringify(fields).slice(0, 3500));
console.log("buttons:", JSON.stringify((await page.getByRole("button").allTextContents()).slice(-12)));
await page.screenshot({ path: `${dir}/p6-02-invoice-form.png`, fullPage: true });
await browser.close();
