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

// ---------- add 4 demo tables (Menu tab -> Tables) ----------
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3500);
await page.getByRole("button", { name: "Menu", exact: true }).first().click();
await page.waitForTimeout(3000);

const demoTables = [
  { name: "T1", section: "Main room", seats: "4", shape: "round" },
  { name: "T2", section: "Main room", seats: "4", shape: "square" },
  { name: "T3", section: "Main room", seats: "6", shape: "rectangle" },
  { name: "T4", section: "Terrace", seats: "2", shape: "round" },
];
for (const table of demoTables) {
  const detailsSummary = page.locator("details summary").filter({ hasText: "Tables" }).first();
  const bodyText = await page.locator("body").innerText();
  if (!bodyText.includes("Table name")) {
    if (await detailsSummary.count()) await detailsSummary.click();
    await page.waitForTimeout(1200);
  }
  if (!(await page.locator("#tableName").count())) {
    console.log("table form not found, skipping add");
    break;
  }
  await page.fill("#tableName", table.name);
  await page.fill("#tableSection", table.section);
  await page.fill("#tableSeats", table.seats);
  await page.selectOption("#tableShape", table.shape);
  const addButton = page.getByRole("button", { name: /add table/i }).first();
  if (await addButton.count()) {
    await addButton.click();
    await page.waitForTimeout(3000);
    console.log("added", table.name);
  } else {
    console.log("add button not found");
    break;
  }
}
await page.screenshot({ path: `${dir}/p7-04-tables-created.png`, fullPage: true });

// ---------- floor layout: photo + drag + save ----------
await page.goto("https://pos.nalarafinansial.com/floor-layout?outlet=2", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
const fileInput = page.locator('input[type="file"]').first();
await fileInput.setInputFiles(sketch);
await page.waitForTimeout(4000);
console.log("photo uploaded:", (await page.locator("body").innerText()).includes("Save floor plan"));

const container = page.locator('div.relative.w-full.touch-none').first();
const containerBox = await container.boundingBox();
const chips = await page.locator("div.cursor-grab").all();
console.log("draggable chips:", chips.length);
const targets = [
  [0.22, 0.32],
  [0.42, 0.28],
  [0.62, 0.42],
  [0.78, 0.66],
];
for (let index = 0; index < Math.min(chips.length, targets.length); index += 1) {
  const chip = chips[index];
  const box = await chip.boundingBox();
  if (!box || !containerBox) continue;
  const [px, py] = targets[index];
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(containerBox.x + containerBox.width * px, containerBox.y + containerBox.height * py, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(400);
}
await page.screenshot({ path: `${dir}/p7-03-floor-editor.png`, fullPage: true });

const save = page.getByRole("button", { name: /Save floor plan/i }).first();
if (await save.count()) {
  await save.click();
  await page.waitForTimeout(6000);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("save result:", text.slice(-200));
}

// ---------- waiter floor view ----------
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3500);
await page.getByRole("button", { name: "Floor", exact: true }).first().click();
await page.waitForTimeout(3000);
const floorText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("floor photo view:", floorText.includes("placed on the floor plan"), "|", floorText.slice(0, 300));
await page.screenshot({ path: `${dir}/p7-02-floor-live.png`, fullPage: true });
await browser.close();
