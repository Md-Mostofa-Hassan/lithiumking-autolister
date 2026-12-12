/** What does the bot's Messenger page show right now? */
import { chromium } from "playwright";

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());
await page.goto("https://www.facebook.com/messages/t/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);
console.log(
  JSON.stringify({
    url: page.url(),
    title: await page.title(),
    body: (await page.locator("body").innerText()).slice(0, 300),
    marketplaceSpan: await page.getByText("Marketplace", { exact: true }).count()
  }, null, 2)
);
await context.close();
