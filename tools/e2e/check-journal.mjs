import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://erp.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(15000);
console.log("login url:", page.url());

await page.goto("https://erp.nalarafinansial.com/dashboard/accounting", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(8000);
const journalTab = page.getByText("Journal Entries", { exact: true }).first();
if (await journalTab.count()) { await journalTab.click(); } else { console.log("journal tab not found"); }
await page.waitForTimeout(8000);
await page.screenshot({ path: `${dir}/erp-journal-entries.png` });
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("JOURNAL TEXT (first 1800):", text.slice(0, 1800));
const hasSale = /POS-000005|35,?000|35000|Nasi Goreng|Table 1/i.test(text);
console.log("contains POS sale marker:", hasSale);

const ledgerTab = page.getByText("General Ledger", { exact: true }).first();
if (await ledgerTab.count()) { await ledgerTab.click(); await page.waitForTimeout(7000); await page.screenshot({ path: `${dir}/erp-general-ledger.png` }); console.log("ledger text:", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 900)); }

await browser.close();
