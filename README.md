# LithiumKing AutoLister 🤖🔋

প্রতি ঘন্টায় একবার **Facebook Marketplace**-এ আপনার ওয়েবসাইট (lithiumking.bd) থেকে
একটা প্রোডাক্ট অটো-পোস্ট করার সিস্টেম।

**চলে আপনার নিজের পিসিতে** (Windows Task Scheduler) — পিসি ২৪ ঘন্টা অন থাকলে পুরো অটোমেশন লোকাল।
GitHub শুধু কোড আর পোস্টিং-স্টেট রাখার জন্য; **GitHub Actions ব্যবহার হয় না**, তাই ক্লাউড মিনিট খরচ শূন্য।

## কীভাবে কাজ করে

```
Windows Task Scheduler (প্রতি ঘন্টায়)
   │
   ├─ 1. lithiumking.bd  →  WooCommerce Store API থেকে সব প্রোডাক্ট
   ├─ 2. ৪ ক্যাটাগরি রাউন্ড-রবিন: ব্যাটারি → চার্জার → BMS → ব্যালেন্সার
   ├─ 3. state/posted.json দেখে সবচেয়ে পুরনো (বা কখনো পোস্ট না হওয়া) প্রোডাক্ট বাছাই
   ├─ 4. ছবি ডাউনলোড + টাইটেল/ডিস্ক্রিপশন তৈরি
   ├─ 5. Playwright দিয়ে Marketplace-এ লিস্টিং পাবলিশ (দাম ৳০)
   └─ 6. state আপডেট → GitHub-এ ছোট কমিট পুশ (Actions মিনিট লাগে না)
```

## ফাইল স্ট্রাকচার

| ফাইল | কাজ |
|---|---|
| `config.json` | সাইট, ৪ ক্যাটাগরি, দাম/লোকেশন/কন্ডিশন, লোকাল সেটিংস |
| `src/products.js` | ওয়েবসাইট থেকে প্রোডাক্ট আনা + ক্যাটাগরি ম্যাপিং |
| `src/rotate.js` | কোন ক্যাটাগরি/প্রোডাক্ট পরেরবার পোস্ট হবে তা ঠিক করে |
| `src/caption.js` | টাইটেল ও ডিস্ক্রিপশন জেনারেট করে |
| `src/facebook.js` | Playwright দিয়ে Marketplace-এ পোস্ট করে |
| `src/index.js` | মেইন এন্ট্রি পয়েন্ট (লক গার্ড + GitHub সিঙ্ক) |
| `scripts/login.js` | একবার ফেসবুকে লগইন করে `fb-profile/` সেশন বানায় |
| `scripts/run-hourly.ps1` | প্রতি ঘন্টার রান wrapper (লগ লেখে) |
| `scripts/install-hourly-task.ps1` | Windows Task Scheduler-এ টাস্ক রেজিস্টার করে |
| `state/posted.json` | কী কী পোস্ট হয়েছে তার হিসাব |
| `examples/github-actions-autolist.yml` | চাইলে ক্লাউডে চালানোর উদাহরণ (ঐচ্ছিক) |

## সেটআপ (একবার)

### ১. ডিপেন্ডেন্সি

```powershell
npm install
npx playwright install chromium
```

### ২. ফেসবুক লগইন

```powershell
npm run login
```

ব্রাউজার উইন্ডো খুলবে → ফেসবুকে লগইন করুন (2FA থাকলে সেটাও) →
লগইন ধরা পড়লে সেশন `fb-profile/`-এ সেভ হয়ে স্ক্রিপ্ট নিজেই বন্ধ হবে।

### ৩. ঘন্টাব্যাপী টাস্ক চালু

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-hourly-task.ps1
```

এখন থেকে প্রতি ঘন্টায় নিজে থেকে চলবে। লগ দেখতে: `logs\` ফোল্ডার।

### ৪. প্রথমে টেস্ট

```powershell
npm run dry     # কিছু পোস্ট না করে শুধু দেখাবে কী পোস্ট হতো
npm start       # আসল একটা পোস্ট
```

## সেটিংস বদলাতে

`config.json`:

```json
"marketplace": {
  "price": 0,                       // লিস্টিং দাম (০ = Free)
  "condition": "New",
  "category": "Electronics & computers",
  "location": "Dhaka",
  "contact": "01750-033357"
},
"local": {
  "profileDir": "fb-profile",
  "minMinutesBetweenRuns": 45,      // ডাবল পোস্ট ঠেকানোর গ্যাপ
  "syncStateToGitHub": true        // প্রতি পোস্টের পরে state পুশ করবে
}
```

- কোনো প্রোডাক্ট আবার পোস্ট করতে চাইলে `state/posted.json` থেকে তার এন্ট্রি মুছে দিন।
- কোনো ক্যাটাগরি বাদ দিতে চাইলে `config.json`-এর `categories` থেকে সরিয়ে দিন।

## টাস্ক ম্যানেজ

```powershell
# চালু টাস্ক দেখা
Get-ScheduledTask -TaskName LithiumKing-AutoLister

# টাস্ক মুছে ফেলা
Unregister-ScheduledTask -TaskName LithiumKing-AutoLister -Confirm:$false

# এখনই একবার চালানো
Start-ScheduledTask -TaskName LithiumKing-AutoLister
```

## Messenger অটো-রিপ্লাই বট 🤖💬

আলাদা টাস্ক `LithiumKing-MessengerBot` — পিসি চালু থাকলে ২৪/৭ চলে (ক্র্যাশ করলে ১০ মিনিটের মধ্যে নিজে আবার চালু হয়)।

**কী করে:**
- প্রতি ২০ সেকেন্ডে নতুন মেসেজ চেক করে, শুধু ১:১ চ্যাটে উত্তর দেয় (গ্রুপ বাদ)
- Unread ভিউয়ে চোখ রাখে; নতুন মেসেজ এলে (প্রিভিউ বদলালে) সাথে সাথে উত্তর দেয় — পুরনো থ্রেডে ঢোকে না
- দাম/স্টক আসল ক্যাটালগ (lithiumking.bd) থেকে সার্চ করে উত্তর দেয়; দাম না পেলে "দাম জানতে কল করুন" + হটলাইন
- ডেলিভারি, ওয়ারেন্টি, দোকানের ঠিকানা ইত্যাদিও উত্তর দেয়
- একই মেসেজে দুবার উত্তর দেয় না, ঘন্টায় সর্বোচ্চ ২০টি রিপ্লাই

**সেটআপ:**
```powershell
# বটের প্রোফাইলে লগইন (একবার)
node scripts/login.js fb-profile-bot
# অথবা মূল প্রোফাইল কপি করে
robocopy fb-profile fb-profile-bot /E

# টাস্ক রেজিস্টার
powershell -ExecutionPolicy Bypass -File scripts\install-messenger-task.ps1
```

**লগ:** `logs\messenger-bot.log` · **বন্ধ করতে:** `Unregister-ScheduledTask -TaskName LithiumKing-MessengerBot -Confirm:$false`

**টেস্ট:**
```powershell
npm run bot:dry   # কিছু পাঠায় না, শুধু ড্রাফট দেখায়
node scripts/reply-demo.js   # স্যাম্পল প্রশ্নে রিপ্লাই দেখায়
```

## ⚠️ সতর্কতা

- **ফেসবুক সেশন মাঝে মাঝে এক্সপায়ার হতে পারে** — তখন `npm run login` আবার চালান। লগে `FB_AUTH_EXPIRED` দেখলে এটাই কারণ।
- ফেসবুকের Terms অটোমেশন রেস্ট্রিক্ট করতে পারে — অ্যাকাউন্ট রেস্ট্রিকশনের ঝুঁকি আছে, দায় ব্যবহারকারীর।
- পিসি বন্ধ থাকলে ওই ঘন্টার পোস্ট হবে না; চালু হলে পরের ঘন্টায় চলবে (`-StartWhenAvailable`)।
- `fb-profile/`, `logs/`, `artifacts/` ফোল্ডার GitHub-এ যাবে না (`.gitignore`-এ আছে)।

## Links 🔗

- 🌐 Website: [Lithium King BD](https://lithiumking.bd/)
- 🛒 Online store: [All products](https://lithiumking.bd/store/)
- 🔋 [Lithium battery packs](https://lithiumking.bd/product-category/lithium-battery-pack/)
- 🛡️ [Smart BMS (JK & Daly)](https://lithiumking.bd/product-category/bms/)
- 🛺 [Easy bike & EV batteries](https://lithiumking.bd/product-category/easy-bike-mishuk-electric-auto-batteries/)
- ☀️ [Solar energy storage](https://lithiumking.bd/product-category/solar-energy-storage/)
- 📞 Hotline: 01750-033357 · WhatsApp: 01560-046118
