import { chromium } from "@playwright/test";

const screenshotDir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const stamp = Date.now();

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();

page.on("console", (message) => {
  if (message.type() === "error") console.log("CONSOLE:", message.text().slice(0, 400));
});
page.on("pageerror", (error) => console.log("PAGEERROR:", String(error.message).slice(0, 400)));
page.on("response", (response) => {
  if (response.status() >= 400) console.log("HTTP", response.status(), response.url());
});

console.log("navigating...");
await page.goto("https://pos.nalarafinansial.com/signup", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#storeName", "Nalara Test Kitchen");
await page.fill("#name", "Nalara Test Owner");
await page.fill("#email", `test+${stamp}@nalarapos.test`);
await page.fill("#password", "TestPass12345");
await page.screenshot({ path: `${screenshotDir}/signup-before-submit.png` });

console.log("submitting...");
await page.click("button[type=submit]");
await page.waitForTimeout(15000);

console.log("URL after submit:", page.url());
await page.screenshot({ path: `${screenshotDir}/signup-after-submit.png` });
const body = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 600);
console.log("BODY:", body);

await browser.close();
