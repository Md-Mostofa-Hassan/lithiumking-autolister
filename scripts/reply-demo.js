/**
 * Reply engine demo: node scripts/reply-demo.js
 * Shows how the Messenger bot would answer different customer messages.
 */
import { loadConfig } from "../src/products.js";
import { composeReply, extractQuery, searchProducts, detectLang } from "../src/reply-engine.js";

const config = loadConfig();

const samples = [
  "JK BMS 150A এর দাম কত?",
  "24V 100Ah LiFePO4 battery price?",
  "Hi Milon! Please let us know how we can help you.",
  "আপনাদের দোকান কোথায়?",
  "ডেলিভারি চার্জ কত?",
  "ওয়ারেন্টি আছে?",
  "আসসালামু আলাইকুম",
  "সোলার প্যানেল ৫৫০W আছে?"
];

for (const text of samples) {
  const lang = detectLang(text);
  const query = extractQuery(text);
  const products = await searchProducts(config.site, query);
  const reply = composeReply({ text, products, config, lang });
  console.log("─".repeat(60));
  console.log("👤", text, `(lang=${lang}, query="${query}", found=${products.length})`);
  console.log("🤖", reply.replace(/\n/g, "\n   "));
}
