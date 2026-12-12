import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/training";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
await page.goto("file:///C:/Users/Matthew/Downloads/HoReCa%20System/docs/training/nalara-pos-setup-guide.html", { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.pdf({ path: `${dir}/nalara-pos-setup-guide.pdf`, format: "A4", printBackground: true, margin: { top: "9mm", bottom: "9mm", left: "9mm", right: "9mm" } });
await page.screenshot({ path: `${dir}/nalara-pos-setup-guide-preview.png`, fullPage: true });
console.log("setup guide PDF generated");
await browser.close();
