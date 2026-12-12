/** Debug: inspect the Messenger page state in the bot profile. */
import { chromium } from "playwright";

const thread = process.argv[2];
if (!thread) {
  console.error("usage: node scripts/debug-composer.js <threadId>");
  process.exit(1);
}

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto(`https://www.facebook.com/messages/t/${thread}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(8000);

const diag = await page.evaluate(() => ({
  url: location.href,
  title: document.title,
  editables: [...document.querySelectorAll("[contenteditable]")].map((e) => ({
    ce: e.getAttribute("contenteditable"),
    role: e.getAttribute("role"),
    aria: e.getAttribute("aria-label"),
    visible: !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length)
  })),
  bodyStart: document.body.innerText.slice(0, 250)
}));

const out = { diag };

const composer = page.locator('[contenteditable="true"][role="textbox"]').last();
out.composerCount = await composer.count();

try {
  await composer.focus({ timeout: 8000 });
  out.focus = "ok";
  await composer.fill("__AUTOLISTER_TEST__", { timeout: 8000 });
  out.fill = "ok";
  out.written = await composer.innerText();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Backspace");
  out.cleared = (await composer.innerText()) === "";
} catch (e) {
  out.error = String(e.message).split("\n")[0];
}

console.log(JSON.stringify(out, null, 2));
await context.close();
