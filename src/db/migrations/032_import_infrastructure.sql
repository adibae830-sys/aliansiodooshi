-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - ODOO IMPORT INFRASTRUCTURE (032)
-- Idempotent & non-destructive migration:
--   1. Table `import_batches` (+ per-company RLS) for tracking dry-run/commit/rollback.
--   2. Nullable `external_source` & `external_id` + partial unique indexes on
--      `partners` and `products` (uses COALESCE(company_id, 0) for shared rows).
--      NOTE: RLS on `partners` and `products` is intentionally NOT changed here
--      per audit decision #3 (handled in a separate hardening phase).
--   3. Align `products.sales_tax_rate`, `products.purchase_tax_rate`, and
--      `purchase_order_lines.tax_rate` to NUMERIC(5,2) (mirrors migration 031).
-- ============================================================================

BEGIN;

-- 1. import_batches table
CREATE TABLE IF NOT EXISTS import_batches (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  batch_code TEXT NOT NULL,
  external_source TEXT NOT NULL,
  file_name TEXT,
  file_sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'previewed',
  total_rows INTEGER NOT NULL DEFAULT 0,
  inserted_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  share_to_all_companies BOOLEAN NOT NULL DEFAULT FALSE,
  allow_sku_fallback BOOLEAN NOT NULL DEFAULT FALSE,
  error_summary_json TEXT,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  committed_at TIMESTAMP,
  rolled_back_at TIMESTAMP,
  rolled_back_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_import_batches_status'
      AND conrelid = 'import_batches'::regclass
  ) THEN
    ALTER TABLE import_batches
      ADD CONSTRAINT chk_import_batches_status
      CHECK (status IN ('previewed', 'committing', 'completed', 'partial', 'rolled_back', 'failed'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_import_batches_company_code_uq
  ON import_batches (company_id, batch_code);

CREATE INDEX IF NOT EXISTS idx_import_batches_company_entity
  ON import_batches (company_id, entity_type, created_at DESC);

ALTER TABLE import_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_import_batches_select ON import_batches;
CREATE POLICY rls_import_batches_select ON import_batches FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_import_batches_insert ON import_batches;
CREATE POLICY rls_import_batches_insert ON import_batches FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_import_batches_update ON import_batches;
CREATE POLICY rls_import_batches_update ON import_batches FOR UPDATE
  USING (
    company_id = app_active_company_id()
    AND app_user_has_company_access(company_id)
  )
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_import_batches_delete ON import_batches;
CREATE POLICY rls_import_batches_delete ON import_batches FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_user_has_company_access(company_id)
  );

-- 2. external_source & external_id on partners (NO RLS changes here)
ALTER TABLE partners
  ADD COLUMN IF NOT EXISTS external_source TEXT,
  ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_partners_external_uq
  ON partners (COALESCE(company_id, 0), external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_partners_external_source
  ON partners (external_source)
  WHERE external_source IS NOT NULL;

-- 3. external_source & external_id on products (NO RLS changes here)
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS external_source TEXT,
  ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_external_uq
  ON products (COALESCE(company_id, 0), external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_external_source
  ON products (external_source)
  WHERE external_source IS NOT NULL;

-- 4. Align tax_rate columns to NUMERIC(5,2) (idempotent)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'products'
      AND column_name = 'sales_tax_rate'
      AND data_type IN ('integer', 'smallint', 'bigint')
  ) THEN
    ALTER TABLE products
      ALTER COLUMN sales_tax_rate DROP DEFAULT,
      ALTER COLUMN sales_tax_rate TYPE NUMERIC(5, 2) USING sales_tax_rate::numeric(5, 2),
      ALTER COLUMN sales_tax_rate SET DEFAULT 12,
      ALTER COLUMN sales_tax_rate SET NOT NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'products'
      AND column_name = 'purchase_tax_rate'
      AND data_type IN ('integer', 'smallint', 'bigint')
  ) THEN
    ALTER TABLE products
      ALTER COLUMN purchase_tax_rate DROP DEFAULT,
      ALTER COLUMN purchase_tax_rate TYPE NUMERIC(5, 2) USING purchase_tax_rate::numeric(5, 2),
      ALTER COLUMN purchase_tax_rate SET DEFAULT 12,
      ALTER COLUMN purchase_tax_rate SET NOT NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'purchase_order_lines'
      AND column_name = 'tax_rate'
      AND data_type IN ('integer', 'smallint', 'bigint')
  ) THEN
    ALTER TABLE purchase_order_lines
      ALTER COLUMN tax_rate DROP DEFAULT,
      ALTER COLUMN tax_rate TYPE NUMERIC(5, 2) USING tax_rate::numeric(5, 2),
      ALTER COLUMN tax_rate SET DEFAULT 0,
      ALTER COLUMN tax_rate SET NOT NULL;
  END IF;
END $$;

COMMIT;
