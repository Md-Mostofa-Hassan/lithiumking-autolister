# RESTORE গাইড 🔄
## নতুন পিসিতে বা ক্র্যাশের পর সব আবার চালু করার নিয়ম

## রিপোতে যা সেভ আছে
- সব কোড: Marketplace অটো-পোস্টার, Messenger অটো-রিপ্লাই, পেজ-রিনেম হেল্পার, ডিবাগ স্ক্রিপ্ট
- কনফিগ: `config.json` (৬ ক্যাটাগরি, দাম, লোকেশন, লিমিট)
- পোস্টিং-স্টেট: `state/posted.json` (কোন প্রোডাক্ট পোস্ট হয়েছে)
- সেটআপ স্ক্রিপ্ট: `scripts/install-hourly-task.ps1`, `scripts/install-messenger-task.ps1`
- পেজ-প্ল্যান: `docs/pages-plan.md`

## রিপোতে যা ইচ্ছাকৃতভাবে নেই (নিরাপত্তা/প্রাইভেসি)
| জিনিস | কারণ |
|---|---|
| `fb-profile/`, `fb-profile-bot/` | ফেসবুক সেশন — কখনো GitHub-এ নয় |
| `auth.json` | সেশন টোকেন |
| `logs/`, `state/messenger.json` | ব্যক্তিগত মেসেজ প্রিভিউ |
| পাসওয়ার্ড / PIN | এজেন্ট কখনো রাখে না |

## রিস্টোর ধাপ (নতুন পিসিতে)

```powershell
# ১. কোড আনা
git clone https://github.com/Md-Mostofa-Hassan/lithiumking-autolister.git
cd lithiumking-autolister
npm install
npx playwright install chromium

# ২. ফেসবুক লগইন (মূল প্রোফাইল – পোস্টারের জন্য)
node scripts/login.js

# ৩. ফেসবুক লগইন (বটের আলাদা প্রোফাইল – Messenger-এর জন্য)
node scripts/login.js fb-profile-bot

# ৪. ঘন্টায় Marketplace পোস্ট টাস্ক
powershell -ExecutionPolicy Bypass -File scripts\install-hourly-task.ps1

# ৫. Messenger অটো-রিপ্লাই টাস্ক
powershell -ExecutionPolicy Bypass -File scripts\install-messenger-task.ps1
```

## টেস্ট
```powershell
npm run dry        # পোস্ট না করে দেখায় কী পোস্ট হতো
npm run bot:dry    # বট কিছু পাঠায় না, শুধু ড্রাফট দেখায়
node scripts/check-listings.js   # Marketplace-এ লিস্টিংগুলো আছে কি না
```

## টিপস
- সেশন এক্সপায়ার হলে: `node scripts/login.js fb-profile-bot` আবার চালান
- সব থামাতে: `schtasks /Change /TN LithiumKing-AutoLister /DISABLE` ও `/TN LithiumKing-MessengerBot /DISABLE`
- ক্যাটাগরি বদলাতে: `config.json`-এর `categories`
