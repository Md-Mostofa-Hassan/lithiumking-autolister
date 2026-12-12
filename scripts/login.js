/**
 * একবার চালান: ব্রাউজার উইন্ডো খুলবে → ফেসবুকে লগইন করুন (2FA সহ)।
 * লগইন ধরা পড়লে সেশন fb-profile/ ফোল্ডারে সেভ হয়ে স্ক্রিপ্ট নিজেই বন্ধ হবে।
 *
 *   npm run login
 */
import { chromium } from "playwright";
import { loadConfig } from "../src/products.js";

const config = loadConfig();
const profileDir = process.argv[2] || process.env.FB_PROFILE_DIR || config.local?.profileDir || "fb-profile";

const context = await chromium.launchPersistentContext(profileDir, {
  headless: false,
  viewport: { width: 1280, height: 860 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto("https://www.facebook.com/login");

console.log("");
console.log("==========================================================");
console.log(" ব্রাউজার উইন্ডোতে ফেসবুকে লগইন করুন (2FA থাকলে সেটাও)");
console.log(" লগইন হয়ে গেলে স্ক্রিপ্ট নিজে থেকে সেশন সেভ করে বন্ধ হবে");
console.log("==========================================================");

const deadline = Date.now() + 10 * 60 * 1000; // 10 minutes
let loggedIn = false;

while (Date.now() < deadline) {
  await page.waitForTimeout(3000);
  const url = page.url();
  const onLogin = /\/login|\/checkpoint/.test(url);
  const hasComposer = await page
    .locator('[aria-label="Create a post"], [aria-label*="What\'s on your mind"], [role="navigation"]')
    .count()
    .catch(() => 0);
  if (!onLogin && hasComposer > 0) {
    loggedIn = true;
    break;
  }
}

await page.waitForTimeout(2000);
await context.close();

if (loggedIn) {
  console.log(`✅ লগইন সফল! সেশন সেভ হয়েছে → ${profileDir}/`);
  process.exit(0);
}
console.error("❌ লগইন শনাক্ত হয়নি (১০ মিনিট টাইমআউট)। আবার `npm run login` চালান।");
process.exit(1);
