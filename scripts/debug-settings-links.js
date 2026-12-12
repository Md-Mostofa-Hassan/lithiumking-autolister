/** Inspect page settings after switching into the page. */
import { chromium } from "playwright";

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto("https://www.facebook.com/MasterSolarBD/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);
const swNow = page.getByRole("button", { name: "Switch Now", exact: true }).first();
if (await swNow.count()) {
  await swNow.click().catch(() => {});
  await page.waitForTimeout(5000);
}

await page.goto("https://www.facebook.com/settings/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(5000);

const links = await page.evaluate(() =>
  [...document.querySelectorAll('a[href*="/settings/"]')]
    .map((a) => ({ text: a.textContent.trim().slice(0, 50), href: a.getAttribute("href") }))
    .filter((x) => x.text)
    .slice(0, 40)
);
console.log(JSON.stringify(links, null, 2));
await context.close();
