/** Go to Page setup and find the Name edit control. */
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
  await page.waitForTimeout(4000);
}

await page.goto("https://www.facebook.com/settings/?tab=pages", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);

const info = await page.evaluate(() => {
  const body = document.body.innerText;
  const idx = body.indexOf("Name");
  return {
    url: location.href,
    hasName: idx >= 0,
    around: idx >= 0 ? body.slice(Math.max(0, idx - 100), idx + 400) : body.slice(0, 800),
    buttons: [...document.querySelectorAll('[role=button], a')].map((b) => b.textContent.trim()).filter((t) => /edit/i.test(t)).slice(0, 10)
  };
});
console.log(JSON.stringify(info, null, 2));
await context.close();
