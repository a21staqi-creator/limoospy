# LIMOO SPY — Cloudflare Deployment Checklist

This project is completely decoupled from any existing production infrastructure and is ready to connect to your **independent Cloudflare account** and **dedicated Telegram bot**.

## 1. Create Resources
1. Create a new D1 database: `wrangler d1 create limoo-spy-db`
2. Apply the schema: `wrangler d1 execute limoo-spy-db --file=./cloudflare/schema.sql`
3. Copy `cloudflare/wrangler.toml.example` to `wrangler.toml` and insert your `database_id`.
4. Enable **Cloudflare Calls** in your dashboard for real-time WebRTC voice rooms.

## 2. Configure Secrets (Never commit secrets)
```bash
wrangler secret put TELEGRAM_BOT_TOKEN
wrangler secret put CF_CALLS_APP_ID
wrangler secret put CF_CALLS_APP_SECRET
```

## 3. Connect Frontend
Set the following environment variables for Vite:
```env
VITE_API_BASE_URL="https://limoo-spy-api.your-subdomain.workers.dev"
VITE_WS_BASE_URL="wss://limoo-spy-api.your-subdomain.workers.dev"
VITE_ENABLE_CLOUDFLARE="true"
```

## Security Model
- Roles and secret words are computed exclusively inside `GameRoomDurableObject`.
- Each player receives only their own `match:role_private` WebSocket event.
- Telegram `initData` HMAC-SHA256 verification must run server-side inside the Worker.
