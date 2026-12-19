-- Community accounts: one row per player who signed in with Discord (docs/plans/community-and-coach.md,
-- Part 5). Only what Discord's `identify` scope gives: the id, a display name and an avatar.
CREATE TABLE players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  avatar_url TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
