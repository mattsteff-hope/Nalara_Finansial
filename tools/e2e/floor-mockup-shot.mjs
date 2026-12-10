import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await page.goto("file:///C:/Users/Matthew/Downloads/HoReCa%20System/docs/mockups/floor-plan-concept.html", { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p7-01-floor-plan-concept.png", fullPage: true });
console.log("floor plan mockup captured");
await browser.close();
