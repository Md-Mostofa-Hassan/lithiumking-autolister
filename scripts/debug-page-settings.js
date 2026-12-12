/** Debug: reach a Page's settings with Playwright and dump what's there. */
import { chromium } from "playwright";

const pageUrl = process.argv[2];
if (!pageUrl) {
  console.error("usage: node scripts/debug-page-settings.js <pageUrl>");
  process.exit(1);
}

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto(pageUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(5000);

const sw = page.getByRole("button", { name: "Switch", exact: true }).first();
const swCount = await sw.count();
if (swCount) {
  await sw.click({ force: true }).catch((e) => console.log("switch click error:", e.message.split("\n")[0]));
  await page.waitForTimeout(5000);
}
console.log("after switch url:", page.url());
await page.screenshot({ path: "artifacts/debug-after-switch.png", fullPage: false }).catch(() => {});

const settings = page.getByRole("button", { name: "Settings", exact: true }).first();
const setCount = await settings.count();
console.log("settings buttons:", setCount);
if (setCount) {
  await settings.click({ force: true }).catch((e) => console.log("settings click error:", e.message.split("\n")[0]));
  await page.waitForTimeout(5000);
}
console.log("after settings url:", page.url());
await page.screenshot({ path: "artifacts/debug-after-settings.png", fullPage: false }).catch(() => {});
const body = await page.locator("body").innerText().catch(() => "");
console.log(body.slice(0, 900));

await context.close();
