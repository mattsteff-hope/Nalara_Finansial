import { chromium } from "@playwright/test";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const pngBase64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://erp.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
for (let attempt = 0; attempt < 4; attempt += 1) {
  await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(3000);
  if (!(await page.locator("body").innerText()).includes("Worker exceeded")) break;
}
await page.getByRole("button", { name: "Sales", exact: true }).first().click();
await page.waitForTimeout(2000);
await page.getByRole("button", { name: "Invoices", exact: true }).first().click();
await page.waitForTimeout(4500);

// expand the invoice card by clicking its number
await page.getByText("INV-000001").first().click();
await page.waitForTimeout(3500);
await page.screenshot({ path: `${dir}/p6-05-invoice-expanded.png`, fullPage: true });

const fileInputs = await page.locator('input[type="file"]').evaluateAll((els) =>
  els.map((el) => ({ accept: el.getAttribute("accept"), id: el.id, visible: el.offsetParent !== null })),
);
console.log("file inputs:", JSON.stringify(fileInputs));
const attachInput = page.locator('input[type="file"][accept*="application/pdf"]').first();
if (!(await attachInput.count())) {
  console.log("attachment input not found");
  await browser.close();
  process.exit(0);
}

await attachInput.setInputFiles({
  name: "receipt-test.png",
  mimeType: "image/png",
  buffer: Buffer.from(pngBase64, "base64"),
});
await page.waitForTimeout(9000);
const panelText = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("panel text slice:", panelText.slice(-500));
await page.screenshot({ path: `${dir}/p6-06-attachment-uploaded.png`, fullPage: true });

const links = await page.locator("a").evaluateAll((els) =>
  els.map((el) => ({ text: el.textContent?.trim(), href: el.getAttribute("href") })).filter((l) => l.href && (l.href.includes("r2.cloudflarestorage") || l.href.startsWith("data:"))),
);
console.log("attachment links:", JSON.stringify(links).slice(0, 800));
if (links.length > 0 && links[0].href.startsWith("http")) {
  const download = await page.request.get(links[0].href);
  console.log("presigned download ->", download.status(), download.headers()["content-type"]);
}

const removeButtons = page.getByRole("button", { name: "Remove", exact: true });
console.log("remove buttons:", await removeButtons.count());
await browser.close();
