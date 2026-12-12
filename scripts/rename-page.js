/**
 * Rename a Facebook Page (new Pages experience).
 *   node scripts/rename-page.js <pageUrl> --dry-run          (open dialog, print, cancel)
 *   node scripts/rename-page.js <pageUrl> "New Page Name"    (rename for real)
 */
import { chromium } from "playwright";

const pageUrl = process.argv[2];
const args = process.argv.slice(3);
const DRY = args.includes("--dry-run");
const VISIBLE = args.includes("--visible");
const newName = args.find((a) => !a.startsWith("--"));
if (!pageUrl || (!DRY && !newName)) {
  console.error('usage: node scripts/rename-page.js <pageUrl> ["New Name"] [--dry-run|--visible]');
  process.exit(1);
}

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: !VISIBLE,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

// 1. open the page and switch into it if needed
await page.goto(pageUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);
const swNow = page.getByRole("button", { name: "Switch Now", exact: true }).first();
if (await swNow.count()) {
  await swNow.click().catch(() => {});
  await page.waitForTimeout(4000);
}

// 2. settings -> name & username
await page.goto("https://www.facebook.com/settings/?tab=additional_profile_info_category", {
  waitUntil: "domcontentloaded",
  timeout: 60000
});
await page.waitForTimeout(10000);

const leaf = page.getByText("Name", { exact: true }).first();
const rowBtn = leaf.locator('xpath=ancestor::div[@role="button"][1]');

async function robustClick(loc) {
  try {
    await loc.click({ timeout: 8000 });
    return "click";
  } catch {}
  // keyboard activation – overlays can't intercept this
  try {
    await loc.evaluate((el) => {
      el.focus();
    });
    await page.keyboard.press("Enter");
    return "focus+enter";
  } catch {}
  await loc.evaluate((el) => el.click()).catch(() => {});
  return "js-click";
}

console.log("name row:", await robustClick(rowBtn));
await page.waitForTimeout(3000);

const dlg = page.getByRole("dialog").last();
const dlgText = (await dlg.innerText().catch(() => "")).slice(0, 500);
const input = dlg.locator('input[type="text"], textarea').first();
const current = await input.inputValue().catch(() => null);

console.log(JSON.stringify({ dialog: dlgText, currentValue: current }, null, 2));

if (DRY) {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
} else {
  await input.fill(newName);
  await page.waitForTimeout(800);
  const review = dlg.getByRole("button", { name: /review change/i }).first();
  console.log("review:", await robustClick(review));
  await page.waitForTimeout(4000);

  const step2 = await page.getByRole("dialog").last().innerText().catch(() => "");
  console.log("after review:", JSON.stringify(step2.slice(0, 400)));

  const confirm = page
    .getByRole("dialog")
    .last()
    .getByRole("button", { name: /^(confirm|save|save changes|done|change name|submit|submit for approval)$/i })
    .first();
  if ((await confirm.count()) > 0) {
    console.log("submit:", await robustClick(confirm));
    await page.waitForTimeout(4000);

    // password confirmation – the user types it in a visible window, never shared with the agent
    if (await page.getByText("Confirm your password").count()) {
      if (!VISIBLE) {
        console.log("🔑 password confirmation required – rerun with --visible and enter it in the window");
      } else {
        console.log("🔑 ব্রাউজার উইন্ডোতে আপনার পাসওয়ার্ড দিয়ে Confirm চাপুন… (৫ মিনিট অপেক্ষা করব)");
        const deadline = Date.now() + 5 * 60 * 1000;
        while (Date.now() < deadline && (await page.getByText("Confirm your password").count())) {
          await page.waitForTimeout(3000);
        }
      }
    }

    await page.waitForTimeout(3000);
    const after = await page.locator("body").innerText();
    console.log("after save – contains new name:", after.includes(newName));
    console.log("after save dialog:", JSON.stringify((await page.getByRole("dialog").last().innerText().catch(() => "")).slice(0, 300)));
  } else {
    console.log("no confirm button found – stopping before submit");
  }
}

await context.close();
