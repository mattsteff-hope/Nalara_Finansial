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

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
await page.goto("https://pos.nalarafinansial.com/inventory", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
console.log("inventory loaded:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 200));

// ── create three ingredients ────────────────────────────────────────
const items = [
  { sku: "RICE-G", name: "Rice (gram)", unit: "g", par: "5000", reorder: "2000" },
  { sku: "CHICK-G", name: "Chicken (gram)", unit: "g", par: "3000", reorder: "1000" },
  { sku: "EGG-PCS", name: "Egg (piece)", unit: "pcs", par: "30", reorder: "12" },
];
for (const item of items) {
  await page.fill("#invSku", item.sku);
  await page.fill("#invName", item.name);
  await page.fill("#invUnit", item.unit);
  await page.fill("#invPar", item.par);
  await page.fill("#invReorder", item.reorder);
  await page.getByRole("button", { name: "Add item" }).click();
  await page.waitForTimeout(5000);
  console.log("created item", item.sku);
}
await page.screenshot({ path: `${dir}/inv-02-items.png`, fullPage: true });

// ── receive stock ───────────────────────────────────────────────────
await tab("Receiving");
const receiveLines = [
  { item: "RICE-G", qty: "10000", cost: "15" },
  { item: "CHICK-G", qty: "5000", cost: "40" },
  { item: "EGG-PCS", qty: "60", cost: "2500" },
];

async function selectItem(selectLocator, sku) {
  const options = await selectLocator.locator("option").evaluateAll((els) => els.map((el) => ({ value: el.value, text: el.textContent ?? "" })));
  const match = options.find((option) => option.text.includes(sku));
  if (!match) throw new Error(`option ${sku} not found`);
  await selectLocator.selectOption(match.value);
}

for (let index = 1; index < receiveLines.length; index += 1) {
  await page.getByRole("button", { name: "+ Add line" }).click();
  await page.waitForTimeout(300);
}
const lineItems = page.getByLabel("Item", { exact: true });
const lineQty = page.getByLabel("Quantity", { exact: true });
const lineCost = page.getByLabel("Unit cost", { exact: true });
console.log("line selects:", await lineItems.count());
for (let index = 0; index < receiveLines.length; index += 1) {
  await selectItem(lineItems.nth(index), receiveLines[index].item);
  await lineQty.nth(index).fill(receiveLines[index].qty);
  await lineCost.nth(index).fill(receiveLines[index].cost);
}
await page.locator("#receiptPayment").selectOption({ label: /1101 Cash/ });
await page.waitForTimeout(500);
await page.screenshot({ path: `${dir}/inv-03-receiving.png`, fullPage: true });
await page.getByRole("button", { name: "Post receiving" }).click();
await page.waitForTimeout(8000);
console.log("receiving posted:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300));
await page.screenshot({ path: `${dir}/inv-04-received.png`, fullPage: true });

// ── recipe for Nasi Goreng Spesial ──────────────────────────────────
await tab("Recipes & margins");
await page.locator("#recipeMenu").selectOption({ label: "Nasi Goreng Spesial" });
await page.waitForTimeout(800);
const ingredientSelects = page.getByLabel("Ingredients", { exact: true });
const ingredientQty = page.getByLabel("Quantity", { exact: true });
for (let index = 1; index < 3; index += 1) {
  await page.getByRole("button", { name: "+ Add ingredient" }).click();
  await page.waitForTimeout(300);
}
const recipe = [
  { item: "RICE-G", qty: "200" },
  { item: "CHICK-G", qty: "150" },
  { item: "EGG-PCS", qty: "1" },
];
for (let index = 0; index < recipe.length; index += 1) {
  await selectItem(ingredientSelects.nth(index), recipe[index].item);
  await ingredientQty.nth(index).fill(recipe[index].qty);
}
await page.getByRole("button", { name: "Save recipe" }).click();
await page.waitForTimeout(6000);
console.log("recipe saved:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 400));
await page.screenshot({ path: `${dir}/inv-05-recipes.png`, fullPage: true });

await browser.close();
