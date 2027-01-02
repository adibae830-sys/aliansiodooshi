-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - BoM CHATTER (NOTES & ATTACHMENTS) (035)
-- Idempotent & non-destructive migration:
--   Creates `bom_chatter_items` for BoM detail chatter notes and metadata
--   for private Supabase Storage attachments (max 4 MB per file).
--   Deleting a BoM cascades removal of its notes and attachment metadata.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS bom_chatter_items (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'attachment')),
  body TEXT NOT NULL DEFAULT '',
  file_name TEXT,
  storage_bucket TEXT DEFAULT 'bom-attachments',
  file_path TEXT,
  mime_type TEXT,
  size_bytes INTEGER CHECK (size_bytes IS NULL OR (size_bytes >= 0 AND size_bytes <= 4194304)),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bom_chatter_company_bom_created
  ON bom_chatter_items (company_id, bom_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bom_chatter_bom_id
  ON bom_chatter_items (bom_id);

ALTER TABLE bom_chatter_items ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'bom_chatter_items'
      AND policyname = 'bom_chatter_items_company_scope'
  ) THEN
    CREATE POLICY bom_chatter_items_company_scope ON bom_chatter_items
      FOR ALL
      USING (
        current_setting('app.active_company_id', true) IS NULL
        OR current_setting('app.active_company_id', true) = ''
        OR company_id = NULLIF(current_setting('app.active_company_id', true), '')::int
      )
      WITH CHECK (
        current_setting('app.active_company_id', true) IS NULL
        OR current_setting('app.active_company_id', true) = ''
        OR company_id = NULLIF(current_setting('app.active_company_id', true), '')::int
      );
  END IF;
END $$;

COMMIT;
