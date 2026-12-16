import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
for (const path of ["/?tab=terminal", "/?tab=floor", "/?tab=menu", "/?tab=setup", "/?tab=history", "/dashboard", "/kitchen", "/inventory?outlet=2"]) {
  const t0 = Date.now();
  const res = await page.goto(`https://pos.nalarafinansial.com${path}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  const dom = Date.now() - t0;
  await page.waitForTimeout(200);
  const t1 = Date.now();
  await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
  const net = Date.now() - t1;
  console.log(`${path}: status=${res?.status()} domcontentloaded=${dom}ms +idle=${net}ms total=${Date.now() - t0}ms`);
}
await browser.close();
