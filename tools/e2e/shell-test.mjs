import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3500);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("sidebar:", text.includes("Lantai & pesanan"), "| kitchen link:", text.includes("Layar dapur"), "| old title gone:", !text.includes("Point of Sale"));
await page.screenshot({ path: `${dir}/p10-02-shell-terminal.png`, fullPage: true });

await page.getByRole("link", { name: "Lantai & pesanan" }).first().click();
await page.waitForTimeout(6000);
const floorText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("floor tab:", page.url(), "| floor content:", floorText.includes("New takeaway tab") || floorText.includes("Table 1"));
await page.screenshot({ path: `${dir}/p10-03-shell-floor.png`, fullPage: true });
await browser.close();
