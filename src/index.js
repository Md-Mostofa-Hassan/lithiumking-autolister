import { writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { execFileSync } from "node:child_process";
import { loadConfig, fetchAllProducts, usableProducts } from "./products.js";
import { loadState, saveState } from "./state.js";
import { pickNext } from "./rotate.js";
import { buildCaption } from "./caption.js";

const DRY_RUN = process.argv.includes("--dry-run") || process.env.DRY_RUN === "1";
const STATE_PATH = process.env.STATE_PATH || "state/posted.json";

async function downloadImage(url) {
  const res = await fetch(url, { headers: { "User-Agent": "LithiumKing-AutoLister/1.0" } });
  if (!res.ok) throw new Error(`Image download failed: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = extname(new URL(url).pathname) || ".jpg";
  const dir = mkdtempSync(join(tmpdir(), "autolister-"));
  const file = join(dir, `photo${ext}`);
  writeFileSync(file, buf);
  return file;
}

/** Cloud mode: FB_AUTH_B64 secret. Local mode: persistent Chromium profile (already logged in). */
function resolveAuth(config) {
  const raw = process.env.FB_AUTH_B64
    ? Buffer.from(process.env.FB_AUTH_B64, "base64").toString("utf8")
    : process.env.FB_AUTH;
  if (raw) return { authState: JSON.parse(raw) };

  const profileDir = process.env.FB_PROFILE_DIR || config.local?.profileDir || "fb-profile";
  if (!existsSync(profileDir)) {
    throw new Error(`NOT_LOGGED_IN: "${profileDir}" প্রোফাইল নেই — আগে \`npm run login\` চালিয়ে ফেসবুকে লগইন করুন।`);
  }
  return { profileDir };
}

function syncStateToGitHub(config) {
  if (!config.local?.syncStateToGitHub || process.env.NO_GIT_SYNC === "1") return;
  try {
    const opts = { stdio: ["ignore", "pipe", "pipe"] };
    const changed = execFileSync("git", ["status", "--porcelain", "state/"], opts).toString().trim();
    if (!changed) return;
    execFileSync("git", ["add", "state/posted.json"], opts);
    execFileSync("git", ["commit", "-m", `chore: state update ${new Date().toISOString()}`], opts);
    execFileSync("git", ["push"], opts);
    console.log("☁️ State GitHub-এ সিঙ্ক হয়েছে।");
  } catch (e) {
    console.warn("⚠️ GitHub সিঙ্ক ব্যর্থ (পোস্ট ঠিক আছে):", String(e.message).split("\n")[0]);
  }
}

async function main() {
  const config = loadConfig();
  const state = loadState(STATE_PATH);
  const categoryOrder = config.categories.map((c) => c.key);

  // Guard: never post twice within a short window (scheduler double-fire / manual run)
  const minGap = config.local?.minMinutesBetweenRuns ?? 45;
  if (!DRY_RUN && state.lastRunAt) {
    const mins = (Date.now() - new Date(state.lastRunAt).getTime()) / 60000;
    if (mins < minGap) {
      console.log(`⏭️ শেষ রান ${mins.toFixed(0)} মিনিট আগে — ডাবল পোস্ট ঠেকাতে স্কিপ করছি।`);
      return;
    }
  }

  console.log("🌐 Fetching products from", config.site);
  const raw = await fetchAllProducts(config.site);
  const products = usableProducts(raw, config.categories);
  console.log(`📦 ${raw.length} products → ${products.length} usable in ${categoryOrder.join(" / ")}`);

  const product = pickNext(products, state, categoryOrder);
  if (!product) {
    console.log("⚠️ No product to post. Done.");
    return;
  }

  const { title, description } = buildCaption(product, config);
  console.log("────────────────────────────────");
  console.log(`🛒 Product : ${product.name} (#${product.id})`);
  console.log(`📂 Category: ${product.categoryKey}`);
  console.log(`📝 Title   : ${title}`);
  console.log(`📝 Desc    :\n${description}`);
  console.log("────────────────────────────────");

  if (DRY_RUN) {
    console.log("🧪 DRY RUN – nothing posted.");
    return;
  }

  const auth = resolveAuth(config);
  const imagePath = await downloadImage(product.image);
  console.log("⬇️ Image:", imagePath);

  const prevRunAt = state.lastRunAt;
  state.lastRunAt = new Date().toISOString();
  saveState(STATE_PATH, state);

  try {
    const { postToMarketplace } = await import("./facebook.js");
    console.log("🚀 Posting to Marketplace…");
    const result = await postToMarketplace({
      ...auth,
      product,
      caption: { title, description },
      imagePath,
      config,
      screenshotDir: "artifacts"
    });
    console.log("✅ Posted:", result.url);

    state.lastCategory = product.categoryKey;
    state.posted[product.id] = new Date().toISOString();
    state.history.push({
      productId: product.id,
      name: product.name,
      category: product.categoryKey,
      postedAt: new Date().toISOString(),
      url: result.url
    });
    saveState(STATE_PATH, state);
    syncStateToGitHub(config);
  } catch (err) {
    state.lastRunAt = prevRunAt; // allow retry on next run
    saveState(STATE_PATH, state);
    throw err;
  }
}

main().catch((err) => {
  console.error("❌", err.message);
  process.exit(1);
});
