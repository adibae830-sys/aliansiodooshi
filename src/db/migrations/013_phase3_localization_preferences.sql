-- Phase 3: Per-User Language, Number Format, and Date Format Preferences
-- Non-destructive migration: adds localization columns to user_preferences with safe defaults

ALTER TABLE user_preferences
  ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'id',
  ADD COLUMN IF NOT EXISTS number_format TEXT NOT NULL DEFAULT 'id-ID',
  ADD COLUMN IF NOT EXISTS date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY';
