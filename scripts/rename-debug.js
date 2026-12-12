/** Debug: reach Page settings in a visible browser, with screenshots. */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

mkdirSync("artifacts", { recursive: true });

const pageUrl = process.argv[2] || "https://www.facebook.com/MasterSolarBD/";
const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: false,
  viewport: { width: 1400, height: 950 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto(pageUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: "artifacts/rename-1-page.png" });

// find and click "Switch" (into page)
const sw = page.getByRole("button", { name: "Switch", exact: true }).first();
console.log("switch buttons:", await page.getByRole("button", { name: "Switch", exact: true }).count());
if (await sw.count()) {
  await sw.click({ force: true }).catch((e) => console.log("switch err:", e.message.split("\n")[0]));
  await page.waitForTimeout(5000);
}
await page.screenshot({ path: "artifacts/rename-2-after-switch.png" });

const settings = page.getByRole("button", { name: "Settings", exact: true }).first();
console.log("settings buttons:", await page.getByRole("button", { name: "Settings", exact: true }).count());
if (await settings.count()) {
  await settings.click({ force: true }).catch((e) => console.log("settings err:", e.message.split("\n")[0]));
  await page.waitForTimeout(5000);
}
await page.screenshot({ path: "artifacts/rename-3-after-settings.png" });
console.log("url:", page.url());

await context.close();
