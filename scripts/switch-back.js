/** Switch the bot's browser session back to the personal profile. */
import { chromium } from "playwright";

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto("https://www.facebook.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);

const avatar = page.locator('[aria-label*="Account"], [aria-label*="profile"]').last();
await avatar.click({ force: true }).catch(() => {});
await page.waitForTimeout(2500);

const items = await page.locator('[role="menuitem"], [role="button"]').allInnerTexts();
console.log("menu:", JSON.stringify(items.filter((t) => t.trim()).slice(0, 20)));

// switch back to the personal profile
const personal = page.getByRole("menuitem", { name: "Milon Hasan", exact: true }).first();
if ((await personal.count()) === 0) {
  const alt = page.getByText("Milon Hasan", { exact: true }).first();
  if (await alt.count()) await alt.click({ force: true }).catch(() => {});
} else {
  await personal.click({ force: true }).catch(() => {});
}
await page.waitForTimeout(6000);

const body = await page.locator("body").innerText();
console.log("now personal:", /What's on your mind, Milon Hasan/.test(body) || !/What's on your mind, Master Solar/.test(body));
console.log("body start:", body.slice(0, 150).replace(/\n/g, " | "));

await context.close();
