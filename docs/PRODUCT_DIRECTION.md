# LIMOO — Product Direction

## Product split (critical)

LIMOO has two distinct experiences inside one Telegram bot. Do not merge them.

### 1. Native Telegram bot — the social product
The **main product is anonymous chat inside the Telegram bot itself**, inspired by the polished onboarding and guided flows of anonymous-chat bots such as Mongram. Users must be able to use chat without opening the Mini App.

Bot-native features:
- Anonymous, topic-based group chat rooms with pseudonymous display names.
- Browse available rooms, join, leave, pause notifications and see room rules.
- Guided profile setup and editing with inline buttons and step-by-step prompts; never force users to memorize slash commands.
- Conversation controls: report, block, mute, leave and request moderator help.
- A proper home menu, profile, preferences, safety center, help and support.
- Thoughtful Persian copy, clear confirmations, empty states and error recovery.

Because this service may be used by teenagers, launch with moderated group rooms rather than random private 1:1 stranger matching. Never reveal Telegram IDs, usernames, phone numbers, profile links or other identifying account data. Start text-only; disallow sharing contact details, location, external links, media and files in public rooms. Add rate limits, spam controls, reporting and moderator escalation. Anonymity must not be presented as a guarantee of safety.

### 2. Mini App — games only
The existing Mini App remains the **game environment**:
- Spy game and future party games.
- Game rooms, roles, votes, rounds, scores and game-related profile stats.
- Launch it only from an explicit in-chat button/command.
- Remove the persistent bottom Mini App keyboard button. Do not move anonymous chat into the Mini App or redesign the Mini App as the chat home.

The bot and Mini App may share Telegram identity and account records, but each has its own user experience and responsibilities.

## Bot information architecture

Main menu (native Telegram inline keyboard):
1. 💬 گفت‌وگوی ناشناس
2. 🪩 اتاق‌های موضوعی
3. 👤 پروفایل من
4. 🏆 اعتبار و دستاوردها
5. ⚙️ تنظیمات و حریم خصوصی
6. 🎮 بازی‌ها
7. 🆘 راهنما و پشتیبانی

The «گفت‌وگوی ناشناس» action opens a guided bot-native flow, not a Web App:
- Explain the room rules and pseudonymous identity.
- Show topic/room discovery.
- Let the user join a moderated room.
- Provide a persistent inline control message for leave, mute, report and help.
- Messages are sent and received in the Telegram private bot conversation, while room membership and messages are stored server-side.

## Profile UX

A profile is a separate guided section:
- Display name, avatar if supported, level/reputation and activity.
- Edit name by pressing a button, then replying to the prompt.
- Interests and notification preferences.
- Privacy, blocked users, reports and help.
- Do not expose raw commands as the primary user journey.

## Visual and writing system

- Brand spelling: LIMOO.
- Dark foundation: `#080B12`, `#0A0E1A`; lemon accent `#C6F432`; supporting violet, cyan, blue and amber highlights.
- The Mini App can use true glassmorphism, translucent panels, gradient borders, soft glows and motion.
- Native Telegram keyboards cannot be arbitrarily styled as glass; use elegant inline buttons, emoji, spacing and concise premium copy that match the brand.
- Persian-first RTL, correct half-spaces, punctuation, concise microcopy, consistent terms and polished success/error/empty states.
- Never send generic fallback text such as «پیامت دریافت شد» when the action is unsupported. Explain the next step.

Suggested welcome:
«🍋 به LIMOO خوش اومدی!
اینجا می‌تونی با یک هویت نمایشی وارد جمع‌های موضوعی بشی، گفت‌وگو کنی و آدم‌های هم‌سلیقه‌ات رو در اتاق‌های مدیریت‌شده پیدا کنی.
از کجا شروع کنیم؟»

## Implementation phases

### Phase 1 — bot-native social foundation
- Replace the game-first bot home menu and welcome message with the social-first menu above.
- Add a dedicated guided profile flow.
- Add bot-native room discovery, join/leave and text messaging.
- Store membership and messages in D1; enforce room membership on every operation.
- Add report/block/mute/moderation controls, message rate limits and audit records.
- Keep the Mini App launch as a separate «🎮 ورود به بازی‌ها» action only.

### Phase 2 — quality and scale
- Topic filters, room activity, reputation, achievements and notification preferences.
- Robust Telegram delivery retries and clear states for users who have not started the bot.
- Admin moderation queue, user reports and abuse controls.
- Accessibility, RTL and multi-account tests.

## Release gate

Do not claim anonymous chat is live until D1 migrations are applied, bot-native room and messaging handlers are deployed, and multi-account Telegram tests verify room isolation, pseudonym privacy, rate limits, leave/block/report flows and moderator actions. The Mini App must remain game-focused throughout.