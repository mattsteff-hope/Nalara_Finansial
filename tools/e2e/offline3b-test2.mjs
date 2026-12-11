import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(14000);
await page.goto("https://pos.nalarafinansial.com/?tab=floor", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(4000);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("floor loaded:", text.includes("Ketik untuk buka") || text.includes("Lantai"));
const avail = page.getByRole("button", { name: /Ketik untuk buka/i }).first();
console.log("available tables:", await avail.count());
if (await avail.count()) {
  await avail.click();
  await page.waitForTimeout(5500);
  await page.getByRole("button", { name: /Nasi Goreng Jawa/i }).first().click();
  await page.waitForTimeout(3000);
  let body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("line present:", /× Nasi Goreng Jawa/.test(body));
  await context.setOffline(true);
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "✕" }).first().click();
  await page.waitForTimeout(1500);
  const ops = await page.evaluate(() => JSON.parse(localStorage.getItem("nalara-pos-offline-ops") ?? "[]"));
  console.log("removeLine queued:", ops.some((o) => o.type === "removeLine"));
  await context.setOffline(false);
  await page.waitForTimeout(8000);
  body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  const remaining = await page.evaluate(() => JSON.parse(localStorage.getItem("nalara-pos-offline-ops") ?? "[]").length);
  console.log("after sync — outbox:", remaining, "| line removed:", !/× Nasi Goreng Jawa/.test(body));
  const cancel = page.getByRole("button", { name: /Cancel tab/i }).first();
  if (await cancel.count() && !(await cancel.isDisabled().catch(() => true))) { await cancel.click(); await page.waitForTimeout(4000); console.log("tab cancelled"); }
}
await browser.close();
