import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
const page = await context.newPage();
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(11000);
for (const path of ["/?tab=terminal", "/?tab=floor", "/dashboard", "/kitchen"]) {
  for (const run of [1, 2]) {
    const t0 = Date.now();
    const res = await context.request.get(`https://pos.nalarafinansial.com${path}`, { timeout: 60000 });
    const ms = Date.now() - t0;
    const cf = res.headers()["cf-cache-status"] ?? "-";
    console.log(`${path} run${run}: status=${res.status()} ttfb=${ms}ms cf=${cf} bytes=${(await res.body()).length}`);
  }
}
await browser.close();
