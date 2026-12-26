-- LIMOO native Telegram social chat foundation
CREATE TABLE IF NOT EXISTS social_rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  max_members INTEGER NOT NULL DEFAULT 250,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS social_memberships (
  room_id INTEGER NOT NULL,
  telegram_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','left','banned')),
  joined_at INTEGER NOT NULL,
  last_message_at INTEGER NOT NULL DEFAULT 0,
  muted_until INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(room_id, telegram_id),
  FOREIGN KEY(room_id) REFERENCES social_rooms(id) ON DELETE CASCADE,
  FOREIGN KEY(telegram_id) REFERENCES users(telegram_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS social_messages (
  id TEXT PRIMARY KEY,
  room_id INTEGER NOT NULL,
  sender_telegram_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 400),
  status TEXT NOT NULL DEFAULT 'visible' CHECK(status IN ('visible','hidden','removed')),
  created_at INTEGER NOT NULL,
  FOREIGN KEY(room_id) REFERENCES social_rooms(id) ON DELETE CASCADE,
  FOREIGN KEY(sender_telegram_id) REFERENCES users(telegram_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS social_blocks (
  blocker_telegram_id TEXT NOT NULL,
  blocked_telegram_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(blocker_telegram_id, blocked_telegram_id),
  CHECK(blocker_telegram_id <> blocked_telegram_id),
  FOREIGN KEY(blocker_telegram_id) REFERENCES users(telegram_id) ON DELETE CASCADE,
  FOREIGN KEY(blocked_telegram_id) REFERENCES users(telegram_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS social_reports (
  id TEXT PRIMARY KEY,
  reporter_telegram_id TEXT NOT NULL,
  reported_telegram_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'user_report',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reviewed','actioned','dismissed')),
  created_at INTEGER NOT NULL,
  reviewed_at INTEGER,
  FOREIGN KEY(reporter_telegram_id) REFERENCES users(telegram_id) ON DELETE CASCADE,
  FOREIGN KEY(reported_telegram_id) REFERENCES users(telegram_id) ON DELETE CASCADE,
  FOREIGN KEY(message_id) REFERENCES social_messages(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS social_moderation_actions (
  id TEXT PRIMARY KEY,
  moderator_telegram_id TEXT NOT NULL,
  target_telegram_id TEXT NOT NULL,
  room_id INTEGER,
  action TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_social_messages_room_created ON social_messages(room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_memberships_user_status ON social_memberships(telegram_id, status);
CREATE INDEX IF NOT EXISTS idx_social_reports_status_created ON social_reports(status, created_at DESC);
