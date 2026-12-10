import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

async function login(base) {
  await page.goto(`${base}/login`, { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
  return page.url();
}

console.log("=== POS ===");
console.log("login ->", await login("https://pos.nalarafinansial.com"));
for (const path of ["/", "/inventory", "/closing", "/manager", "/reports?days=90&group=day", "/kitchen"]) {
  const response = await page.goto(`https://pos.nalarafinansial.com${path}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(3500);
  const text = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ");
  const clean = /Inventory & stock|Day close|Manager|Reports|Kitchen Display|Point of Sale/.test(text);
  console.log(`${path} -> ${response ? response.status() : "?"} | ok=${clean} | ${text.slice(0, 110)}`);
}

console.log("=== ERP ===");
console.log("login ->", await login("https://erp.nalarafinansial.com"));
for (const path of ["/dashboard", "/dashboard/accounting", "/dashboard/inventory", "/dashboard/settings"]) {
  const response = await page.goto(`https://erp.nalarafinansial.com${path}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(3500);
  const text = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ");
  console.log(`${path} -> ${response ? response.status() : "?"} | ${text.slice(0, 110)}`);
}

console.log("=== cross-links on POS ===");
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
const links = await page.locator("a").evaluateAll((els) => els.map((el) => ({ text: el.textContent?.trim(), href: el.getAttribute("href") })).filter((l) => l.text));
console.log(JSON.stringify(links.filter((l) => l.href && (l.href.startsWith("/") || l.href.includes("erp"))).slice(0, 20)));

await browser.close();
