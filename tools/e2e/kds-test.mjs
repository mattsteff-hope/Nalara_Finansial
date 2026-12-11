import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);

// create a fresh dine-in ticket with sent items
await page.goto("https://pos.nalarafinansial.com/?tab=floor", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3500);
const t1 = page.getByRole("button", { name: /T1/ }).first();
if (await t1.count()) {
  await t1.click();
  await page.waitForTimeout(6000);
  console.log("ticket:", page.url());
  for (const item of ["Nasi Goreng Spesial", "Es Jeruk Segar", "Tahu Crispy"]) {
    const button = page.getByRole("button", { name: new RegExp(item) }).first();
    if (await button.count()) { await button.click(); await page.waitForTimeout(2200); }
  }
  await page.fill("#covers", "2");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await page.waitForTimeout(2500);
  const send = page.getByRole("button", { name: /Send to kitchen/i }).first();
  if (await send.count()) { await send.click(); await page.waitForTimeout(5000); console.log("sent to kitchen"); }
}

await page.goto("https://pos.nalarafinansial.com/kitchen", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(4000);
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("KDS:", text.slice(0, 420));
console.log("dark:", await page.evaluate(() => document.documentElement.classList.contains("dark")));
await page.screenshot({ path: `${dir}/p11-01-kds-ink.png`, fullPage: true });

// light theme pass
const lightToggle = page.getByRole("button", { name: "Mode terang" }).first();
if (await lightToggle.count()) {
  await lightToggle.click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${dir}/p11-02-kds-light.png`, fullPage: true });
  const darkToggle = page.getByRole("button", { name: "Mode gelap" }).first();
  if (await darkToggle.count()) await darkToggle.click();
}
await browser.close();
