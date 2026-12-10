import { chromium } from "@playwright/test";

const dir = "C:/Users/Matthew/Downloads/HoReCa System/docs/screenshots/cloudflare";
const stamp = Date.now();
const email = `walk+${stamp}@nalarapos.test`;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

page.on("console", (m) => {
  if (m.type() === "error") console.log("CONSOLE:", m.text().slice(0, 300));
});
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e.message).slice(0, 300)));
page.on("response", (r) => {
  if (r.status() >= 400) console.log("HTTP", r.status(), r.url());
});

console.log("signing up as", email);
await page.goto("https://pos.nalarafinansial.com/signup", { waitUntil: "networkidle", timeout: 60000 });
await page.fill("#storeName", "Nalara Test Kitchen");
await page.fill("#name", "Nalara Test Owner");
await page.fill("#email", email);
await page.fill("#password", "TestPass12345");
await page.click("button[type=submit]");
await page.waitForTimeout(18000);
console.log("URL after signup:", page.url());
await page.screenshot({ path: `${dir}/walk-01-after-signup.png` });
const body = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 400);
console.log("BODY after signup:", body);

if (!page.url().includes("/login") && !body.includes("couldn")) {
  for (const [index, path] of ["/", "/floor", "/kitchen"].entries()) {
    const response = await page.goto(`https://pos.nalarafinansial.com${path}`, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(4000);
    console.log(`--- ${path} status=${response ? response.status() : "?"} url=${page.url()}`);
    await page.screenshot({ path: `${dir}/walk-0${index + 2}${path === "/" ? "-terminal" : path.replace("/", "-")}.png` });
    const text = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
    console.log("  text:", text);
  }
}

await browser.close();
