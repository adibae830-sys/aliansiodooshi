-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - MANUAL LOT & EXPIRY DATE (021)
-- Tahap 7:
-- 1) Add nullable manufacturing_orders.expiry_date column (existing rows untouched).
-- 2) Change unique batch lot index on manufacturing_orders from
--    (company_id, batch_lot_number) to (company_id, product_id, batch_lot_number)
--    so one lot number may be reused across multiple MOs for the SAME product,
--    while remaining blocked across DIFFERENT products.
-- 3) Draft MOs may keep batch_lot_number = '' (empty) until scheduled/confirmed.
-- Idempotent & non-destructive migration (preserves historical rows & RLS).
-- ============================================================================

BEGIN;

-- 1. Add nullable expiry_date on manufacturing_orders (does NOT touch existing values)
ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS expiry_date TEXT;

-- 2. Update unique index from (company_id, batch_lot_number)
--    to (company_id, product_id, batch_lot_number)
DO $$
DECLARE
  v_indexdef TEXT;
BEGIN
  SELECT indexdef
  INTO v_indexdef
  FROM pg_indexes
  WHERE schemaname = 'public'
    AND tablename = 'manufacturing_orders'
    AND indexname = 'idx_mo_company_batch_lot_uq'
  LIMIT 1;

  IF v_indexdef IS NOT NULL AND v_indexdef NOT ILIKE '%product_id%' THEN
    DROP INDEX IF EXISTS idx_mo_company_batch_lot_uq;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mo_company_batch_lot_uq
  ON manufacturing_orders (company_id, product_id, batch_lot_number)
  WHERE company_id IS NOT NULL
    AND product_id IS NOT NULL
    AND btrim(batch_lot_number) <> '';

-- 3. Helpful index for lot/expiry consistency checks across products
CREATE INDEX IF NOT EXISTS idx_mo_company_product_lot
  ON manufacturing_orders (company_id, product_id, batch_lot_number)
  WHERE btrim(batch_lot_number) <> '';

-- 4. Preserve multi-company RLS on manufacturing_orders
ALTER TABLE manufacturing_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_mo_select ON manufacturing_orders;
CREATE POLICY rls_mo_select ON manufacturing_orders FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_mo_insert ON manufacturing_orders;
CREATE POLICY rls_mo_insert ON manufacturing_orders FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_mo_update ON manufacturing_orders;
CREATE POLICY rls_mo_update ON manufacturing_orders FOR UPDATE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  )
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_mo_delete ON manufacturing_orders;
CREATE POLICY rls_mo_delete ON manufacturing_orders FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

COMMIT;
