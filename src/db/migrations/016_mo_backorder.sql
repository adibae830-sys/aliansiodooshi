-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - MO BACKORDER SUPPORT (016)
-- Idempotent & non-destructive migration (preserves 100% historical rows & stages).
-- Adds parent_mo_id & backorder_sequence on manufacturing_orders + RLS policies.
-- ============================================================================

BEGIN;

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS parent_mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL;

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS backorder_sequence INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_mo_parent_mo_id
  ON manufacturing_orders (parent_mo_id)
  WHERE parent_mo_id IS NOT NULL;

-- Ensure multi-company RLS policies on manufacturing_orders remain strictly enforced
ALTER TABLE manufacturing_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_mo_company ON manufacturing_orders;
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
