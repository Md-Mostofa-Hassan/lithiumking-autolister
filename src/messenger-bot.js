/**
 * Messenger auto-reply bot (local, runs 24/7 while the PC is on).
 *
 * - Uses its own Chromium profile (fb-profile-bot) so it never fights with
 *   the hourly Marketplace poster over the profile lock.
 * - Only replies to 1:1 conversations whose LAST message is from the customer
 *   and arrived recently (no digging up old threads).
 * - Prices/stock come from the real catalogue; it never invents a price.
 *
 *   node src/messenger-bot.js            (real replies)
 *   node src/messenger-bot.js --dry-run  (print drafts only)
 */
import { chromium } from "playwright";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { loadConfig } from "./products.js";
import { composeReply, extractQuery, searchProducts, detectLang } from "./reply-engine.js";

const DRY = process.argv.includes("--dry-run");
const ONCE = process.argv.includes("--once");
const STATE_PATH = "state/messenger.json";
const THREAD_URL = (id) => `https://www.facebook.com/messages/t/${id}/`;

const config = loadConfig();
const profileDir = process.env.FB_PROFILE_DIR || "fb-profile-bot";
const pollSeconds = config.messenger?.pollSeconds ?? 20;
const maxRepliesPerHour = config.messenger?.maxRepliesPerHour ?? 20;
const freshHours = config.messenger?.onlyThreadsNewerThanHours ?? 3;

const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a);

function loadState() {
  if (!existsSync(STATE_PATH)) return { threads: {}, history: [] };
  try {
    return { threads: {}, history: [], ...JSON.parse(readFileSync(STATE_PATH, "utf8")) };
  } catch {
    return { threads: {}, history: [] };
  }
}
function saveState(state) {
  state.history = (state.history || []).slice(-300);
  mkdirSync(dirname(STATE_PATH), { recursive: true });
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + "\n");
}

function parseAgeHours(text) {
  const m = text.match(/·\s*(\d+)\s*([mhdw])/);
  if (!m) return null;
  const n = Number(m[1]);
  return { m: n / 60, h: n, d: n * 24, w: n * 168 }[m[2]];
}

async function listThreads(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('a[href*="/messages/t/"]')]
      .filter((a) => /\/messages\/t\/\d+/.test(a.getAttribute("href") || ""))
      .map((a) => ({
        id: (a.getAttribute("href").match(/\/messages\/t\/(\d+)/) || [])[1],
        text: a.textContent.trim(),
        aria: a.getAttribute("aria-label") || ""
      }))
  );
}

/** Last message in the open thread: { text, outgoing } or null. */
async function lastMessage(page) {
  return page.evaluate(() => {
    const logEl = document.querySelector('[role="log"]');
    if (!logEl) return null;
    const items = [...logEl.querySelectorAll('div[dir="auto"]')]
      .map((k) => {
        let el = k;
        let label = null;
        while (el && el !== document.body) {
          if (el.getAttribute && el.getAttribute("aria-label")) {
            label = el.getAttribute("aria-label");
            break;
          }
          el = el.parentElement;
        }
        return { text: k.textContent.trim(), label };
      })
      .filter((x) => x.label && x.label.startsWith("At "));
    return items.length ? items[items.length - 1] : null;
  });
}

async function sendReply(page, text) {
  const composer = page.locator('[contenteditable="true"][role="textbox"]').last();
  await composer.waitFor({ state: "visible", timeout: 15000 });
  await composer.click();
  await composer.fill(text);
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(2500);
}

async function main() {
  if (!existsSync(profileDir)) {
    throw new Error(`NOT_LOGGED_IN: "${profileDir}" নেই — আগে এই প্রোফাইলে ফেসবুক লগইন করুন।`);
  }

  const context = await chromium.launchPersistentContext(profileDir, {
    headless: true,
    viewport: { width: 1366, height: 900 },
    locale: "en-US"
  });
  const page = context.pages()[0] || (await context.newPage());
  const state = loadState();

  log(`🤖 Messenger bot started (profile=${profileDir}, dry=${DRY}, poll=${pollSeconds}s)`);

  await page.goto("https://www.facebook.com/messages/t/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(5000);

  for (;;) {
    try {
      if (/\/login|\/checkpoint/.test(page.url())) {
        throw new Error("FB_AUTH_EXPIRED: সেশন শেষ — লগইন করুন।");
      }

      const threads = await listThreads(page);
      log(`📋 ${threads.length} threads visible`);

      for (const th of threads) {
        try {
          if (th.aria.startsWith("Group chat")) continue;
          if (/message unavailable/i.test(th.text)) continue;
          const age = parseAgeHours(th.text);
          if (age === null || age > freshHours) continue;

          const previewAfterName = th.text.replace(/^[^:]*?(You|আপনি):/, "You:");
          if (/^You:/i.test(previewAfterName)) continue; // we spoke last

          const replied = state.threads[th.id];
          const hourAgo = Date.now() - 3600_000;
          const recent = (state.history || []).filter((h) => new Date(h.at).getTime() > hourAgo).length;
          if (recent >= maxRepliesPerHour) {
            log("⏸️ hourly reply limit reached");
            break;
          }

          await page.goto(THREAD_URL(th.id), { waitUntil: "domcontentloaded", timeout: 60000 });
          await page.waitForTimeout(3000);

          const last = await lastMessage(page);
          if (!last || /, You:/.test(last.label || "")) continue;
          if (replied && replied.lastIncoming === last.text) continue;

          const lang = detectLang(last.text);
          const query = extractQuery(last.text);
          const products = await searchProducts(config.site, query);
          const reply = composeReply({ text: last.text, products, config, lang });

          log(`💬 [${th.id}] ← ${last.text.slice(0, 80)}`);
          log(`   ↳ [${products.length} match] ${reply.slice(0, 120).replace(/\n/g, " | ")}`);

          if (!DRY) {
            await sendReply(page, reply);
            state.threads[th.id] = { lastIncoming: last.text, lastRepliedAt: new Date().toISOString() };
            state.history.push({ thread: th.id, at: new Date().toISOString(), incoming: last.text.slice(0, 200), reply: reply.slice(0, 300) });
            saveState(state);
            log("   ✅ reply sent");
          }

          await page.goto("https://www.facebook.com/messages/t/", { waitUntil: "domcontentloaded", timeout: 60000 });
          await page.waitForTimeout(2500);
        } catch (e) {
          log(`⚠️ thread ${th.id}: ${String(e.message).split("\n")[0]}`);
        }
      }
    } catch (e) {
      log(`⚠️ loop error: ${String(e.message).split("\n")[0]}`);
      if (/FB_AUTH_EXPIRED/.test(e.message)) {
        await context.close().catch(() => {});
        process.exit(2);
      }
      await page.goto("https://www.facebook.com/messages/t/", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
    }

    if (ONCE) break;
    await page.waitForTimeout(pollSeconds * 1000);
  }

  await context.close().catch(() => {});
}

main().catch((e) => {
  console.error("❌", e.message);
  process.exit(1);
});
