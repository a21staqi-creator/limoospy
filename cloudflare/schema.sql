-- LIMOO SPY — Cloudflare D1 Schema (Independent Deployment)
-- Run with: wrangler d1 execute limoo-spy-db --file=./cloudflare/schema.sql

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  telegram_id TEXT UNIQUE,
  username TEXT NOT NULL,
  avatar_url TEXT,
  xp INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  spy_wins INTEGER NOT NULL DEFAULT 0,
  civilian_wins INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  host_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  category TEXT NOT NULL,
  max_players INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  spy_count INTEGER NOT NULL,
  is_private INTEGER NOT NULL DEFAULT 1,
  include_inspector INTEGER NOT NULL DEFAULT 1,
  voice_enabled INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'lobby',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (host_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  mode TEXT NOT NULL,
  category TEXT NOT NULL,
  winning_team TEXT NOT NULL,
  end_reason TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS match_players (
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  won INTEGER NOT NULL,
  xp_delta INTEGER NOT NULL,
  score_delta INTEGER NOT NULL,
  PRIMARY KEY (match_id, user_id),
  FOREIGN KEY (match_id) REFERENCES matches(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_users_xp ON users(xp DESC);
CREATE INDEX IF NOT EXISTS idx_matches_created ON matches(created_at DESC);
