-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - PURCHASE ORDER PRIORITY (023)
-- Odoo 19 Requests for Quotation parity:
-- 1) Add boolean priority column on purchase_orders (default false).
-- 2) Add helpful partial index for starred/prioritized POs.
-- Idempotent & non-destructive migration (preserves historical rows & RLS).
-- ============================================================================

BEGIN;

ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS priority BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_po_priority
  ON purchase_orders (priority)
  WHERE priority = true;

ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_po_select ON purchase_orders;
CREATE POLICY rls_po_select ON purchase_orders FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR buyer_company_id = ANY(app_selected_company_ids())
    OR physical_company_id = ANY(app_selected_company_ids())
    OR created_by_company_id = ANY(app_selected_company_ids())
    OR intercompany_target_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_po_write ON purchase_orders;
DROP POLICY IF EXISTS rls_po_insert ON purchase_orders;
CREATE POLICY rls_po_insert ON purchase_orders FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
      OR created_by_company_id = app_active_company_id()
    )
  );

DROP POLICY IF EXISTS rls_po_update ON purchase_orders;
CREATE POLICY rls_po_update ON purchase_orders FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
      OR created_by_company_id = app_active_company_id()
      OR physical_company_id = app_active_company_id()
    )
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
      OR created_by_company_id = app_active_company_id()
      OR physical_company_id = app_active_company_id()
    )
  );

DROP POLICY IF EXISTS rls_po_delete ON purchase_orders;
CREATE POLICY rls_po_delete ON purchase_orders FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
      OR created_by_company_id = app_active_company_id()
    )
  );

COMMIT;
