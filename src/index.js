import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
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

function loadAuthState() {
  const raw = process.env.FB_AUTH_B64
    ? Buffer.from(process.env.FB_AUTH_B64, "base64").toString("utf8")
    : process.env.FB_AUTH;
  if (!raw) throw new Error("FB_AUTH_B64 সিক্রেট পাওয়া যায়নি (GitHub Settings → Secrets → Actions)");
  return JSON.parse(raw);
}

async function main() {
  const config = loadConfig();
  const state = loadState(STATE_PATH);
  const categoryOrder = config.categories.map((c) => c.key);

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

  const authState = loadAuthState();
  const imagePath = await downloadImage(product.image);
  console.log("⬇️ Image:", imagePath);

  const { postToMarketplace } = await import("./facebook.js");
  console.log("🚀 Posting to Marketplace…");
  const result = await postToMarketplace({
    authState,
    product,
    caption: { title, description },
    imagePath,
    config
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
}

main().catch((err) => {
  console.error("❌", err.message);
  process.exit(1);
});
