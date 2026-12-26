#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

printf "Telegram Bot Token: "
read -rs BOT_TOKEN
printf "\n"
if [[ -z "${BOT_TOKEN:-}" ]]; then
  echo "توکن خالی است؛ عملیات لغو شد."
  exit 1
fi

COMMANDS="$(jq -n '[
 {command:"start",description:"ورود به LIMOO SPY"},
 {command:"play",description:"منوی بازی"},
 {command:"name",description:"ثبت نام نمایشی"},
 {command:"create",description:"ساخت اتاق داخل ربات"},
 {command:"join",description:"ورود با کد اتاق"},
 {command:"ready",description:"اعلام آمادگی"},
 {command:"startgame",description:"شروع بازی (میزبان)"},
 {command:"status",description:"وضعیت اتاق"},
 {command:"role",description:"دریافت نقش محرمانه"},
 {command:"vote",description:"رأی‌گیری"},
 {command:"guess",description:"حدس کلمه (جاسوس)"},
 {command:"say",description:"ارسال پیام در بازی"},
 {command:"ask",description:"ثبت سؤال در بازی"},
 {command:"chat",description:"مشاهده گفت‌وگوی بازی"},
 {command:"help",description:"راهنمای بازی"},
 {command:"rules",description:"قوانین بازی"},
 {command:"profile",description:"پروفایل مأمور"},
 {command:"app",description:"باز کردن فضای اصلی LIMOO"},
 {command:"admin",description:"پنل مدیریت (فقط مالک)"}
]')"

echo "در حال بروزرسانی فهرست دستورات ربات..."
curl -fsS -X POST "https://api.telegram.org/bot${BOT_TOKEN}/setMyCommands" \
  -H "Content-Type: application/json" \
  --data "$(jq -n --argjson commands "$COMMANDS" '{commands:$commands}')" | jq -e '.ok == true' >/dev/null

unset BOT_TOKEN COMMANDS
echo "دستورات بازی با موفقیت به‌روزرسانی شدند."
