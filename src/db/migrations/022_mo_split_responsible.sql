-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - MO SPLIT PRODUCTION SUPPORT (022)
-- Tahap Split MO:
-- 1) Add nullable responsible_name column on manufacturing_orders so each
--    split MO can store its assigned person in charge (Penanggung Jawab).
-- 2) Add helpful partial index on (parent_mo_id, split_sequence).
-- Idempotent & non-destructive migration (preserves historical rows & RLS).
-- ============================================================================

BEGIN;

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS responsible_name TEXT;

CREATE INDEX IF NOT EXISTS idx_mo_parent_split_seq
  ON manufacturing_orders (parent_mo_id, split_sequence)
  WHERE parent_mo_id IS NOT NULL;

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
