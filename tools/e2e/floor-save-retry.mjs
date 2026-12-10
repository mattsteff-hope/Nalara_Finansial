import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const sketch = "C:/Users/Matthew/Downloads/HoReCa System/docs/mockups/floor-sketch-demo.png";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://pos.nalarafinansial.com/floor-layout?outlet=2", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);

const fileInput = page.locator('input[type="file"]').first();
await fileInput.setInputFiles(sketch);
await page.waitForTimeout(4000);
const imageBytes = await page.evaluate(() => document.querySelector('img[alt="Floor plan"]')?.getAttribute("src")?.length ?? 0);
console.log("image data URL chars:", imageBytes);
const save = page.getByRole("button", { name: /Save floor plan/i }).first();
await save.click();
await page.waitForTimeout(8000);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("after save:", text.slice(-260));
const hasPhoto = !text.includes("No floor photo yet");
console.log("photo still in editor:", hasPhoto);
// reload to verify persistence
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(3500);
const reloaded = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("persisted after reload:", !reloaded.includes("No floor photo yet"));
await browser.close();
