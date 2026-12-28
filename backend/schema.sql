CREATE TABLE IF NOT EXISTS leaderboard (
  user_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  weekly_xp INTEGER NOT NULL DEFAULT 0,
  monthly_xp INTEGER NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 0,
  week_key TEXT NOT NULL,
  month_key TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cohort_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  cheers INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cohort_activities (
  id TEXT PRIMARY KEY,
  icon TEXT NOT NULL,
  tone TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
