/** Clear any leftover draft text from a thread composer (never sends). */
import { chromium } from "playwright";

const thread = process.argv[2];
const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());
await page.goto(`https://www.facebook.com/messages/t/${thread}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(7000);

const composer = page.locator('[contenteditable="true"][role="textbox"]').last();
await composer.focus();
await page.keyboard.press("Control+A");
await page.keyboard.press("Delete");
for (let i = 0; i < 5; i++) await page.keyboard.press("Backspace");

console.log(JSON.stringify({ remaining: await composer.innerText() }));
await context.close();
