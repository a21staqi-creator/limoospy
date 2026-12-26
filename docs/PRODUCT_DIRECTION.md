# LIMOO — Product Direction & Social Core

## Product priority

LIMOO is a social entertainment platform. The primary destination is **گفت‌وگوی ناشناسِ موضوعی و مدیریت‌شده**. The Spy game is a small secondary activity, not the home screen and not the product identity.

Priority order:
1. Social Lounge (primary)
2. Topic-based anonymous group rooms
3. Profile, reputation, preferences and safety controls
4. Discover / interests / community activities
5. Games hub (Spy is one small game)

## UX and visual system

- Brand: LIMOO. Dark premium foundation: `#080B12`, `#0A0E1A`; lemon accent `#C6F432`; supporting glass tints in violet, cyan, blue and amber.
- Use translucent glass surfaces, subtle gradient borders, soft colored glows, layered depth, restrained motion and skeleton/loading states.
- Persian-first RTL layout. Use consistent Persian punctuation, half-spaces, short polished microcopy, clear empty/error/success states, and no raw developer commands in normal user journeys.
- Telegram chat menus must use clean inline/reply keyboards (Telegram does not support arbitrary glass styling in native chat). The Mini App provides the full glass UI.
- Remove the persistent bottom Mini App keyboard button. Open the Mini App only from an explicit in-chat action/command (e.g. /app); never advertise a broken persistent menu button.
- Native bot and Mini App are separate interfaces over the same account and backend. Neither is mandatory for every feature.

## Primary social experience

Home screen should lead with:
- **گفت‌وگوی جمعی ناشناس** — topic-based rooms with pseudonymous display identities.
- **اتاق‌های موضوعی** — curated interests and moderated community rooms.
- **اتاق‌های فعال** — room discovery with participant count and topic.
- **پروفایل من** — display name, avatar, interests, activity, badges and privacy controls.
- **بازی‌ها** — secondary section; Spy is listed here, not featured as the main product.

### Safety and privacy requirements

This product may be used by teenagers. Do not build roulette-style private 1:1 matching with unknown strangers or facilitate private contact exchange. Use moderated group rooms instead:
- Pseudonyms are shown; Telegram numeric IDs, usernames, phone numbers and profile links are never exposed to other participants.
- No direct messages between strangers, no location sharing, and no contact exchange prompts.
- Text-only initially; no image, video, audio, file, external-link or invite-link sharing in public rooms.
- Per-user rate limits, flood controls, message length limits, cooldowns and spam filtering.
- Report, block, leave, mute and moderator escalation controls are visible and easy to reach.
- Moderation actions are auditable; reported content is retained only as needed for review and abuse handling.
- Clear community rules, age-appropriate topics and active moderation. Do not imply that anonymity guarantees safety.
- No fake human accounts or undisclosed AI participants. Any AI helper must be explicitly labelled.

## Profile

A profile is a real interactive section, not a command tutorial:
- Profile overview card with display name, avatar, level/XP, badges and activity summary.
- Edit name via button -> prompt/state -> save; never require users to know /name.
- Interests and notification preferences.
- Privacy and safety center: blocked users, reports/help, account controls.
- In the bot, use an inline menu and guided prompts; in Mini App, use glass cards and proper form validation.

## Bot copy and navigation

Tone: confident, welcoming, concise Persian. Avoid generic replies such as "پیامت دریافت شد" for unsupported actions; show clear next steps and helpful buttons.
Suggested welcome:
«🍋 به LIMOO خوش اومدی
اینجا می‌تونی وارد جمع‌های موضوعی بشی، با هویت نمایشی خودت گفتگو کنی، آدم‌های هم‌سلیقه پیدا کنی و گاهی هم بازی کنی.
از یک گفت‌وگوی خوب شروع کنیم؟»

Main navigation:
- 💬 گفت‌وگوی ناشناس
- 🪩 اتاق‌های موضوعی
- 👤 پروفایل من
- 🏆 دستاوردها
- 🎮 بازی‌ها
- ⚙️ تنظیمات و امنیت
- 🆘 راهنما و پشتیبانی

## Delivery plan

### Phase 1 — product shell
- Rework bot welcome/menu/copy around social lounge.
- Remove game-first positioning and persistent Mini App keyboard.
- Add a dedicated Mini App entry action only where explicitly requested.
- Rebuild Mini App home and navigation around Social Lounge.

### Phase 2 — social backend
- Design D1 tables for rooms, memberships, messages, reports, blocks, moderation actions and per-user rate limits.
- Add authenticated room discovery, join/leave, send/list messages, report/block and moderator endpoints.
- Enforce membership and safety rules server-side; never trust client-supplied Telegram IDs.

### Phase 3 — polish
- Profile, interests, badges, room discovery filters, empty/loading/error states, accessibility and RTL QA.
- Keep Spy game accessible under Games without dominating the home screen.

## Release gate

Do not claim the social chat is live until migrations are applied, API endpoints are deployed, Mini App build succeeds, and multi-account Telegram tests verify room membership, message isolation, reporting, blocking and moderation.