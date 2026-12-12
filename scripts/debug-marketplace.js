/** Debug: what does the Messenger page look like in the bot's browser? */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

mkdirSync("artifacts", { recursive: true });

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto("https://www.facebook.com/messages/t/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: "artifacts/messenger-before.png" });

const clicked = await page.evaluate(() => {
  const span = [...document.querySelectorAll("span")].find(
    (e) => e.textContent.trim() === "Marketplace" && e.closest("[role=button]")
  );
  if (!span) return false;
  const el = span.closest("[role=button]");
  const opts = { bubbles: true, cancelable: true, view: window };
  el.dispatchEvent(new PointerEvent("pointerdown", opts));
  el.dispatchEvent(new MouseEvent("mousedown", opts));
  el.dispatchEvent(new PointerEvent("pointerup", opts));
  el.dispatchEvent(new MouseEvent("mouseup", opts));
  el.dispatchEvent(new MouseEvent("click", opts));
  return true;
});

await page.waitForTimeout(3000);
await page.screenshot({ path: "artifacts/messenger-after.png" });

const links = await page.evaluate(() =>
  [...document.querySelectorAll('a[href*="/messages/t/"]')]
    .filter((a) => /\/messages\/t\/\d+/.test(a.getAttribute("href") || ""))
    .map((a) => ({ id: (a.getAttribute("href").match(/\/messages\/t\/(\d+)/) || [])[1], text: a.textContent.trim().slice(0, 80) }))
);

console.log(JSON.stringify({ clicked, count: links.length, links }, null, 2));
await context.close();
