/**
 * একবার চালান: ফেসবুকে ম্যানুয়ালি লগইন করুন, তারপর সেশন auth.json-এ সেভ হবে।
 * এরপর:  base64 -w0 auth.json   → GitHub Secret FB_AUTH_B64
 * (PowerShell: [Convert]::ToBase64String([IO.File]::ReadAllBytes("auth.json")))
 */
import { chromium } from "playwright";
import readline from "node:readline/promises";

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext();
const page = await context.newPage();

await page.goto("https://www.facebook.com/login");

console.log("");
console.log("==========================================================");
console.log(" খোলা ব্রাউজার উইন্ডোতে ফেসবুকে লগইন করুন (2FA থাকলে সেটাও)");
console.log(" লগইন হয়ে হোম পেজ এলে এখানে ফিরে Enter চাপুন…");
console.log("==========================================================");

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
await rl.question("");

await context.storageState({ path: "auth.json" });
await browser.close();
rl.close();

console.log("✅ auth.json সেভ হয়েছে। এটাকে কখনো পাবলিক রিপোতে কমিট করবেন না!");
