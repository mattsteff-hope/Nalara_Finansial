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
for (let attempt = 0; attempt < 4; attempt += 1) {
  await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(3000);
  if (!(await page.locator("body").innerText()).includes("Worker exceeded")) break;
}
await page.getByRole("button", { name: "Sales", exact: true }).first().click();
await page.waitForTimeout(2000);
await page.getByRole("button", { name: "Invoices", exact: true }).first().click();
await page.waitForTimeout(4500);
console.log("text:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 700));
const summary = page.locator("details summary").first();
if (await summary.count()) {
  await summary.click();
  await page.waitForTimeout(1500);
  const options = await page.locator("select option").evaluateAll((els) => els.map((el) => ({ value: el.value, text: el.textContent })));
  console.log("select options:", JSON.stringify(options).slice(0, 1200));
  const fields = await page.locator("input, select, textarea").evaluateAll((els) =>
    els.map((el) => ({ tag: el.tagName, name: el.getAttribute("name"), id: el.id, placeholder: el.getAttribute("placeholder"), type: el.getAttribute("type") })),
  );
  console.log("fields:", JSON.stringify(fields).slice(0, 3000));
}
await page.screenshot({ path: `${dir}/p6-03-invoices-open.png`, fullPage: true });
await browser.close();
