# LIMOO SPY deployment notes

## Account identity contract

- The permanent account key is the Telegram numeric user ID, stored as a decimal string in `users.telegram_id`.
- Login is silent: the Mini App authenticates using Telegram's signed `WebApp.initData`; the bot does not send a welcome message, OTP, or login notification.
- `initDataUnsafe` is display-only and is never accepted by the API as proof of identity.
- Every new player must choose and save their own public display name (2–24 characters). Telegram first/last name is not copied into the public display name.
- The API validates the Telegram HMAC signature and rejects initData older than 24 hours.

## Worker resources

- Account: `mmdt` (separate from ACCESS).
- Worker: `limoo-spy-api`.
- D1 binding: `LIMOO_SPY_DB` -> `limoo-spy-db`.
- Durable Object binding: `ROOMS` -> `RoomDurableObject`.
- Secret binding: `TELEGRAM_BOT_TOKEN` is configured as a Worker secret. Never put it in Vite variables, source files, GitHub, or a chat message.

## Implemented API

- `POST /api/auth/telegram`: verifies Telegram initData and upserts the player account.
- `POST /api/rooms`: creates a private or public classic lobby, returning a six-character room code.
- `POST /api/rooms/:code/join`: joins a waiting lobby.
- `GET /api/rooms/:code`: returns the authenticated player's lobby view.
- `POST /api/rooms/:code/ready`: changes the authenticated player's ready state.
- `POST /api/rooms/:code/leave`: leaves the lobby; a waiting host leaving cancels it.
- Room creation, membership, and readiness are persisted in D1 and serialized through one Durable Object per room. Public room responses never include secret game roles or words.

## Current release state

Worker version `0.3.0` contains Telegram authentication and the first persistent room/lobby API. The Mini App's create/join/ready/leave flows now call that API and refresh lobby membership periodically.

This is still a development milestone, not a public game release. The authoritative game lifecycle (role assignment, secret-word delivery, discussion turns, voting, spy guess, results and XP), real matchmaking, voice-group allocation persistence, bot webhook/commands, frontend hosting, and end-to-end testing are not complete. Online Duel is intentionally disabled until its rules and server validation are aligned. The local demo game remains separate from online lobbies; online lobby start is disabled until the server game engine is implemented.
