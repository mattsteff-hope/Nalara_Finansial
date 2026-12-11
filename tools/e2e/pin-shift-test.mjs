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

// 1) set owner PIN via Setup -> Staff PINs
await page.goto("https://pos.nalarafinansial.com/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "Setup", exact: true }).first().click();
await page.waitForTimeout(2500);
const pinPanel = page.locator("details").filter({ hasText: "Staff PINs" }).first();
if (await pinPanel.count() && !(await pinPanel.evaluate((el) => el.open))) {
  await pinPanel.locator("summary").click();
  await page.waitForTimeout(700);
}
const ownerRow = page.locator("form").filter({ hasText: "Matthew" }).first();
if (await ownerRow.count()) {
  await ownerRow.locator('input[name="pin"]').fill("2580");
  await ownerRow.getByRole("button", { name: /Save/i }).click();
  await page.waitForTimeout(4000);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("pin saved:", text.includes("PIN saved."));
} else {
  console.log("owner row not found");
}
await page.screenshot({ path: `${dir}/p9-01-pin-settings.png`, fullPage: true });

// 2) PIN sign-in
await page.goto("https://pos.nalarafinansial.com/pin", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2500);
const staffButton = page.getByRole("button", { name: /Matthew/ }).first();
if (await staffButton.count()) {
  await staffButton.click();
  await page.waitForTimeout(600);
  for (const digit of ["2", "5", "8", "0"]) {
    await page.getByRole("button", { name: digit, exact: true }).click();
    await page.waitForTimeout(250);
  }
  await page.getByRole("button", { name: /^Sign in$/ }).click();
  await page.waitForTimeout(9000);
  console.log("after pin sign-in:", page.url(), "| terminal:", (await page.locator("body").innerText()).includes("Point of Sale"));
} else {
  console.log("staff PIN list empty");
}

// 3) shift open + close
await page.goto("https://pos.nalarafinansial.com/shift?outlet=2", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(3000);
const openFloat = page.locator("#openingFloat");
if (await openFloat.count()) {
  await openFloat.fill("500000");
  await page.getByRole("button", { name: /Open shift/i }).click();
  await page.waitForTimeout(5000);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("shift opened:", text.includes("Shift opened."), "| X shown:", text.includes("Opening float"));
}
await page.screenshot({ path: `${dir}/p9-02-shift-open.png`, fullPage: true });

const counted = page.locator("#countedCash");
if (await counted.count()) {
  await counted.fill("500000");
  await page.getByRole("button", { name: /Close shift/i }).click();
  await page.waitForTimeout(6000);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  console.log("shift closed:", text.includes("Shift closed."), "| history:", text.includes("Previous shifts"));
}
await page.screenshot({ path: `${dir}/p9-03-shift-closed.png`, fullPage: true });
await browser.close();
