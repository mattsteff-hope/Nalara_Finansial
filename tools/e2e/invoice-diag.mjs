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
for (let attempt = 0; attempt < 3; attempt += 1) {
  await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(2500);
  if (!(await page.locator("body").innerText()).includes("Worker exceeded")) break;
}
await page.getByRole("button", { name: "Sales", exact: true }).first().click();
await page.waitForTimeout(2000);
await page.getByRole("button", { name: "Invoices", exact: true }).first().click();
await page.waitForTimeout(4000);

const info = await page.evaluate(() => {
  const input = document.querySelector("#customerId-name");
  const chain = [];
  let node = input;
  while (node && chain.length < 12) {
    const style = window.getComputedStyle(node);
    chain.push(`${node.tagName}#${node.id || ""}.${(node.className || "").toString().slice(0, 60)} display=${style.display} visibility=${style.visibility} hidden=${node.hidden}`);
    node = node.parentElement;
  }
  const details = Array.from(document.querySelectorAll("details")).map((d) => ({ open: d.open, text: d.textContent?.slice(0, 80) }));
  const customerButtons = Array.from(document.querySelectorAll("button")).filter((b) => /customer/i.test(b.textContent || "")).map((b) => ({ text: b.textContent?.trim(), visible: b.offsetParent !== null }));
  return { chain, details, customerButtons };
});
console.log(JSON.stringify(info, null, 1).slice(0, 2500));
await browser.close();
