# LIMOO SPY deployment notes

## Account identity contract

- The permanent account key is the Telegram numeric user ID, stored as a decimal string in `users.telegram_id`.
- Login is silent: the Mini App authenticates using Telegram's signed `WebApp.initData`; the bot does not send a welcome message, OTP, or login notification.
- `initDataUnsafe` is display-only and is never accepted by the API as proof of identity.
- Every player chooses their own public display name (2–24 characters).
- The API validates the Telegram HMAC signature and rejects initData older than 24 hours.

## Worker resources

- Account: `mmdt` (separate from ACCESS).
- Worker: `limoo-spy-api`.
- D1 binding: `LIMOO_SPY_DB` -> `limoo-spy-db`.
- Durable Object binding: `ROOMS` -> `RoomDurableObject`.
- Secret binding: `TELEGRAM_BOT_TOKEN` is configured as a Worker secret. Never put it in Vite variables, source files, GitHub, or a chat message.

## Telegram bot experience

- `POST /telegram/webhook`: private-chat commands, callback buttons, Persian help/rules/profile replies, and a Mini App launch button.
- Commands: `/start`, `/play`, `/name`, `/create`, `/join CODE`, `/ready CODE`, `/startgame CODE`, `/status CODE`, `/role CODE`, `/vote CODE`, `/guess CODE WORD`, `/say CODE TEXT`, `/ask CODE TEXT`, `/chat CODE`, `/help`, `/rules`, and `/profile`.
- Native bot gameplay is supported in private chat using Telegram commands and inline keyboards. Players can register a chosen display name, create/join rooms, ready up, start games, receive private roles, chat/ask questions, vote, and submit the spy's final guess without opening the Mini App.
- The Mini App is a separate graphical client for the same game engine and D1 records. Starting a game from either surface sends private role DMs through the bot; votes, messages, and results use the same persistent room/game records.
- The bot's native Telegram interface uses Telegram message/keyboard styling; glass visuals and animations are provided by the Mini App. The menu button continues to launch the Mini App.
- Configure `TELEGRAM_WEBHOOK_SECRET` as a Worker secret and register the webhook with Telegram using `scripts/setup-telegram-bot.sh`.

## Implemented API

- `POST /api/auth/telegram`: verifies Telegram initData and upserts the player account.
- `POST /api/rooms`: creates a classic lobby with a six-character code and chosen word category.
- `POST /api/rooms/:code/join`, `GET /api/rooms/:code`, `POST /api/rooms/:code/ready`, `POST /api/rooms/:code/leave`.
- `POST /api/rooms/:code/start`: host-only; requires at least four players and everyone ready. The server chooses one spy and a secret word.
- `GET /api/rooms/:code/role`: returns only the authenticated player's own role; civilians receive the word, the spy does not.
- `GET /api/rooms/:code/game`: returns phase, vote progress, and the final result only after completion.
- `POST /api/rooms/:code/vote`: one private vote per player. When all players vote, the server resolves the accusation.
- `POST /api/rooms/:code/guess`: only the spy can submit the secret-word guess after being identified.
- `GET /api/rooms/:code/messages` and `POST /api/rooms/:code/message`: authenticated in-game chat and question feed.
- D1 stores room membership, game roles, votes, messages, match status and final results. A Durable Object is assigned per room.

## Current release state

Worker version `0.4.0` is deployed with Telegram authentication, persistent classic lobbies, server-side role assignment, private role retrieval, synchronized chat/questions, voting, spy guessing, result persistence, and XP/game counters.

The Mini App branch connects lobby creation/join/readiness, starts games, retrieves private roles, sends and polls chat messages, submits votes and spy guesses, and polls for final results.

This remains a development beta, not a public release. Time-based round progression, full voice-group allocation and recovery, public matchmaking, leaderboard sync, and end-to-end testing remain unfinished. The Pages project `limoo-spy-game` is created; its deployment workflow requires a GitHub Actions secret named `CLOUDFLARE_API_TOKEN` with Cloudflare Pages Edit permission. Online Duel and non-classic modes are disabled. The local demo game remains separate from online rooms.
