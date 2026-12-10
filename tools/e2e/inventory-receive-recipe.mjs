import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

async function tab(name) {
  await page.getByRole("button", { name, exact: true }).first().click();
  await page.waitForTimeout(1500);
}
async function selectOptionContaining(selectLocator, text) {
  const options = await selectLocator.locator("option").evaluateAll((els) => els.map((el) => ({ value: el.value, text: el.textContent ?? "" })));
  const match = options.find((option) => option.text.includes(text));
  if (!match) throw new Error(`option containing "${text}" not found`);
  await selectLocator.selectOption(match.value);
}

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://pos.nalarafinansial.com/inventory", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);

// ── receive stock ───────────────────────────────────────────────────
await tab("Receiving");
const receiveLines = [
  { item: "RICE-G", qty: "10000", cost: "15" },
  { item: "CHICK-G", qty: "5000", cost: "40" },
  { item: "EGG-PCS", qty: "60", cost: "2500" },
];
for (let index = 1; index < receiveLines.length; index += 1) {
  await page.getByRole("button", { name: "+ Add line" }).click();
  await page.waitForTimeout(300);
}
const lineItems = page.getByLabel("Item", { exact: true });
const lineQty = page.getByLabel("Quantity", { exact: true });
const lineCost = page.getByLabel("Unit cost", { exact: true });
for (let index = 0; index < receiveLines.length; index += 1) {
  await selectOptionContaining(lineItems.nth(index), receiveLines[index].item);
  await lineQty.nth(index).fill(receiveLines[index].qty);
  await lineCost.nth(index).fill(receiveLines[index].cost);
}
await selectOptionContaining(page.locator("#receiptPayment"), "1101 Cash");
await page.waitForTimeout(500);
await page.screenshot({ path: `${dir}/inv-03-receiving.png`, fullPage: true });
await page.getByRole("button", { name: "Post receiving" }).click();
await page.waitForTimeout(9000);
console.log("receiving posted:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 400));
await page.screenshot({ path: `${dir}/inv-04-received.png`, fullPage: true });

// ── recipe ──────────────────────────────────────────────────────────
await tab("Recipes & margins");
await selectOptionContaining(page.locator("#recipeMenu"), "Nasi Goreng Spesial");
await page.waitForTimeout(800);
await page.getByRole("button", { name: "+ Add ingredient" }).click();
await page.waitForTimeout(200);
await page.getByRole("button", { name: "+ Add ingredient" }).click();
await page.waitForTimeout(300);
const ingredientSelects = page.getByLabel("Ingredients", { exact: true });
const ingredientQty = page.getByLabel("Quantity", { exact: true });
const recipe = [
  { item: "RICE-G", qty: "200" },
  { item: "CHICK-G", qty: "150" },
  { item: "EGG-PCS", qty: "1" },
];
for (let index = 0; index < recipe.length; index += 1) {
  await selectOptionContaining(ingredientSelects.nth(index), recipe[index].item);
  await ingredientQty.nth(index).fill(recipe[index].qty);
}
await page.getByRole("button", { name: "Save recipe" }).click();
await page.waitForTimeout(6000);
console.log("recipe saved:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 500));
await page.screenshot({ path: `${dir}/inv-05-recipes.png`, fullPage: true });

// ── stock tab snapshot ──────────────────────────────────────────────
await tab("Stock");
await page.waitForTimeout(2000);
await page.screenshot({ path: `${dir}/inv-06-stock-after.png`, fullPage: true });
console.log("stock tab:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 500));

await browser.close();
