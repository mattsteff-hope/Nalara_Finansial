import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(15000);
console.log("after login:", page.url());

await page.goto("https://pos.nalarafinansial.com/inventory", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(6000);
console.log("inventory url:", page.url());
await page.screenshot({ path: `${dir}/inv-01-stock.png`, fullPage: true });
const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("BODY:", body.slice(0, 700));
const inputs = await page.locator("input, select").evaluateAll((els) => els.map((el) => ({ tag: el.tagName.toLowerCase(), name: el.getAttribute("name"), id: el.getAttribute("id"), placeholder: el.getAttribute("placeholder") })));
console.log("INPUTS:", JSON.stringify(inputs));
const buttons = await page.locator("button").evaluateAll((els) => els.map((el) => el.textContent?.trim()).filter(Boolean));
console.log("BUTTONS:", JSON.stringify(buttons));
await browser.close();
