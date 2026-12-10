import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1480, height: 1000 } });
await page.goto("file:///C:/Users/Matthew/Downloads/HoReCa%20System/docs/mockups/floor-sketch-demo.html", { waitUntil: "networkidle" });
await page.screenshot({ path: "C:/Users/Matthew/Downloads/HoReCa System/docs/mockups/floor-sketch-demo.png" });
console.log("floor sketch created");
await browser.close();
