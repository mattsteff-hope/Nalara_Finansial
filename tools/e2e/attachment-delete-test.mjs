import { chromium } from "@playwright/test";
import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";

const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });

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
await page.getByText("INV-000001").first().click();
await page.waitForTimeout(3000);

const remove = page.getByRole("button", { name: "Remove", exact: true }).first();
if (await remove.count()) {
  await remove.click();
  await page.waitForTimeout(6000);
  console.log("after remove:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(-260));
} else {
  console.log("no remove button found");
}

const client = new S3Client({
  region: "auto",
  endpoint: "https://cb3555b0700f22bef02425a82d792943.r2.cloudflarestorage.com",
  credentials: {
    accessKeyId: "33d6d13877a0a16e9784fe07f20874d1",
    secretAccessKey: "e1b91aa1e5d082739343dfeb7ffc130c69db45d5aaef46623b522eb08a7f27a4",
  },
});
const listed = await client.send(new ListObjectsV2Command({ Bucket: "nalara-finansial", Prefix: "attachments/3/invoice/1/" }));
console.log("R2 objects under invoice 1:", (listed.Contents ?? []).map((o) => o.Key));
await browser.close();
