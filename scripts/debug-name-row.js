/** Find what is clickable next to the Name row in Page setup. */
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

await page.goto("https://www.facebook.com/settings/?tab=pages", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);

const info = await page.evaluate(() => {
  const leaf = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === "Name");
  if (!leaf) return "no Name leaf";
  let el = leaf;
  const chain = [];
  for (let i = 0; i < 8 && el; i++) {
    const cs = getComputedStyle(el);
    chain.push({
      i,
      tag: el.tagName,
      role: el.getAttribute("role"),
      href: el.getAttribute("href") || undefined,
      cursor: cs.cursor,
      text: (el.textContent || "").trim().slice(0, 60)
    });
    el = el.parentElement;
  }
  return chain;
});
console.log(JSON.stringify(info, null, 2));
await context.close();
