# LithiumKing AutoLister 🤖🔋

প্রতি ঘন্টায় একবার **Facebook Marketplace**-এ আপনার ওয়েবসাইট (lithiumking.bd) থেকে
একটা প্রোডাক্ট অটো-পোস্ট করার সিস্টেম — GitHub Actions-এ চলে।

## কীভাবে কাজ করে

```
GitHub Actions (প্রতি ঘন্টা, cron "0 * * * *")
   │
   ├─ 1. lithiumking.bd  →  WooCommerce Store API থেকে সব প্রোডাক্ট
   ├─ 2. ৪ ক্যাটাগরি ফিল্টার: ব্যাটারি → চার্জার → BMS → ব্যালেন্সার (রাউন্ড-রবিন)
   ├─ 3. state/posted.json দেখে সবচেয়ে পুরনো (বা কখনো পোস্ট না হওয়া) প্রোডাক্ট বাছাই
   ├─ 4. ছবি ডাউনলোড + টাইটেল/ডিস্ক্রিপশন তৈরি
   ├─ 5. Playwright দিয়ে Marketplace-এ লিস্টিং পাবলিশ (দাম ৳০)
   └─ 6. state আপডেট করে রিপোতে কমিট
```

## ফাইল স্ট্রাকচার

| ফাইল | কাজ |
|---|---|
| `config.json` | সাইট, ৪ ক্যাটাগরি, দাম/লোকেশন/কন্ডিশন ইত্যাদি সেটিংস |
| `src/products.js` | ওয়েবসাইট থেকে প্রোডাক্ট আনা + ক্যাটাগরি ম্যাপিং |
| `src/rotate.js` | কোন ক্যাটাগরি/প্রোডাক্ট পরেরবার পোস্ট হবে তা ঠিক করে |
| `src/caption.js` | টাইটেল ও ডিস্ক্রিপশন জেনারেট করে |
| `src/facebook.js` | Playwright দিয়ে Marketplace-এ পোস্ট করে |
| `src/index.js` | মেইন এন্ট্রি পয়েন্ট |
| `scripts/login.js` | একবার ফেসবুকে লগইন করে `auth.json` সেশন বানায় |
| `state/posted.json` | কী কী পোস্ট হয়েছে তার হিসাব |
| `.github/workflows/autolist.yml` | প্রতি ঘন্টার GitHub Actions ওয়ার্কফ্লো |

## সেটআপ (একবার)

### ১. ডিপেন্ডেন্সি ইনস্টল

```bash
npm install
npx playwright install chromium
```

### ২. ফেসবুক সেশন তৈরি (একবার, নিজের পিসিতে)

```bash
npm run login
```

ফেসবুকে লগইন করুন (2FA থাকলে সেটাও), তারপর টার্মিনালে Enter চাপুন → `auth.json` তৈরি হবে।

### ৩. GitHub Secret যোগ করুন

`auth.json`-কে base64 করুন:

- PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("auth.json")) | Set-Clipboard`
- Linux/Mac: `base64 -w0 auth.json`

তারপর GitHub রিপোতে: **Settings → Secrets and variables → Actions → New repository secret**
- নাম: `FB_AUTH_B64`
- মান: base64 স্ট্রিং

### ৪. চালু করুন

ওয়ার্কফ্লো নিজে থেকেই প্রতি ঘন্টায় চলবে। প্রথমে ম্যানুয়ালি টেস্ট করতে:
**Actions → AutoLister – hourly Marketplace post → Run workflow → dry_run ✓**

## সেটিংস বদলাতে

`config.json` এডিট করুন:

```json
"marketplace": {
  "price": 0,                       // লিস্টিং দাম (০ = Free)
  "condition": "New",
  "category": "Electronics & computers",
  "location": "Dhaka",
  "contact": "01750-033357"
}
```

- বিভিন্ন দাম চাইলে `price` বদলান।
- কোনো প্রোডাক্ট আবার পোস্ট করতে চাইলে `state/posted.json` থেকে তার এন্ট্রি মুছে দিন।

## ⚠️ সতর্কতা

- **ফেসবুক সেশন মাঝে মাঝে এক্সপায়ার হবে** — তখন আবার `npm run login` করে
  `FB_AUTH_B64` সিক্রেট আপডেট করতে হবে। সেশন শেষ হলে ওয়ার্কফ্লো `FB_AUTH_EXPIRED` এরর দেবে।
- GitHub Actions-এর ক্লাউড IP থেকে ফেসবুকে অটোমেশন করলে মাঝে মাঝে ফেসবুক
  চেকপয়েন্ট/ক্যাপচা দিতে পারে। সমস্যা হলে বিকল্প হলো নিজের পিসি/সার্ভারে স্ক্রিপ্ট চালানো।
- এক ঘন্টায় একটার বেশি পোস্ট হবে না (cron + concurrency লক)।
- ফেসবুকের নিজস্ব নিয়ম (Terms) অনুযায়ী অটোমেশন রেস্ট্রিক্টেড হতে পারে — অ্যাকাউন্ট
  রেস্ট্রিকশনের ঝুঁকি আছে, দায় আপনার।
