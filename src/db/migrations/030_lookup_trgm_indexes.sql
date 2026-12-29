-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - LOOKUP SEARCH INDEXES (030)
-- Target: Supabase / PostgreSQL (idempotent & non-destructive).
--
-- Accelerates server-side GET /api/lookup/{products,partners,boms,lots} queries:
--   1. Attempts CREATE EXTENSION IF NOT EXISTS pg_trgm;
--      If unavailable or lacking privilege, logs a NOTICE and continues safely
--      without failing the migration.
--   2. When pg_trgm is installed, creates GIN trigram indexes on product
--      name/SKU/barcode, partner name/city, BoM code, and stock lot number.
--   3. Always creates B-tree text_pattern_ops fallback indexes (including
--      lower(sku)) for fast case-insensitive exact/prefix matching even when
--      pg_trgm is unavailable.
--
-- Note: For very large live tables, CONCURRENTLY cannot run inside a DO block
-- or transaction. Run individual CREATE INDEX CONCURRENTLY statements manually
-- outside a transaction window if zero write-locking is required.
-- ============================================================================

DO $$
DECLARE
  has_pg_trgm BOOLEAN := FALSE;
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
  EXCEPTION
    WHEN insufficient_privilege OR undefined_file OR feature_not_supported OR OTHERS THEN
      RAISE NOTICE 'pg_trgm extension unavailable (%), skipping GIN trigram indexes and using lower() text_pattern_ops fallback.', SQLERRM;
  END;

  SELECT EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'
  ) INTO has_pg_trgm;

  IF has_pg_trgm THEN
    -- Products: substring & typo-resilient search on name, SKU, barcode
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_products_name_trgm ON products USING gin (name gin_trgm_ops)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_products_sku_trgm ON products USING gin (sku gin_trgm_ops)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_products_barcode_trgm ON products USING gin (barcode gin_trgm_ops) WHERE barcode IS NOT NULL AND barcode <> ''''';

    -- Partners: substring search on name and city
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_partners_name_trgm ON partners USING gin (name gin_trgm_ops)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_partners_city_trgm ON partners USING gin (city gin_trgm_ops) WHERE city IS NOT NULL AND city <> ''''';

    -- BoMs: formula code search
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_boms_code_trgm ON boms USING gin (code gin_trgm_ops)';

    -- Stock Lots: lot number search
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_stock_lots_number_trgm ON stock_lots USING gin (lot_number gin_trgm_ops)';

    RAISE NOTICE 'pg_trgm detected: GIN trigram lookup indexes ensured.';
  ELSE
    RAISE NOTICE 'pg_trgm not installed: relying on B-tree text_pattern_ops fallback indexes.';
  END IF;
END
$$;

-- Always-available B-tree fallback indexes (case-insensitive exact & prefix match)
CREATE INDEX IF NOT EXISTS idx_products_sku_lower_pat
  ON products (lower(sku) text_pattern_ops);

CREATE INDEX IF NOT EXISTS idx_products_name_lower_pat
  ON products (lower(name) text_pattern_ops);

CREATE INDEX IF NOT EXISTS idx_products_barcode_lower_pat
  ON products (lower(barcode) text_pattern_ops)
  WHERE barcode IS NOT NULL AND barcode <> '';

CREATE INDEX IF NOT EXISTS idx_partners_name_lower_pat
  ON partners (lower(name) text_pattern_ops);

CREATE INDEX IF NOT EXISTS idx_boms_code_lower_pat
  ON boms (lower(code) text_pattern_ops);

CREATE INDEX IF NOT EXISTS idx_boms_product_active
  ON boms (product_id, is_active);

CREATE INDEX IF NOT EXISTS idx_stock_lots_number_lower_pat
  ON stock_lots (lower(lot_number) text_pattern_ops);
