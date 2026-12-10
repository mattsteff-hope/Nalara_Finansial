import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://erp.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(5000);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("accounting text:", text.slice(0, 1200));
console.log("buttons:", JSON.stringify((await page.getByRole("button").allTextContents()).slice(0, 40)));
console.log("links:", JSON.stringify((await page.locator("a").evaluateAll((els) => els.map((el) => ({ t: el.textContent?.trim(), h: el.getAttribute("href") })))).filter((l) => l.t).slice(0, 30)));
await browser.close();
