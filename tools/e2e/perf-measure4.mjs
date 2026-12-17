import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(11000);
console.log("--- TTFB (warm) ---");
for (const path of ["/?tab=terminal", "/?tab=floor", "/dashboard", "/kitchen", "/inventory?outlet=2"]) {
  const t0 = Date.now();
  const res = await context.request.get(`https://pos.nalarafinansial.com${path}`, { timeout: 60000 });
  await res.body();
  console.log(`${path}: ttfb=${Date.now() - t0}ms bytes=${res.headers()["content-length"] ?? "?"}`);
}
console.log("--- direct page loads ---");
for (const path of ["/?tab=terminal", "/?tab=floor", "/?tab=menu", "/?tab=history", "/dashboard", "/inventory?outlet=2"]) {
  const t0 = Date.now();
  await page.goto(`https://pos.nalarafinansial.com${path}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  console.log(`${path}: dom=${Date.now() - t0}ms`);
}
await browser.close();
