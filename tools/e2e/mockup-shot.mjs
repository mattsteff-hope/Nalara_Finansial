import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
await page.goto("file:///C:/Users/Matthew/Downloads/HoReCa%20System/docs/mockups/nalara-pos-horeca-style.html", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare/p10-01-horeca-style-concept.png", fullPage: true });
console.log("concept captured");
await browser.close();
