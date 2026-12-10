import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

async function login() {
  await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
}
async function tab(name) { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1500); }
async function selectOptionContaining(selectLocator, text) {
  const options = await selectLocator.locator("option").evaluateAll((els) => els.map((el) => ({ value: el.value, text: el.textContent ?? "" })));
  const match = options.find((option) => option.text.includes(text));
  if (!match) throw new Error(`option "${text}" not found`);
  await selectLocator.selectOption(match.value);
}

await login();
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
if ((await page.locator("#categoryName").count()) === 0) await tab("Menu");
await page.waitForTimeout(1200);
if (!(await page.locator("body").innerText()).includes("Es Jeruk Segar")) {
  await page.fill("#itemName", "Es Jeruk Segar");
  await page.fill("#itemPrice", "9000");
  await selectOptionContaining(page.locator("#itemCategory"), "Bar Drinks");
  await selectOptionContaining(page.locator("#itemRevenueAccount"), "4101");
  await page.getByRole("button", { name: "Add menu item" }).click();
  await page.waitForTimeout(5500);
  console.log("bar item added");
} else {
  console.log("bar item already exists");
}

await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
await tab("Floor");
await page.getByRole("button", { name: /New takeaway tab/i }).first().click();
await page.waitForTimeout(7000);
console.log("ticket:", page.url());
for (const itemName of ["Nasi Goreng Spesial", "Es Jeruk Segar", "Tahu Crispy", "Pisang Goreng"]) {
  const button = page.getByRole("button", { name: new RegExp(itemName) }).first();
  if (await button.count()) { await button.click(); await page.waitForTimeout(3200); console.log("added", itemName); }
  else console.log("missing item", itemName);
}
await page.getByRole("button", { name: /Send.*kitchen/i }).first().click();
await page.waitForTimeout(6000);

await page.goto("https://pos.nalarafinansial.com/kitchen", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: `${dir}/p4-04-kds.png`, fullPage: true });
console.log("KDS:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 600));
const barTab = page.getByRole("button", { name: "Bar", exact: true }).first();
if (await barTab.count()) {
  await barTab.click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${dir}/p4-05-kds-bar.png`, fullPage: true });
  console.log("KDS bar filter:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 350));
} else {
  console.log("no Bar station tab; buttons:", JSON.stringify(await page.getByRole("button").allTextContents()));
}

await browser.close();
