/**
 * Reply engine: incoming Messenger text -> polite, positive reply.
 * Prices & stock come from the real product catalogue (lithiumking.bd Store API).
 * Never invents a price: if the product can't be matched, it asks for the model
 * and offers the hotline.
 */

import { decodeEntities } from "./products.js";

const BN_RANGE = /[\u0980-\u09FF]/;

export function detectLang(text) {
  return BN_RANGE.test(text) ? "bn" : "en";
}

const STOPWORDS = new Set([
  "price", "dam", "daam", "koto", "kto", "tk", "taka", "rate", "how", "much", "is", "are", "the",
  "do", "you", "have", "stock", "available", "ache", "ase", "ki", "kii", "er", "ar", "of", "for",
  "please", "pls", "sir", "vai", "bhai", "bro", "hello", "hi", "hey",
  "this", "that", "it", "my", "me", "your", "our", "was", "were", "will", "can", "could", "would",
  "should", "what", "which", "when", "where", "who", "why", "and", "or", "but", "not", "no", "yes",
  "ok", "okay", "dear", "thanks", "thank", "here", "there", "now", "still", "any", "some",
  "দাম", "কত", "টাকা", "কি", "কী", "আছে", "নাই", "নেই", "এর", "এই", "ও", "আর", "ভাই", "স্যার",
  "প্লিজ", "হ্যালো", "সালাম", "আসসালামু", "আলাইকুম", "কোন", "কোথায়", "একটা", "দিবেন", "দেবেন",
  "যাবে", "কবে", "মডেল", "চাই", "চাচ্ছি", "লাগবে", "কতটা", "এটা", "এটি", "আমি", "আমার", "আপনার",
  "আপনি", "কিছু", "থাকে", "থাকবে", "না", "হবে", "করে", "দিয়ে"
]);

/** Pull a search phrase out of a message: "BMS 150A এর দাম কত?" -> "BMS 150A" */
export function extractQuery(text) {
  const tokens = text
    .replace(/[?!।,.;:'"()\[\]{}]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t) => !STOPWORDS.has(t.toLowerCase()));
  return tokens.join(" ").slice(0, 80);
}

/** GET only – search products on the site. Returns [] on any failure. */
export async function searchProducts(site, query) {
  if (!query) return [];
  try {
    const res = await fetch(
      `${site}/wp-json/wc/store/v1/products?search=${encodeURIComponent(query)}&per_page=5`,
      { headers: { "User-Agent": "LithiumKing-AutoLister/1.0" } }
    );
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

/** Score a product against the customer's text (token overlap). */
export function scoreProduct(product, text) {
  const name = (product.name || "").toLowerCase();
  const tokens = text.toLowerCase().match(/[a-z0-9]+|[\u0980-\u09FF]+/g) || [];
  let score = 0;
  for (const t of tokens) {
    if (t.length < 2) continue;
    if (name.includes(t)) score += t.length >= 4 ? 2 : 1;
  }
  return score;
}

export function formatPrice(product) {
  const p = product.prices;
  if (!p || p.price == null) return null;
  const minor = Number(p.currency_minor_unit ?? 2);
  const value = Number(p.price) / 10 ** minor;
  if (!Number.isFinite(value) || value <= 0) return null; // "price on request" products
  return "৳" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function isInStock(product) {
  return product.is_in_stock !== false;
}

/** Compose the reply. `text` = customer message, `products` = search results.
 *  `contextText` (optional) = message + listing title, used only to score products. */
export function composeReply({ text, contextText, products, config, lang }) {
  const contact = config.marketplace.contact;
  const L = lang || detectLang(text);
  const t = text.toLowerCase();
  const scoringText = contextText || text;

  const wants =
    /\b(price|dam|daam|koto|tk|taka|rate)\b|how much|দাম|কত|টাকা|মূল্য|রেট/.test(t);
  const stockQ = /\b(stock|available|ache|ase|ready|paybo)\b|আছে|স্টক|পাবো|পাব|কবে/.test(t);
  const delivery = /deliver|delivery|courier|ship|ডেলিভারি|কুরিয়ার|পাঠা|পাঠাবেন|শিপিং/.test(t);
  const warranty = /warrant|guarantee|ওয়ারেন্টি|গ্যারান্টি|সার্ভিস/.test(t);
  const location = /where|location|address|shop|কোথায়|ঠিকানা|দোকান|লোকেশন/.test(t);
  const greeting = /^(hi|hello|hey|salam|assalamu|আসসালামু|সালাম|হ্যালো|হাই)/.test(t.trim());

  const best = (products || [])
    .map((p) => ({ p, s: scoreProduct(p, scoringText) }))
    .sort((a, b) => b.s - a.s)[0];
  const match = best && best.s >= 4 ? best.p : null;

  if (match) {
    const price = formatPrice(match);
    const inStock = isInStock(match);
    const link = match.permalink;
    const name0 = decodeEntities(match.name || "");
    const name = name0.length > 60 ? name0.slice(0, 57).trimEnd() + "…" : name0;
    if (L === "bn") {
      return [
        `হ্যাঁ, ${name} আমাদের কাছে আছে ✅`,
        price ? `💰 দাম: ${price}` : `💰 দাম জানতে কল করুন: 📞 ${contact}`,
        inStock ? `📦 স্টক: আছে` : `📦 স্টক: এই মুহূর্তে নেই, তবে শীঘ্রই আসছে`,
        `🔗 ${link}`,
        `অর্ডার করতে চাইলে বলুন, আমাদের টিম সাথে সাথে সহযোগিতা করবে। 📞 ${contact}`
      ]
        .filter(Boolean)
        .join("\n");
    }
    return [
      `Yes, ${name} is available ✅`,
      price ? `💰 Price: ${price}` : `💰 For price call: 📞 ${contact}`,
      inStock ? `📦 Stock: in stock` : `📦 Stock: currently out, restocking soon`,
      `🔗 ${link}`,
      `Want to order? Our team will help you right away. 📞 ${contact}`
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (delivery) {
    return L === "bn"
      ? `জি, সারা বাংলাদেশে ডেলিভারি দিই 🚚 (কুরিয়ার ও পোস্ট অফিস)। আমাদের ঠিকানা: ঘোড়াঘাট, দিনাজপুর। যেকোনো প্রশ্নে: 📞 ${contact}`
      : `Yes, we deliver all over Bangladesh 🚚 (courier & post office). We are in Ghoraghat, Dinajpur. Any question: 📞 ${contact}`;
  }

  if (warranty) {
    return L === "bn"
      ? `জি, আমাদের পণ্যে ওয়ারেন্টি ও সার্ভিস সাপোর্ট আছে ✅ বিস্তারিত জানতে: 📞 ${contact}`
      : `Yes, our products come with warranty and service support ✅ Details: 📞 ${contact}`;
  }

  if (location) {
    return L === "bn"
      ? `আমরা ঘোড়াঘাট, দিনাজপুরে আছি 📍 সারাদেশে ডেলিভারি দিই। যোগাযোগ: 📞 ${contact}`
      : `We are located in Ghoraghat, Dinajpur 📍 and deliver across Bangladesh. Contact: 📞 ${contact}`;
  }

  if (wants || stockQ) {
    return L === "bn"
      ? `জি, এটি আমাদের কাছে আছে ✅ দাম ও স্টক কনফার্ম করতে প্রোডাক্টের নাম/মডেল বা ছবি পাঠান, সাথে সাথে জানিয়ে দিচ্ছি। 📞 ${contact}`
      : `Yes, we have it ✅ Send the product name/model or a photo and I will confirm price and stock right away. 📞 ${contact}`;
  }

  if (greeting) {
    return L === "bn"
      ? `ওয়া আলাইকুমুস সালাম 🌟 LithiumKing BD-তে স্বাগতম! আপনি কী খুঁজছেন বললে সাথে সাথে দাম ও স্টক জানিয়ে দিচ্ছি। হটলাইন: 📞 ${contact}`
      : `Hello and welcome to LithiumKing BD 🌟 Tell me what you are looking for and I will share price and stock right away. Hotline: 📞 ${contact}`;
  }

  return L === "bn"
    ? `ধন্যবাদ মেসেজের জন্য 🌟 আপনার প্রশ্নটা আমাদের টিমকে জানাচ্ছি — দ্রুত উত্তর পাবেন। আরও কিছু জানতে চাইলে লিখুন, অথবা কল করুন: 📞 ${contact}`
    : `Thanks for your message 🌟 Our team will get back to you shortly. Feel free to ask anything else, or call: 📞 ${contact}`;
}
