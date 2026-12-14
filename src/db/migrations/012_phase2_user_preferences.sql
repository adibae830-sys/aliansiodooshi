-- PHASE 2: Personal Settings & User Experience (Per-User Preferences)
-- Non-destructive migration: creates user_preferences table keyed by users.id

CREATE TABLE IF NOT EXISTS user_preferences (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'light',
  font_family TEXT NOT NULL DEFAULT 'Inter',
  font_size TEXT NOT NULL DEFAULT 'normal',
  default_landing_page TEXT NOT NULL DEFAULT 'home',
  sidebar_mode TEXT NOT NULL DEFAULT 'expanded',
  sidebar_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
  table_density TEXT NOT NULL DEFAULT 'compact',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id
  ON user_preferences (user_id);
