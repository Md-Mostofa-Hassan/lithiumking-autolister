/** Check whether the Messenger PIN dialog can be dismissed. */
import { chromium } from "playwright";

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());
await page.goto("https://www.facebook.com/messages/t/1422858023128123/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);

const pinText = () => page.getByText("Enter your PIN to restore your chats").count();
const out = { before: await pinText() };

await page.keyboard.press("Escape");
await page.waitForTimeout(800);
out.afterEscape = await pinText();

// look for a close / X button on the dialog
const closeBtn = page.locator('[role="dialog"] [aria-label="Close"], [role="dialog"] [aria-label="X"], [aria-label="Close"]').first();
out.closeBtnCount = await closeBtn.count();
if (out.closeBtnCount > 0) {
  await closeBtn.click({ force: true }).catch(() => {});
  await page.waitForTimeout(800);
  out.afterClose = await pinText();
}

console.log(JSON.stringify(out));
await context.close();
