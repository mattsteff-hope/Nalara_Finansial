import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });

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

console.log("invoice text:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(-900));
console.log("details:", JSON.stringify(await page.locator("details").evaluateAll((els) => els.map((d) => ({ open: d.open, text: d.textContent?.slice(0, 100) })))));
console.log("attach buttons:", JSON.stringify(await page.locator("button").evaluateAll((els) => els.map((el) => el.textContent?.trim()).filter((t) => t && /attach|file|expand|view|detail/i.test(t)))));
console.log("file inputs:", await page.locator('input[type="file"]').count());
await browser.close();
