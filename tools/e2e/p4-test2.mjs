import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 150)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

async function login() {
  await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForTimeout(12000);
}
async function tab(name) {
  await page.getByRole("button", { name, exact: true }).first().click();
  await page.waitForTimeout(1500);
}
async function ensureMenu() {
  if ((await page.locator("#categoryName").count()) === 0) await tab("Menu");
  await page.waitForTimeout(1000);
}
async function selectOptionContaining(selectLocator, text) {
  const options = await selectLocator.locator("option").evaluateAll((els) => els.map((el) => ({ value: el.value, text: el.textContent ?? "" })));
  const match = options.find((option) => option.text.includes(text));
  if (!match) throw new Error(`option "${text}" not found in ${JSON.stringify(options.slice(0, 10))}`);
  await selectLocator.selectOption(match.value);
}

await login();
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);

for (const category of [
  { name: "Bar Drinks", station: "Bar", course: "Main" },
  { name: "Desserts", station: "Kitchen", course: "Dessert" },
  { name: "Starters", station: "Kitchen", course: "Starter" },
]) {
  await ensureMenu();
  const body = await page.locator("body").innerText();
  if (body.includes(category.name)) { console.log("category exists:", category.name); continue; }
  await page.fill("#categoryName", category.name);
  await page.locator("#categoryStation").selectOption({ label: category.station });
  await page.locator("#categoryCourse").selectOption({ label: category.course });
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await page.waitForTimeout(4500);
  console.log("category added:", category.name);
}
await page.waitForTimeout(2000);
await page.screenshot({ path: `${dir}/p4-01-categories.png`, fullPage: true });

for (const item of [
  { name: "Es Teh Manis", price: "8000", category: "Bar Drinks" },
  { name: "Pisang Goreng", price: "15000", category: "Desserts" },
  { name: "Tahu Crispy", price: "12000", category: "Starters" },
]) {
  await ensureMenu();
  const body = await page.locator("body").innerText();
  if (body.includes(item.name)) { console.log("item exists:", item.name); continue; }
  await page.fill("#itemName", item.name);
  await page.fill("#itemPrice", item.price);
  await selectOptionContaining(page.locator("#itemCategory"), item.category);
  await selectOptionContaining(page.locator("#itemRevenueAccount"), "4101");
  await page.getByRole("button", { name: "Add menu item" }).click();
  await page.waitForTimeout(5000);
  console.log("menu item added:", item.name);
}
await page.waitForTimeout(2000);
await page.screenshot({ path: `${dir}/p4-02-menu-items.png`, fullPage: true });

// open a tab, add cross-station items, send to kitchen
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
await tab("Floor");
await page.getByRole("button", { name: /New takeaway tab/i }).first().click();
await page.waitForTimeout(8000);
const firstOrderUrl = page.url();
console.log("first tab:", firstOrderUrl);
for (const itemName of ["Nasi Goreng Spesial", "Es Teh Manis", "Pisang Goreng", "Tahu Crispy"]) {
  const button = page.getByRole("button", { name: new RegExp(itemName) }).first();
  if (await button.count()) {
    await button.click();
    await page.waitForTimeout(3200);
    console.log("added", itemName);
  } else {
    console.log("item button missing:", itemName);
  }
}
await page.screenshot({ path: `${dir}/p4-03-ticket.png`, fullPage: true });
const sendButton = page.getByRole("button", { name: /Send.*kitchen/i }).first();
if (await sendButton.count()) { await sendButton.click(); await page.waitForTimeout(7000); console.log("sent to kitchen"); }
else { console.log("send button not found; buttons:", JSON.stringify(await page.getByRole("button").allTextContents())); }

// KDS station filters + course grouping
await page.goto("https://pos.nalarafinansial.com/kitchen", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: `${dir}/p4-04-kds.png`, fullPage: true });
console.log("KDS:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 600));
const barTab = page.getByRole("button", { name: "Bar", exact: true }).first();
if (await barTab.count()) {
  await barTab.click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${dir}/p4-05-kds-bar.png`, fullPage: true });
  console.log("KDS Bar:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 350));
}

// merge a second tab into the first
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
await tab("Floor");
await page.getByRole("button", { name: /New takeaway tab/i }).first().click();
await page.waitForTimeout(7000);
console.log("second tab:", page.url());
const addSecond = page.getByRole("button", { name: /Es Teh Manis/ }).first();
if (await addSecond.count()) { await addSecond.click(); await page.waitForTimeout(4000); }

await page.goto(firstOrderUrl, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
const mergeSelect = page.locator('select[name="targetOrderId"]').first();
if (await mergeSelect.count()) {
  await mergeSelect.selectOption({ index: 1 });
  await page.screenshot({ path: `${dir}/p4-06-merge-form.png`, fullPage: true });
  await page.getByRole("button", { name: /Merge tabs/i }).click();
  await page.waitForTimeout(10000);
  console.log("after merge:", page.url(), "|", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 320));
  await page.screenshot({ path: `${dir}/p4-07-merged.png`, fullPage: true });
} else {
  console.log("merge select not found");
}

await browser.close();
