-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - ODOO IMPORT: BoM EXTERNAL ID (034)
-- Idempotent & non-destructive migration:
--   Adds nullable `external_source` & `external_id` + partial unique index
--   on `boms` following the exact pattern of `partners`/`products` in 032.
-- ============================================================================

BEGIN;

ALTER TABLE boms
  ADD COLUMN IF NOT EXISTS external_source TEXT,
  ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_boms_external_uq
  ON boms (COALESCE(company_id, 0), external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_boms_external_source
  ON boms (external_source)
  WHERE external_source IS NOT NULL;

COMMIT;
