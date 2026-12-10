import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);

// settings panel
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "Setup", exact: true }).first().click();
await page.waitForTimeout(2500);
const panel = page.locator("details").filter({ hasText: "POS settings" }).first();
if (await panel.count()) {
  const summary = panel.locator("summary");
  if (!(await panel.evaluate((el) => el.open))) await summary.click();
  await page.waitForTimeout(800);
}
const hasPanel = (await page.locator("body").innerText()).includes("Tax type");
console.log("settings panel visible:", hasPanel);
if (hasPanel) {
  await page.fill("#taxRatePercent", "10");
  await page.selectOption("#taxMode", "PB1");
  await page.getByRole("button", { name: /Save POS settings/i }).first().click();
  await page.waitForTimeout(4000);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("save settings:", text.includes("POS settings saved.") ? "SAVED" : text.slice(-160));
}
await page.screenshot({ path: `${dir}/p8-01-pos-settings.png`, fullPage: true });

// terminal tax label
await page.getByRole("button", { name: "Terminal", exact: true }).first().click();
await page.waitForTimeout(2000);
const terminalText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("terminal tax note:", terminalText.includes("PB1") ? "PB1 shown" : terminalText.slice(0, 160));

// pax on a table
await page.getByRole("button", { name: "Floor", exact: true }).first().click();
await page.waitForTimeout(2500);
const tableTile = page.getByRole("button", { name: /Table 1/ }).first();
if (await tableTile.count()) {
  await tableTile.click();
  await page.waitForTimeout(6000);
  const ticketText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("ticket:", page.url(), "| pax field:", ticketText.includes("Guests (pax)"), "| required hint:", ticketText.includes("required before sending"));
  await page.fill("#covers", "2");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await page.waitForTimeout(4000);
  const after = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("covers saved:", after.includes("Guests saved.") ? "yes" : after.slice(-160));
  await page.screenshot({ path: `${dir}/p8-02-ticket-pax.png`, fullPage: true });
  const cancel = page.getByRole("button", { name: /Cancel tab/i }).first();
  if (!(await cancel.isDisabled().catch(() => true))) {
    await cancel.click();
    await page.waitForTimeout(4000);
    console.log("empty tab cancelled");
  }
}
await browser.close();
