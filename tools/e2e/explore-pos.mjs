import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const email = process.env.TEST_EMAIL;
const password = process.env.TEST_PASSWORD;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 200)));
page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });

await page.goto("https://pos.nalarafinansial.com/login", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#email", email);
await page.fill("#password", password);
await page.click("button[type=submit]");
await page.waitForTimeout(15000);
console.log("URL after login:", page.url());
await page.screenshot({ path: `${dir}/owner-01-terminal.png` });

const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
console.log("BODY:", body.slice(0, 600));

for (const tab of ["Menu", "Setup", "Floor", "Sales History"]) {
  const link = page.getByRole("link", { name: tab, exact: true }).first();
  const button = page.getByRole("button", { name: tab, exact: true }).first();
  const target = (await link.count()) > 0 ? link : button;
  if ((await target.count()) === 0) { console.log(`--- tab ${tab}: not found`); continue; }
  await target.click();
  await page.waitForTimeout(6000);
  console.log(`--- tab ${tab} url=${page.url()}`);
  await page.screenshot({ path: `${dir}/owner-tab-${tab.toLowerCase().replace(/\s+/g, "-")}.png` });
  const inputs = await page.locator("input, select, textarea").evaluateAll((els) =>
    els.slice(0, 25).map((el) => ({
      tag: el.tagName.toLowerCase(),
      name: el.getAttribute("name"),
      id: el.getAttribute("id"),
      placeholder: el.getAttribute("placeholder"),
      type: el.getAttribute("type"),
    })),
  );
  console.log("  inputs:", JSON.stringify(inputs));
  const buttons = await page.locator("button").evaluateAll((els) =>
    els.slice(0, 25).map((el) => el.textContent?.trim()).filter(Boolean),
  );
  console.log("  buttons:", JSON.stringify(buttons));
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 400);
  console.log("  text:", text);
}

await browser.close();
