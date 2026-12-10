import { chromium } from "@playwright/test";
import fs from "node:fs";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;
const outFile = "C:/Users/Matthew/Downloads/HoReCa System/tmp/nalara-backup-test.sql";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("response", (r) => { if (r.status() >= 500) console.log("HTTP", r.status(), r.url()); });

// unauthenticated request should not return a dump
const anon = await page.request.get("https://erp.nalarafinansial.com/api/backup", { maxRedirects: 0 });
console.log("anonymous /api/backup ->", anon.status());

await page.goto("https://erp.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(12000);
console.log("logged in:", page.url());

await page.goto("https://erp.nalarafinansial.com/dashboard/settings", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(4000);
await page.screenshot({ path: `${dir}/p5-03-backup-card.png`, fullPage: true });
console.log("settings has backup card:", (await page.locator("body").innerText()).includes("Download backup"));

const started = Date.now();
const response = await page.request.get("https://erp.nalarafinansial.com/api/backup", { timeout: 180000 });
const elapsed = Date.now() - started;
const body = Buffer.from(await response.body());
console.log(`backup -> ${response.status()} | ${(body.length / 1024 / 1024).toFixed(2)} MB | ${elapsed} ms`);
console.log("content-type:", response.headers()["content-type"]);
console.log("disposition:", response.headers()["content-disposition"]);
fs.writeFileSync(outFile, body);
const text = body.toString("utf8");
console.log("head:", text.slice(0, 300).replaceAll("\n", " | "));
console.log("tail:", text.slice(-300).replaceAll("\n", " | "));
console.log("tables dumped:", (text.match(/^-- \w+ \(\d+ row/gm) ?? []).length, "| inserts:", (text.match(/INSERT INTO/g) ?? []).length);

await browser.close();
