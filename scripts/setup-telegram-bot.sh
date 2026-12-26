#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

ACCOUNT_ID="519671449df1635a7dc0e312c8325c44"
WORKER_NAME="limoo-spy-api"
WEBHOOK_URL="https://limoo-spy-api.limoo-spy.workers.dev/telegram/webhook"
MINI_APP_URL="https://limoo-spy-game.pages.dev/?autostart=1"

command -v curl >/dev/null || { echo "curl نصب نیست."; exit 1; }
command -v jq >/dev/null || { echo "jq نصب نیست."; exit 1; }

printf "Cloudflare API Token (Workers Scripts: Edit): "
read -rs CF_API_TOKEN
printf "\nTelegram Bot Token: "
read -rs BOT_TOKEN
printf "\nOwner Telegram numeric ID: "
read OWNER_TELEGRAM_ID
printf "\n"

if [[ -z "$CF_API_TOKEN" || -z "$BOT_TOKEN" || ! "$OWNER_TELEGRAM_ID" =~ ^[0-9]+$ ]]; then
  echo "توکن خالی است؛ عملیات لغو شد."
  exit 1
fi

WEBHOOK_SECRET="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"
SECRET_BODY="$(jq -n --arg name "TELEGRAM_WEBHOOK_SECRET" --arg text "$WEBHOOK_SECRET" '{name:$name,text:$text,type:"secret_text"}')"

echo "در حال ثبت کلید امن وب‌هوک روی Worker..."
CF_RESULT="$(curl -fsS -X PUT "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/workers/scripts/$WORKER_NAME/secrets" \
  -H "Authorization: Bearer $CF_API_TOKEN" \
  -H "Content-Type: application/json" \
  --data "$SECRET_BODY")"
echo "$CF_RESULT" | jq -e '.success == true' >/dev/null

OWNER_SECRET_BODY="$(jq -n --arg name "OWNER_TELEGRAM_ID" --arg text "$OWNER_TELEGRAM_ID" '{name:$name,text:$text,type:"secret_text"}')"
echo "در حال ثبت شناسه مالک به‌صورت Secret..."
OWNER_RESULT="$(curl -fsS -X PUT "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/workers/scripts/$WORKER_NAME/secrets" \
  -H "Authorization: Bearer $CF_API_TOKEN" \
  -H "Content-Type: application/json" \
  --data "$OWNER_SECRET_BODY")"
echo "$OWNER_RESULT" | jq -e '.success == true' >/dev/null

echo "در حال اتصال وب‌هوک تلگرام..."
WEBHOOK_BODY="$(jq -n --arg url "$WEBHOOK_URL" --arg secret "$WEBHOOK_SECRET" '{url:$url,secret_token:$secret,allowed_updates:["message","callback_query"],drop_pending_updates:true}')"
curl -fsS -X POST "https://api.telegram.org/bot$BOT_TOKEN/setWebhook" \
  -H "Content-Type: application/json" --data "$WEBHOOK_BODY" | jq -e '.ok == true' >/dev/null

echo "در حال ثبت دستورات ربات..."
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
 {command:"admin",description:"پنل مدیریت (فقط مالک)"}
]')"
curl -fsS -X POST "https://api.telegram.org/bot$BOT_TOKEN/setMyCommands" \
  -H "Content-Type: application/json" --data "$(jq -n --argjson commands "$COMMANDS" '{commands:$commands}')" | jq -e '.ok == true' >/dev/null

echo "در حال تنظیم معرفی ربات..."
curl -fsS -X POST "https://api.telegram.org/bot$BOT_TOKEN/setMyDescription" \
  --data-urlencode 'description=🍋 LIMOO SPY | لیمو اسپای
🕵️ جاسوس بین شماست؛ پیداش کن!
🎭 بازی گروهی راز، فریب و هیجان
⚡ Trust No One!' | jq -e '.ok == true' >/dev/null

curl -fsS -X POST "https://api.telegram.org/bot$BOT_TOKEN/setMyShortDescription" \
  --data-urlencode 'short_description=بازی گروهی جاسوسی؛ نقش محرمانه بگیر، سرنخ‌ها را پیدا کن و جاسوس را شناسایی کن.' | jq -e '.ok == true' >/dev/null

echo "در حال تنظیم دکمه ثابت ورود به بازی..."
MENU_BODY="$(jq -n --arg url "$MINI_APP_URL" '{menu_button:{type:"web_app",text:"🎮 بازی LIMOO",web_app:{url:$url}}}')"
curl -fsS -X POST "https://api.telegram.org/bot$BOT_TOKEN/setChatMenuButton" \
  -H "Content-Type: application/json" --data "$MENU_BODY" | jq -e '.ok == true' >/dev/null

unset CF_API_TOKEN BOT_TOKEN OWNER_TELEGRAM_ID WEBHOOK_SECRET SECRET_BODY OWNER_SECRET_BODY OWNER_RESULT WEBHOOK_BODY COMMANDS MENU_BODY CF_RESULT
echo
echo "اتصال ربات انجام شد."
echo "Webhook: $WEBHOOK_URL"
echo "Mini App: $MINI_APP_URL"
echo "توکن‌ها و کلید وب‌هوک در ترمینال نمایش داده نشدند."
