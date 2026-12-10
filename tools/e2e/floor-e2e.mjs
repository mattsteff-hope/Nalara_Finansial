import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const sketch = "C:/Users/Matthew/Downloads/HoReCa System/docs/mockups/floor-sketch-demo.png";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);

// ---------- add remaining demo tables ----------
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "Menu", exact: true }).first().click();
await page.waitForTimeout(3000);
const demoTables = [
  { name: "T2", section: "Main room", seats: "4", shape: "square" },
  { name: "T3", section: "Main room", seats: "6", shape: "rectangle" },
  { name: "T4", section: "Terrace", seats: "2", shape: "round" },
];
for (const table of demoTables) {
  const summary = page.locator("details summary").filter({ hasText: "Tables" }).first();
  if (await summary.count()) {
    const open = await summary.evaluate((el) => el.parentElement.open);
    if (!open) await summary.click();
    await page.waitForTimeout(1200);
  }
  const nameInput = page.locator("#tableName");
  if (!(await nameInput.count())) {
    console.log("no table form while adding", table.name);
    break;
  }
  await page.fill("#tableName", table.name);
  await page.fill("#tableSection", table.section);
  await page.fill("#tableSeats", table.seats);
  await page.selectOption("#tableShape", table.shape);
  const form = page.locator("form").filter({ has: page.locator("#tableName") }).first();
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(3200);
  console.log("added", table.name);
}

// ---------- floor layout: photo, drag, save ----------
await page.goto("https://pos.nalarafinansial.com/floor-layout?outlet=2", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
await page.locator('input[type="file"]').first().setInputFiles(sketch);
await page.waitForTimeout(4000);
const chars = await page.evaluate(() => document.querySelector('img[alt="Floor plan"]')?.getAttribute("src")?.length ?? 0);
console.log("compressed image chars:", chars);

const container = page.locator('div.relative.w-full.touch-none').first();
const containerBox = await container.boundingBox();
const chips = await page.locator("div.cursor-grab").all();
console.log("chips:", chips.length);
const targets = [
  [0.2, 0.3],
  [0.4, 0.26],
  [0.58, 0.34],
  [0.38, 0.62],
  [0.72, 0.64],
  [0.85, 0.4],
  [0.15, 0.6],
];
for (let index = 0; index < chips.length && index < targets.length; index += 1) {
  const box = await chips[index].boundingBox();
  if (!box || !containerBox) continue;
  const [px, py] = targets[index];
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(containerBox.x + containerBox.width * px, containerBox.y + containerBox.height * py, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}
await page.screenshot({ path: `${dir}/p7-03-floor-editor.png`, fullPage: true });

await page.getByRole("button", { name: /Save floor plan/i }).first().click();
await page.waitForTimeout(7000);
const saveText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("save:", saveText.includes("Floor plan saved.") ? "SAVED" : saveText.slice(-180));

// ---------- waiter floor view ----------
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "Floor", exact: true }).first().click();
await page.waitForTimeout(3000);
const floorText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("floor photo view:", floorText.includes("placed on the floor plan"), "|", floorText.slice(0, 240));
await page.screenshot({ path: `${dir}/p7-02-floor-live.png`, fullPage: true });
await browser.close();
