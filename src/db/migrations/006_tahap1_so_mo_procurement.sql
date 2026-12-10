-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - TAHAP 1: SO -> DRAFT MO & MULTI-COMPANY PROCUREMENT
-- Idempotent & non-destructive migration (preserves 100% historical rows).
-- Run as Supabase PostgreSQL table owner after 001..005.
-- ============================================================================

BEGIN;

-- 1. Manufacturing Orders: Flag auto-created Draft MO + DB-level Anti-Duplication Guard
ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS auto_created_from_so BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_auto_draft_mo_per_so_line
  ON manufacturing_orders (sales_order_id, COALESCE(sales_order_line_id, 0))
  WHERE auto_created_from_so = true
    AND stage <> 'cancelled'
    AND sales_order_id IS NOT NULL;

-- 2. Purchase Requests: Explicit Legal Buyer (Trading) & Physical Destination (SHI)
ALTER TABLE purchase_requests
  ADD COLUMN IF NOT EXISTS buyer_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE purchase_requests
  ADD COLUMN IF NOT EXISTS physical_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;

UPDATE purchase_requests pr
SET
  buyer_company_id = COALESCE(pr.buyer_company_id, pr.trading_owner_id, pr.company_id),
  physical_company_id = COALESCE(pr.physical_company_id, pr.company_id)
WHERE pr.buyer_company_id IS NULL
   OR pr.physical_company_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_pr_buyer_company
  ON purchase_requests (buyer_company_id, approval_status);

-- 3. Purchase Orders: Ship-To Gudang PT SHI vs Legal Buyer Trading
ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS delivery_warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL;

ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS delivery_location_code TEXT DEFAULT 'WH-SHI/RM';

ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS shipping_address TEXT;

UPDATE purchase_orders po
SET
  delivery_warehouse_id = COALESCE(
    po.delivery_warehouse_id,
    (
      SELECT w.id
      FROM warehouses w
      WHERE w.company_id = COALESCE(po.physical_company_id, po.company_id)
        AND w.is_active = true
      ORDER BY w.id ASC
      LIMIT 1
    )
  ),
  delivery_location_code = COALESCE(po.delivery_location_code, 'WH-SHI/RM'),
  shipping_address = COALESCE(
    po.shipping_address,
    (
      SELECT NULLIF(TRIM(CONCAT_WS(' — ', c.legal_name, c.address)), '')
      FROM companies c
      WHERE c.id = COALESCE(po.physical_company_id, po.company_id)
      LIMIT 1
    )
  )
WHERE po.po_scope <> 'intercompany_maklon'
  AND (
    po.delivery_warehouse_id IS NULL
    OR po.delivery_location_code IS NULL
    OR po.shipping_address IS NULL
  );

-- 4. Invoices / Vendor Bills: Legal Buyer & Physical Ship-To Traceability
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS buyer_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS physical_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS shipping_address TEXT;

UPDATE invoices inv
SET
  buyer_company_id = COALESCE(inv.buyer_company_id, po.buyer_company_id, inv.company_id),
  physical_company_id = COALESCE(inv.physical_company_id, po.physical_company_id),
  shipping_address = COALESCE(inv.shipping_address, po.shipping_address)
FROM purchase_orders po
WHERE inv.purchase_order_id = po.id
  AND (
    inv.buyer_company_id IS NULL
    OR inv.physical_company_id IS NULL
    OR inv.shipping_address IS NULL
  );

UPDATE invoices inv
SET buyer_company_id = COALESCE(inv.buyer_company_id, inv.company_id)
WHERE inv.move_type IN ('in_bill', 'in_refund')
  AND inv.buyer_company_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_invoices_purchase_order_id
  ON invoices (purchase_order_id)
  WHERE purchase_order_id IS NOT NULL;

-- 5. RLS Hardening Updates:
-- 5A. Purchase Requests visible to buyer_company_id (Trading) & physical_company_id (SHI)
DROP POLICY IF EXISTS rls_pr_company ON purchase_requests;
DROP POLICY IF EXISTS rls_pr_select ON purchase_requests;
CREATE POLICY rls_pr_select ON purchase_requests FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR trading_owner_id = ANY(app_selected_company_ids())
    OR buyer_company_id = ANY(app_selected_company_ids())
    OR physical_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_pr_write ON purchase_requests;
CREATE POLICY rls_pr_write ON purchase_requests FOR ALL
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR trading_owner_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
    )
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR trading_owner_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
    )
  );

-- 5B. Company Sequences: Allow SHI Purchasing to generate Trading PO sequence numbers (doc_type = 'PO')
-- when issuing a Trading-owned PO on behalf of Trading within the same workspace.
DROP POLICY IF EXISTS rls_company_sequences_write ON company_sequences;
CREATE POLICY rls_company_sequences_write ON company_sequences FOR ALL
  USING (
    (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
    OR (
      doc_type = 'PO'
      AND app_active_company_role() = 'manufacturer_maklon'
      AND app_user_has_company_access(app_active_company_id())
      AND EXISTS (
        SELECT 1
        FROM companies c_act
        JOIN companies c_tgt ON c_act.workspace_owner_id = c_tgt.workspace_owner_id
        WHERE c_act.id = app_active_company_id()
          AND c_tgt.id = company_sequences.company_id
          AND c_tgt.company_role = 'trading'
      )
    )
  )
  WITH CHECK (
    (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
    OR (
      doc_type = 'PO'
      AND app_active_company_role() = 'manufacturer_maklon'
      AND app_user_has_company_access(app_active_company_id())
      AND EXISTS (
        SELECT 1
        FROM companies c_act
        JOIN companies c_tgt ON c_act.workspace_owner_id = c_tgt.workspace_owner_id
        WHERE c_act.id = app_active_company_id()
          AND c_tgt.id = company_sequences.company_id
          AND c_tgt.company_role = 'trading'
      )
    )
  );

COMMIT;
