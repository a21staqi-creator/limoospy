# LIMOO SPY deployment notes

## Account identity contract

- The permanent account key is the Telegram numeric user ID, stored as a decimal string in `users.telegram_id`.
- Login is silent: the Mini App authenticates using Telegram's signed `WebApp.initData`; the bot does not send a welcome message, OTP, or login notification.
- `initDataUnsafe` is display-only and is never accepted by the API as proof of identity.
- Every new player chooses their own public display name (2–24 characters). Telegram first/last name is not copied into the public display name.
- The API validates the Telegram HMAC signature and rejects initData older than 24 hours.

## Required Worker secret

Set `TELEGRAM_BOT_TOKEN` as a Cloudflare Worker secret for `limoo-spy-api`. Never put it in Vite variables, source files, GitHub, or a chat message.

## Current release state

The `/api/auth/telegram` endpoint validates signed Telegram initData and stores the account in D1. The profile screen calls it when a player saves a chosen display name. The Worker has been deployed, but the `TELEGRAM_BOT_TOKEN` secret is not yet configured, so authentication intentionally returns HTTP 503 until the owner adds that secret. This is an authentication foundation, not a complete game release. Room lifecycle, matchmaking, authoritative game state, private role delivery, voting, persistent voice-group allocation, bot webhook, and production end-to-end tests still need implementation before public launch.
