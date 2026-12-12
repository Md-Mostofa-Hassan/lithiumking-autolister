import { readFileSync } from "node:fs";

const API_PATH = "/wp-json/wc/store/v1/products";
const PER_PAGE = 100;

export function loadConfig() {
  return JSON.parse(readFileSync(new URL("../config.json", import.meta.url), "utf8"));
}

/** Fetch every published product from the WooCommerce Store API (public, no auth). */
export async function fetchAllProducts(site) {
  const all = [];
  for (let page = 1; page <= 50; page++) {
    const res = await fetch(`${site}${API_PATH}?per_page=${PER_PAGE}&page=${page}&orderby=date&order=desc`, {
      headers: { "User-Agent": "LithiumKing-AutoLister/1.0" }
    });
    if (!res.ok) throw new Error(`Product API failed: ${res.status} ${res.statusText}`);
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < PER_PAGE) break;
  }
  return all;
}

/** Which of our categories does this product belong to? Most specific match wins. */
export function classify(product, categories) {
  const slugs = new Set((product.categories || []).map((c) => c.slug));
  const ordered = [...categories].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  for (const cat of ordered) {
    if (cat.slugs.some((s) => slugs.has(s))) return cat.key;
  }
  return null;
}

/** Normalise + filter products we can actually post (has image, in stock, in one of our categories). */
export function usableProducts(products, categories) {
  return products
    .map((p) => ({ ...p, categoryKey: classify(p, categories) }))
    .filter((p) => p.categoryKey && p.images?.length && p.is_in_stock !== false)
    .map((p) => ({
      id: p.id,
      name: decodeEntities(p.name),
      permalink: p.permalink,
      categoryKey: p.categoryKey,
      image: p.images[0].src,
      price: p.prices?.price ?? null,
      description: stripHtml(p.description || p.short_description || "")
    }));
}

export function stripHtml(html) {
  return decodeEntities(String(html).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

export function decodeEntities(str) {
  return String(str)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#039;/g, "'")
    .replace(/&nbsp;/g, " ");
}
