import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const sizes = [
  { name: "floor-sketch-900.png", width: 900, height: 620 },
  { name: "floor-sketch-1100.png", width: 1100, height: 760 },
  { name: "floor-sketch-1300.png", width: 1300, height: 880 },
];
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/mockups";
const browser = await chromium.launch({ channel: "chrome", headless: true });

// create the three intermediate images
for (const size of sizes) {
  const page = await browser.newPage({ viewport: { width: size.width, height: size.height } });
  await page.goto("file:///C:/Users/Matthew/Downloads/HoReCa%20System/docs/mockups/floor-sketch-demo.html", { waitUntil: "networkidle" });
  await page.screenshot({ path: `${dir}/${size.name}` });
  await page.close();
}

// test each save
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);

for (const size of sizes) {
  await page.goto("https://pos.nalarafinansial.com/floor-layout?outlet=2", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.locator('input[type="file"]').first().setInputFiles(`${dir}/${size.name}`);
  await page.waitForTimeout(3500);
  const chars = await page.evaluate(() => document.querySelector('img[alt="Floor plan"]')?.getAttribute("src")?.length ?? 0);
  await page.getByRole("button", { name: /Save floor plan/i }).first().click();
  await page.waitForTimeout(6000);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  const ok = text.includes("Floor plan saved.");
  console.log(`${size.name}: dataUrl=${chars} chars -> ${ok ? "SAVED" : "FAILED: " + (text.match(/write [A-Z_]+ [^ ]+|error[^.]*/i)?.[0] ?? "unknown")}`);
  if (!ok) break;
}
await browser.close();
