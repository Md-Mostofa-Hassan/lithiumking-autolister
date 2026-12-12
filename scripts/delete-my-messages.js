/**
 * Delete (Remove for everyone) the messages OUR BOT sent in one conversation.
 *
 *   node scripts/delete-my-messages.js <threadId> --visible   (PIN window + delete)
 *   node scripts/delete-my-messages.js <threadId> --dry-run   (list only)
 *
 * Only messages whose aria-label is "At ..., You: ..." AND that look bot-generated
 * (hotline number or known bot phrases) are touched. Human messages are never deleted.
 */
import { chromium } from "playwright";

const threadId = process.argv[2];
const DRY = process.argv.includes("--dry-run");
const VISIBLE = process.argv.includes("--visible");
if (!threadId || !/^\d+$/.test(threadId)) {
  console.error("usage: node scripts/delete-my-messages.js <threadId> [--visible|--dry-run]");
  process.exit(1);
}

const BOT_PHRASES = /01750-033357|LithiumKing BD|আসসালামু আলাইকুম.*স্বাগতম|Hello and welcome|Thanks for your message|ধন্যবাদ মেসেজের জন্য|ওয়ারেন্টি ও সার্ভিস|সারা বাংলাদেশে ডেলিভারি|ঘোড়াঘাট, দিনাজপুর|দাম জানতে|অর্ডার \/ পরামর্শ|বিস্তারিত:/i;

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: !VISIBLE,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto(`https://www.facebook.com/messages/t/${threadId}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);

// PIN lock: the user must enter it themselves in the visible window
const pinVisible = async () => (await page.getByText("Enter your PIN to restore your chats").count()) > 0;
if (await pinVisible()) {
  if (!VISIBLE) {
    console.error("❌ Messenger PIN lock is active – run again with --visible and enter the PIN in the window.");
    await context.close();
    process.exit(1);
  }
  console.log("🔐 PIN উইন্ডোতে আপনার PIN দিন… (৫ মিনিট পর্যন্ত অপেক্ষা করব)");
  const deadline = Date.now() + 5 * 60 * 1000;
  while (Date.now() < deadline && (await pinVisible())) {
    await page.waitForTimeout(2000);
  }
  if (await pinVisible()) {
    console.error("❌ PIN দেওয়া হয়নি।");
    await context.close();
    process.exit(1);
  }
  console.log("✅ PIN unlocked.");
}

// load older messages
for (let i = 0; i < 8; i++) {
  await page.evaluate(() => {
    const log = document.querySelector('[role="log"]');
    if (log) log.scrollTop = 0;
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1000);
}

async function markOwnMessages() {
  return page.evaluate(() => {
    document.querySelectorAll("[data-al]").forEach((e) => e.removeAttribute("data-al"));
    const log = document.querySelector('[role="log"]');
    if (!log) return [];
    const out = [];
    let i = 0;
    for (const k of log.querySelectorAll('div[dir="auto"]')) {
      let el = k;
      let label = null;
      while (el && el !== document.body) {
        if (el.getAttribute && el.getAttribute("aria-label")) {
          label = el.getAttribute("aria-label");
          break;
        }
        el = el.parentElement;
      }
      if (!label || !label.startsWith("At ") || !/, You:/.test(label)) continue;
      const id = "m" + i++;
      k.setAttribute("data-al", id);
      k.setAttribute("data-al-label", label.slice(0, 400));
      out.push({ id, label: label.slice(0, 150) });
    }
    return out;
  });
}

let done = 0;
for (let round = 0; round < 15; round++) {
  const mine = await markOwnMessages();
  const target = mine.find((m) => BOT_PHRASES.test(m.label) && !/Deleted message/i.test(m.label));
  if (!target) {
    console.log(`✅ Done. Deleted ${done} bot message(s).`);
    break;
  }
  console.log(`\n▶ [${target.id}] ${target.label}`);

  try {
    const bubble = page.locator(`[data-al="${target.id}"]`).first();
    await bubble.scrollIntoViewIfNeeded();
    const box = await bubble.boundingBox();
    if (!box) throw new Error("no bounding box");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
    await page.waitForTimeout(700);
    await bubble.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const opts = { bubbles: true, cancelable: true, view: window, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
      for (const type of ["mouseover", "mouseenter", "mousemove"]) el.dispatchEvent(new MouseEvent(type, opts));
    });
    await page.waitForTimeout(900);

    const row = bubble.locator('xpath=ancestor::div[.//div[@aria-label="Message actions"]][1]');
    const more = row.locator('[aria-label="Message actions"] [role=button]').first();
    await more.waitFor({ state: "attached", timeout: 8000 });
    const mbox = await more.boundingBox();
    if (!mbox) throw new Error("actions button has no box");
    await page.mouse.click(mbox.x + mbox.width / 2, mbox.y + mbox.height / 2);
    await page.waitForTimeout(1000);

    const items = await page.locator('[role="menuitem"]').allInnerTexts();
    console.log("   menu:", JSON.stringify(items));

    if (DRY) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      continue;
    }

    const remove = page.getByRole("menuitem", { name: /Remove for everyone/i }).first();
    await remove.waitFor({ state: "visible", timeout: 8000 });
    await remove.click();
    await page.waitForTimeout(900);

    const confirm = page.getByRole("dialog").getByRole("button", { name: /^(Remove|Remove for everyone)$/i }).first();
    if ((await confirm.count()) > 0) {
      await confirm.click();
      await page.waitForTimeout(1200);
    }
    done++;
    console.log("   ✅ removed for everyone");
    await page.waitForTimeout(1500);
  } catch (e) {
    console.log(`   ⚠️ failed: ${String(e.message).split("\n")[0]}`);
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(800);
    await page.evaluate((id) => {
      const el = document.querySelector(`[data-al="${id}"]`);
      if (el) el.setAttribute("data-al-label", "At x, You: Deleted message (skip)");
    }, target.id);
  }
}

await context.close();
