/** Check that recent auto-posted listings actually exist on Marketplace. */
import { chromium } from "playwright";

const context = await chromium.launchPersistentContext("fb-profile", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto("https://www.facebook.com/marketplace/you/selling", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(7000);

const titles = ["73V 25A", "JIKONG", "58.4V 25A", "Active Balancer", "Longking 314", "CATL 100"];
const found = {};
for (const t of titles) {
  found[t] = (await page.getByText(t, { exact: false }).count()) > 0;
}
const body = (await page.locator("body").innerText()).slice(0, 400);
console.log(JSON.stringify({ found, body }, null, 2));

await context.close();
