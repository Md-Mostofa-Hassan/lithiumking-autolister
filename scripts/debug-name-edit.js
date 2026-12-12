/** Open the additional_profile_info_category settings and list Name-related controls. */
import { chromium } from "playwright";

const context = await chromium.launchPersistentContext("fb-profile-bot", {
  headless: true,
  viewport: { width: 1366, height: 900 },
  locale: "en-US"
});
const page = context.pages()[0] || (await context.newPage());

await page.goto("https://www.facebook.com/MasterSolarBD/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);
const swNow = page.getByRole("button", { name: "Switch Now", exact: true }).first();
if (await swNow.count()) {
  await swNow.click().catch(() => {});
  await page.waitForTimeout(4000);
}

await page.goto("https://www.facebook.com/settings/?tab=additional_profile_info_category", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);

const info = await page.evaluate(() => {
  const body = document.body.innerText;
  const idx = body.indexOf("Name");
  const leaf = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === "Name");
  const chain = [];
  let el = leaf;
  for (let i = 0; i < 8 && el; i++) {
    chain.push({ i, tag: el.tagName, role: el.getAttribute("role"), href: el.getAttribute("href") || undefined });
    el = el.parentElement;
  }
  const editBtns = [...document.querySelectorAll('[role=button], a')]
    .filter((b) => /edit|change/i.test(b.textContent))
    .map((b) => ({ text: b.textContent.trim().slice(0, 40), href: b.getAttribute("href") }))
    .slice(0, 15);
  return { url: location.href, around: idx >= 0 ? body.slice(Math.max(0, idx - 50), idx + 350) : body.slice(0, 600), chain, editBtns };
});
console.log(JSON.stringify(info, null, 2));
await context.close();
