import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const CREATE_URL = "https://www.facebook.com/marketplace/create/item";

/**
 * Post one product to Facebook Marketplace.
 *
 * Two modes:
 *  - profileDir: persistent Chromium profile (local PC, already logged in)  ← default
 *  - authState : Playwright storageState JSON (cloud / GitHub Actions)
 */
export async function postToMarketplace({ profileDir, authState, product, caption, imagePath, config, screenshotDir = "artifacts" }) {
  mkdirSync(screenshotDir, { recursive: true });

  const viewport = { width: 1366, height: 900 };
  let browser = null;
  let context;
  if (profileDir) {
    context = await chromium.launchPersistentContext(profileDir, { headless: true, viewport, locale: "en-US" });
  } else {
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({ storageState: authState, locale: "en-US", viewport });
  }

  const page = context.pages()[0] || (await context.newPage());

  const shot = async (name) => {
    const file = `${screenshotDir}/${name}-${Date.now()}.png`;
    await page.screenshot({ path: file, fullPage: true }).catch(() => {});
    console.error(`📸 screenshot: ${file}`);
  };

  try {
    await page.goto(CREATE_URL, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(5000);

    if (/\/login|\/checkpoint/.test(page.url())) {
      throw new Error("FB_AUTH_EXPIRED: Facebook সেশন নেই/শেষ — `npm run login` চালিয়ে আবার লগইন করুন।");
    }

    // 1. photo
    const fileInput = page.locator('input[type="file"][accept*="image"]').first();
    await fileInput.waitFor({ state: "attached", timeout: 30000 });
    await fileInput.setInputFiles(imagePath);
    await page.waitForTimeout(3000);

    // 2. title
    await fillLabelled(page, "Title", caption.title);

    // 3. price (0 = Free)
    await fillLabelled(page, "Price", String(config.marketplace.price));

    // 4. category
    await pickFromCombobox(page, "Category", config.marketplace.category);

    // 5. condition
    await pickFromCombobox(page, "Condition", config.marketplace.condition);

    // 6. description
    await fillLabelled(page, "Description", caption.description);

    // 7. brand (optional)
    await fillLabelled(page, "Brand", config.marketplace.brand, { optional: true });

    // 8. Next -> Publish
    await clickButton(page, "Next");
    await page.waitForTimeout(3000);
    await clickButton(page, "Publish");

    // 9. verify
    await page.waitForTimeout(8000);
    const url = page.url();
    const body = (await page.locator("body").innerText().catch(() => "")) || "";
    if (/create\/item/.test(url) && !/Your listings|listed/i.test(body)) {
      await shot("publish-unverified");
      throw new Error(`PUBLISH_UNVERIFIED: পাবলিশের নিশ্চয়তা পাওয়া যায়নি (url=${url})`);
    }

    return { ok: true, url };
  } catch (err) {
    await shot("error");
    throw err;
  } finally {
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  }
}

async function fillLabelled(page, label, value, { optional = false } = {}) {
  const field = page.getByLabel(label, { exact: false }).first();
  try {
    await field.waitFor({ state: "visible", timeout: optional ? 5000 : 20000 });
    await field.fill(value);
  } catch (e) {
    if (optional) return;
    throw new Error(`FIELD_NOT_FOUND: "${label}" ফিল্ড পাওয়া যায়নি (${e.message.split("\n")[0]})`);
  }
}

async function pickFromCombobox(page, name, optionText) {
  const combo = page.getByRole("combobox", { name, exact: false }).first();
  await combo.waitFor({ state: "visible", timeout: 20000 });
  await combo.click();
  await page.waitForTimeout(1200);

  const candidates = [
    page.getByRole("option", { name: optionText, exact: true }),
    page.getByRole("option", { name: new RegExp(escapeRe(optionText), "i") }),
    page.getByRole("button", { name: new RegExp("^" + escapeRe(optionText), "i") })
  ];
  for (const loc of candidates) {
    const count = await loc.count().catch(() => 0);
    if (count > 0) {
      await loc.first().click();
      await page.waitForTimeout(800);
      return;
    }
  }
  throw new Error(`OPTION_NOT_FOUND: "${name}" ড্রপডাউনে "${optionText}" অপশন পাওয়া যায়নি`);
}

async function clickButton(page, name) {
  const btn = page.getByRole("button", { name, exact: true }).first();
  await btn.waitFor({ state: "visible", timeout: 30000 });
  for (let i = 0; i < 20; i++) {
    const disabled = await btn.getAttribute("aria-disabled").catch(() => null);
    if (disabled !== "true") break;
    await page.waitForTimeout(1000);
  }
  await btn.click();
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
