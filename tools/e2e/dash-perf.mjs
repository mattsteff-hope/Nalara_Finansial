import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
const page = await context.newPage();
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", process.env.TEST_EMAIL);
await page.fill("#password", process.env.TEST_PASSWORD);
await page.click("button[type=submit]");
await page.waitForTimeout(11000);
console.log("--- TTFB warm ---");
for (const path of ["/dashboard", "/dashboard?days=30", "/manager?outlet=2", "/?tab=floor", "/inventory?outlet=2"]) {
  const t0 = Date.now();
  const res = await context.request.get(`https://pos.nalarafinansial.com${path}`, { timeout: 60000 });
  await res.body();
  console.log(`${path}: ttfb=${Date.now() - t0}ms status=${res.status()}`);
}
console.log("--- dashboard render check ---");
for (const path of ["/dashboard?outlet=2&days=7", "/manager?outlet=2"]) {
  const t0 = Date.now();
  await page.goto(`https://pos.nalarafinansial.com${path}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(800);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log(`${path}: dom=${Date.now() - t0}ms | sections: ${["Omzet","Tamu (pax)","Tren omzet","Performa historis","Operasional","Stok"].filter((k) => text.includes(k)).join(", ")}`);
  if (path.startsWith("/dashboard")) {
    const shiftLine = text.match(/Shift kasir[^A-Za-z]{0,4}([^]{0,40})/)?.[1] ?? "";
    console.log("  shift area:", shiftLine.slice(0, 60));
    await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p18-01-dashboard-fast.png", fullPage: true });
  }
}
await browser.close();
