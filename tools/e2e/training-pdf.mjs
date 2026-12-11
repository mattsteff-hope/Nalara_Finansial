import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/training";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
await page.goto("file:///C:/Users/Matthew/Downloads/HoReCa%20System/docs/training/nalara-pos-panduan-staf.html", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.pdf({ path: `${dir}/nalara-pos-panduan-staf-dan-manajer.pdf`, format: "A4", printBackground: true, margin: { top: "10mm", bottom: "10mm", left: "10mm", right: "10mm" } });
await page.screenshot({ path: `${dir}/nalara-pos-panduan-staf-preview.png`, fullPage: true });
console.log("training PDF generated");
await browser.close();
