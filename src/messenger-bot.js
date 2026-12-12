/**
 * Messenger auto-reply bot (local, runs 24/7 while the PC is on).
 *
 * Detection strategy (robust, time-tag independent):
 *  - Works on the Messenger "Unread" view.
 *  - Remembers each thread's last preview text (state/messenger.json baseline).
 *  - A thread is processed only when its preview CHANGED since last time
 *    (or, on the very first run, only if it is recent) – so it never digs up
 *    old conversations.
 *  - Right before replying it re-checks the real last message: if we sent it
 *    (label contains "You"), nothing is sent.
 *
 *   node src/messenger-bot.js             (real replies)
 *   node src/messenger-bot.js --dry-run   (print drafts only, no state change)
 *   node src/messenger-bot.js --once      (single pass, then exit)
 */
import { chromium } from "playwright";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { loadConfig } from "./products.js";
import { composeReply, extractQuery, searchProducts, detectLang } from "./reply-engine.js";

const DRY = process.argv.includes("--dry-run");
const ONCE = process.argv.includes("--once");
const DEBUG = process.argv.includes("--debug");
const RECHECK = process.argv.includes("--recheck");
const STATE_PATH = "state/messenger.json";
const THREAD_URL = (id) => `https://www.facebook.com/messages/t/${id}/`;
const MAX_THREADS_PER_PASS = 8;

const config = loadConfig();
const profileDir = process.env.FB_PROFILE_DIR || config.messenger?.profileDir || "fb-profile-bot";
const pollSeconds = config.messenger?.pollSeconds ?? 20;
const maxRepliesPerHour = config.messenger?.maxRepliesPerHour ?? 20;
const freshHours = config.messenger?.onlyThreadsNewerThanHours ?? 3;

const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a);
const dbg = (...a) => DEBUG && log("   ", ...a);

function loadState() {
  if (!existsSync(STATE_PATH)) return { initialized: false, baseline: {}, threads: {}, pending: {}, history: [] };
  try {
    return { initialized: false, baseline: {}, threads: {}, pending: {}, history: [], ...JSON.parse(readFileSync(STATE_PATH, "utf8")) };
  } catch {
    return { initialized: false, baseline: {}, threads: {}, pending: {}, history: [] };
  }
}
function saveState(state) {
  state.history = (state.history || []).slice(-300);
  mkdirSync(dirname(STATE_PATH), { recursive: true });
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + "\n");
}

/** "Unread message:Hi… · 16h Muted" -> "Hi…" (stable across time/read-status changes) */
export function normalizePreview(text) {
  return text
    .replace(/^Unread message:\s*/i, "")
    .replace(/^Active now\s*/i, "")
    .replace(/^Message request\s*/i, "")
    .replace(/·\s*\d+\s*[mhdwy]\b.*$/i, "")
    .replace(/\s*Muted\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseAgeHours(text) {
  const m = text.match(/·\s*(\d+)\s*([mhdw])/);
  if (!m) return null;
  const n = Number(m[1]);
  return { m: n / 60, h: n, d: n * 24, w: n * 168 }[m[2]];
}

async function openMarketplaceView(page) {
  await page.goto("https://www.facebook.com/messages/t/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(4500);
  await page.evaluate(() => {
    const span = [...document.querySelectorAll("span")].find(
      (e) => e.textContent.trim() === "Marketplace" && e.closest("[role=button]")
    );
    if (!span) return;
    const el = span.closest("[role=button]");
    const opts = { bubbles: true, cancelable: true, view: window };
    el.dispatchEvent(new PointerEvent("pointerdown", opts));
    el.dispatchEvent(new MouseEvent("mousedown", opts));
    el.dispatchEvent(new PointerEvent("pointerup", opts));
    el.dispatchEvent(new MouseEvent("mouseup", opts));
    el.dispatchEvent(new MouseEvent("click", opts));
  });
  await page.waitForTimeout(2500);
  await loadWholeThreadList(page);
}

/** The thread list is virtualised – scroll it to the bottom in steps so every thread renders. */
async function loadWholeThreadList(page) {
  for (let i = 0; i < 12; i++) {
    const moved = await page.evaluate(() => {
      const link = document.querySelector('a[href*="/messages/t/"]');
      if (!link) return false;
      let el = link.parentElement;
      while (el) {
        const st = getComputedStyle(el);
        if ((st.overflowY === "auto" || st.overflowY === "scroll") && el.scrollHeight > el.clientHeight) {
          const before = el.scrollTop;
          el.scrollTop = Math.min(el.scrollTop + el.clientHeight * 0.9, el.scrollHeight);
          return el.scrollTop !== before;
        }
        el = el.parentElement;
      }
      return false;
    });
    if (!moved) break;
    await page.waitForTimeout(900);
  }
  // back to top so the view is tidy
  await page.evaluate(() => {
    const link = document.querySelector('a[href*="/messages/t/"]');
    let el = link && link.parentElement;
    while (el) {
      const st = getComputedStyle(el);
      if ((st.overflowY === "auto" || st.overflowY === "scroll") && el.scrollHeight > el.clientHeight) {
        el.scrollTop = 0;
        return;
      }
      el = el.parentElement;
    }
  });
  await page.waitForTimeout(800);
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

/** Last message in the open thread: { text, label } or null. */
async function lastMessage(page) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await page.evaluate(() => {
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
    if (res) return res;
    await page.waitForTimeout(2000);
  }
  return null;
}

const isOutgoing = (label) => /,\s*You(:|\s)|^You\s/.test(label || "");

async function sendReply(page, text) {
  const composer = await ensureComposer(page);
  await composer.fill(text); // fill focuses the editor – no physical click needed
  await page.waitForTimeout(600);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(3000);

  const last = await lastMessage(page);
  const ok = last && isOutgoing(last.label) && last.text.includes(text.slice(0, 20));
  return ok;
}

/** Message requests have no composer until the request is accepted. */
async function ensureComposer(page) {
  const composer = page.locator('[contenteditable="true"][role="textbox"]').last();
  if ((await composer.count()) === 0) {
    const accept = page.getByText("Accept", { exact: true }).first();
    if ((await accept.count()) > 0) {
      await accept.click({ timeout: 8000 }).catch(async () => {
        // overlay-safe fallback: DOM click
        await page.evaluate(() => {
          const el = [...document.querySelectorAll("span, div, [role=button]")].find(
            (e) => e.textContent.trim() === "Accept" && e.children.length === 0
          );
          if (el) el.click();
        });
      });
      await page.waitForTimeout(3000);
    }
  }
  await composer.waitFor({ state: "visible", timeout: 15000 });
  return composer;
}

async function processCandidate(page, th, norm, state) {
  dbg(`open thread ${th.id} | ${norm.slice(0, 60)}`);
  await page.goto(THREAD_URL(th.id), { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(3500);

  const last = await lastMessage(page);
  state.baseline[th.id] = norm;
  if (!last) {
    dbg("no readable last message – skip");
    return;
  }

  // ONLY answer conversations that came from Marketplace (they carry a /marketplace/item/ banner)
  const bannerFound = await page
    .locator('a[href*="/marketplace/item/"]')
    .first()
    .waitFor({ state: "attached", timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  if (!bannerFound) {
    log(`⏭️ [${th.id}] not a Marketplace conversation – skip`);
    return;
  }

  // never answer real group chats (marketplace buyer threads are 1:1: buyer + You)
  const senderCount = await page.evaluate(() => {
    const logEl = document.querySelector('[role="log"]');
    if (!logEl) return 0;
    const senders = new Set();
    for (const k of logEl.querySelectorAll('div[dir="auto"]')) {
      let el = k;
      let label = null;
      while (el && el !== document.body) {
        if (el.getAttribute && el.getAttribute("aria-label")) {
          label = el.getAttribute("aria-label");
          break;
        }
        el = el.parentElement;
      }
      if (!label || !label.startsWith("At ")) continue;
      const m = label.replace(/^At [^,]+, /, "").match(/^(.+?)\s*:/);
      if (m) senders.add(m[1]);
    }
    return senders.size;
  });
  if (senderCount > 2) {
    log(`⏭️ [${th.id}] group chat (${senderCount} senders) – skip`);
    return;
  }

  if (isOutgoing(last.label)) {
    dbg("last message is ours – answered");
    delete state.pending[th.id];
    return;
  }
  if (state.threads[th.id]?.lastIncoming === last.text) {
    dbg("already answered this message – skip");
    delete state.pending[th.id];
    return;
  }

  const skipPatterns = config.messenger?.skipIncomingPatterns || [];
  const lower = last.text.toLowerCase();
  if (skipPatterns.some((p) => lower.includes(p.toLowerCase()))) {
    log(`🙈 [${th.id}] spam-like incoming – skip: ${last.text.slice(0, 60).replace(/\n/g, " ")}`);
    delete state.pending[th.id];
    return;
  }

  const hourAgo = Date.now() - 3600_000;
  const recentCount = (state.history || []).filter((h) => new Date(h.at).getTime() > hourAgo).length;
  if (recentCount >= maxRepliesPerHour) {
    log("⏸️ hourly reply limit reached");
    state.pending[th.id] = { lastIncoming: last.text, tries: state.pending[th.id]?.tries || 0 };
    saveState(state);
    return;
  }

  const lang = detectLang(last.text);
  const query = extractQuery(last.text);
  const products = await searchProducts(config.site, query);

  const reply = composeReply({ text: last.text, products, config, lang });

  log(`💬 [${th.id}] ← ${last.text.slice(0, 80).replace(/\n/g, " ")}`);
  log(`   ↳ ${reply.slice(0, 140).replace(/\n/g, " | ")}`);

  if (DRY) return;

  let sent = false;
  try {
    sent = await sendReply(page, reply);
  } catch (e) {
    log(`   ⚠️ send error: ${String(e.message).split("\n")[0]}`);
  }

  if (sent) {
    // only a verified send closes the thread
    state.threads[th.id] = { lastIncoming: last.text, lastRepliedAt: new Date().toISOString(), verified: true };
    delete state.pending[th.id];
    log("   ✅ reply sent");
  } else {
    // keep it in the retry queue – next pass re-opens and re-checks
    // (if the message actually went out, the thread's last message will be ours and it closes itself)
    state.pending[th.id] = { lastIncoming: last.text, tries: (state.pending[th.id]?.tries || 0) + 1 };
    log(`   ⚠️ unverified – queued for retry (#${state.pending[th.id].tries})`);
  }
  state.history.push({ thread: th.id, at: new Date().toISOString(), incoming: last.text.slice(0, 200), reply: reply.slice(0, 300), verified: sent });
  saveState(state);
}

async function main() {
  if (!existsSync(profileDir)) {
    throw new Error(`NOT_LOGGED_IN: "${profileDir}" নেই — আগে ফেসবুক লগইন করুন।`);
  }

  const context = await chromium.launchPersistentContext(profileDir, {
    headless: true,
    viewport: { width: 1366, height: 900 },
    locale: "en-US"
  });
  const page = context.pages()[0] || (await context.newPage());
  const state = loadState();

  log(`🤖 Messenger bot started (profile=${profileDir}, dry=${DRY}, debug=${DEBUG}, poll=${pollSeconds}s, initialized=${state.initialized})`);

  for (;;) {
    try {
      if (/\/login|\/checkpoint/.test(page.url())) throw new Error("FB_AUTH_EXPIRED: সেশন শেষ — লগইন করুন।");

      await openMarketplaceView(page);
      const threads = await listThreads(page);
      log(`📋 ${threads.length} threads in Marketplace view`);
      dbg("ids: " + threads.map((t) => `${t.id}[${(t.aria || "").slice(0, 12)}]`).join(" "));
      let processed = 0;
      const maxThreads = RECHECK ? 25 : MAX_THREADS_PER_PASS;
      // unanswered threads first so they are never pushed out by the per-pass limit
      threads.sort((a, b) => (state.pending[b.id] ? 1 : 0) - (state.pending[a.id] ? 1 : 0));

      for (const th of threads) {
        if (processed >= maxThreads) break;
        if (/Facebook Marketplace Assistant/i.test(th.text)) continue;

        const norm = normalizePreview(th.text);
        const prev = state.baseline[th.id];

        let candidate;
        if (!state.initialized) {
          const age = parseAgeHours(th.text);
          candidate = age !== null && age <= freshHours;
          dbg(`[first run] ${th.id} age=${age === null ? "?" : age.toFixed(1) + "h"} candidate=${candidate}`);
        } else {
          candidate = RECHECK || prev === undefined || prev !== norm || !!state.pending[th.id];
          dbg(`${th.id} changed=${candidate} pending=${!!state.pending[th.id]} prev="${(prev || "").slice(0, 40)}" now="${norm.slice(0, 40)}"`);
        }

        if (!candidate) {
          state.baseline[th.id] = norm;
          continue;
        }

        await processCandidate(page, th, norm, state);
        processed++;
      }

      if (!state.initialized) {
        state.initialized = true;
        log("🔖 baseline established");
      }
      if (!DRY) saveState(state);
    } catch (e) {
      log(`⚠️ loop error: ${String(e.message).split("\n")[0]}`);
      if (/FB_AUTH_EXPIRED/.test(e.message)) {
        await context.close().catch(() => {});
        process.exit(2);
      }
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
