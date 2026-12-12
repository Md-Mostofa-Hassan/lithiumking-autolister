/** One last attempt: click "Switch Now" with a trusted click, then try page settings. */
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
console.log("Switch Now buttons:", await page.getByRole("button", { name: "Switch Now", exact: true }).count());
if (await swNow.count()) {
  await swNow.click().catch((e) => console.log("click err:", e.message.split("\n")[0]));
  await page.waitForTimeout(5000);
}

const body = await page.locator("body").innerText();
console.log("still shows switch prompt:", /Switch into/.test(body));

await page.goto("https://www.facebook.com/MasterSolarBD/settings/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(5000);
console.log("settings url:", page.url());
const sbody = await page.locator("body").innerText();
console.log(sbody.slice(0, 600));

await context.close();
