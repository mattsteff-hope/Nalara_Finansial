import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });

async function pin(name, pin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", process.env.TEST_EMAIL);
  await page.fill("#password", process.env.TEST_PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
  await page.goto("https://pos.nalarafinansial.com/pin", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: new RegExp(name) }).first().click();
  for (const d of pin) { await page.getByRole("button", { name: d, exact: true }).first().click(); await page.waitForTimeout(180); }
  await page.getByRole("button", { name: /Masuk|Sign in|Login/i }).first().click();
  await page.waitForTimeout(12000);
  return { context, page };
}

function links(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll("a")).map((a) => a.getAttribute("href")).filter(Boolean));
}

const k = await pin("Kholik", "7052");
const kLinks = await links(k.page);
const kText = (await k.page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("KHOLIK url:", k.page.url());
console.log("has dashboard/kasir/history/shift/reports/closing:", ["/dashboard", "/?tab=terminal", "/?tab=history", "/shift", "/reports", "/closing"].map((h) => kLinks.some((l) => l.startsWith(h))));
console.log("has stock/menu/setup/kitchen:", ["/inventory", "/?tab=menu", "/?tab=setup", "/kitchen"].map((h) => kLinks.some((l) => l.startsWith(h))));
console.log("today pill visible:", kText.includes("Hari ini ·"));
await k.context.close();

const a = await pin("Ayu", "4173");
const aText = (await a.page.locator("body").innerText()).replace(/\s+/g, " ");
const aLinks = await links(a.page);
console.log("AYU url:", a.page.url(), "| today pill:", aText.includes("Hari ini ·"), "| reports link:", aLinks.some((l) => l.startsWith("/reports")), "| dashboard link:", aLinks.some((l) => l.startsWith("/dashboard")));
await a.context.close();

const j = await pin("Jani", "5093");
console.log("JANI url:", j.page.url(), "| dashboard:", (await j.page.locator("body").innerText()).includes("Dasbor pemilik"));
await j.context.close();
await browser.close();
