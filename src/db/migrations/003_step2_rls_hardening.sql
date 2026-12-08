-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - STEP 2 RLS HARDENING (IDEMPOTENT)
-- Run as Supabase PostgreSQL table owner after 001_multi_company_v2.sql & 002_multi_company_rls.sql.
-- Does NOT alter table structures or delete historical data.
-- Middleware sets transaction-scoped GUCs via set_config('app.*', ..., true).
-- ============================================================================

BEGIN;

-- 1. Helper Functions (Transaction-local GUC Context & Company Role)
CREATE OR REPLACE FUNCTION app_current_user_id() RETURNS INTEGER AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::INTEGER;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_active_company_id() RETURNS INTEGER AS $$
  SELECT NULLIF(current_setting('app.active_company_id', true), '')::INTEGER;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_user_has_company_access(target_company_id INTEGER) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM user_companies uc
    WHERE uc.user_id = app_current_user_id()
      AND uc.company_id = target_company_id
      AND uc.is_active = true
  );
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_active_company_role() RETURNS TEXT AS $$
  SELECT c.company_role
  FROM companies c
  WHERE c.id = app_active_company_id()
    AND c.is_active = true
  LIMIT 1;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_selected_company_ids() RETURNS INTEGER[] AS $$
  SELECT COALESCE(
    (
      SELECT ARRAY_AGG(cid)
      FROM (
        SELECT DISTINCT x::INTEGER AS cid
        FROM unnest(
          string_to_array(NULLIF(current_setting('app.selected_company_ids', true), ''), ',')
        ) AS x
        WHERE x ~ '^[0-9]+$'
          AND app_user_has_company_access(x::INTEGER)
      ) q
    ),
    CASE
      WHEN app_active_company_id() IS NOT NULL AND app_user_has_company_access(app_active_company_id())
        THEN ARRAY[app_active_company_id()]
      ELSE ARRAY[]::INTEGER[]
    END
  );
$$ LANGUAGE SQL STABLE;

-- Ensure Customer Delivery Order trigger remains active
CREATE OR REPLACE FUNCTION prevent_customer_do_stock_deduction() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.stock_impact IS DISTINCT FROM 'none' THEN
    RAISE EXCEPTION 'Customer Delivery Order Trading tidak boleh memotong stok fisik (stock_impact wajib none).';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_customer_do_no_stock_deduction ON customer_delivery_orders;
CREATE TRIGGER trg_customer_do_no_stock_deduction
  BEFORE INSERT OR UPDATE ON customer_delivery_orders
  FOR EACH ROW EXECUTE FUNCTION prevent_customer_do_stock_deduction();

-- ============================================================================
-- 2. HARDEN EXISTING MULTI-ACTOR RLS POLICIES (SPLIT READ vs WRITE)
-- ============================================================================

ALTER TABLE sales_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_instructions ENABLE ROW LEVEL SECURITY;
ALTER TABLE internal_warehouse_dos ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_delivery_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturing_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE fg_receipt_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_moves ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE intercompany_transactions ENABLE ROW LEVEL SECURITY;

-- 2A. Stock Lots (Physical=SHI manages stock without altering Owner=TRD; Trading read-only)
DROP POLICY IF EXISTS rls_stock_lots_select ON stock_lots;
CREATE POLICY rls_stock_lots_select ON stock_lots FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR physical_company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_stock_lots_write ON stock_lots;
DROP POLICY IF EXISTS rls_stock_lots_insert ON stock_lots;
CREATE POLICY rls_stock_lots_insert ON stock_lots FOR INSERT
  WITH CHECK (
    physical_company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(physical_company_id)
  );

DROP POLICY IF EXISTS rls_stock_lots_update ON stock_lots;
CREATE POLICY rls_stock_lots_update ON stock_lots FOR UPDATE
  USING (
    physical_company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(physical_company_id)
  )
  WITH CHECK (
    physical_company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(physical_company_id)
  );

DROP POLICY IF EXISTS rls_stock_lots_delete ON stock_lots;
CREATE POLICY rls_stock_lots_delete ON stock_lots FOR DELETE
  USING (
    physical_company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(physical_company_id)
  );

-- 2B. Stock Moves (Trading read-only via owner_company_id; ONLY SHI physical warehouse writes)
DROP POLICY IF EXISTS rls_stock_moves_company ON stock_moves;
DROP POLICY IF EXISTS rls_stock_moves_select ON stock_moves;
CREATE POLICY rls_stock_moves_select ON stock_moves FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR physical_company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_stock_moves_insert ON stock_moves;
CREATE POLICY rls_stock_moves_insert ON stock_moves FOR INSERT
  WITH CHECK (
    physical_company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(physical_company_id)
  );

DROP POLICY IF EXISTS rls_stock_moves_update ON stock_moves;
CREATE POLICY rls_stock_moves_update ON stock_moves FOR UPDATE
  USING (
    physical_company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(physical_company_id)
  )
  WITH CHECK (
    physical_company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(physical_company_id)
  );

DROP POLICY IF EXISTS rls_stock_moves_delete ON stock_moves;
CREATE POLICY rls_stock_moves_delete ON stock_moves FOR DELETE
  USING (
    physical_company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(physical_company_id)
  );

-- 2C. FG Receipt Transfers (Trading read-only via owner_company_id; ONLY SHI writes)
DROP POLICY IF EXISTS rls_fg_transfers_company ON fg_receipt_transfers;
DROP POLICY IF EXISTS rls_fg_transfers_select ON fg_receipt_transfers;
CREATE POLICY rls_fg_transfers_select ON fg_receipt_transfers FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_fg_transfers_insert ON fg_receipt_transfers;
CREATE POLICY rls_fg_transfers_insert ON fg_receipt_transfers FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_fg_transfers_update ON fg_receipt_transfers;
CREATE POLICY rls_fg_transfers_update ON fg_receipt_transfers FOR UPDATE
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

DROP POLICY IF EXISTS rls_fg_transfers_delete ON fg_receipt_transfers;
CREATE POLICY rls_fg_transfers_delete ON fg_receipt_transfers FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 2D. Manufacturing Orders & Production Outputs (SHI writes; Trading read-only monitoring)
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

DROP POLICY IF EXISTS rls_production_outputs_company ON production_outputs;
DROP POLICY IF EXISTS rls_production_outputs_select ON production_outputs;
CREATE POLICY rls_production_outputs_select ON production_outputs FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR EXISTS (
      SELECT 1 FROM manufacturing_orders mo
      WHERE mo.id = production_outputs.mo_id
        AND mo.owner_company_id = ANY(app_selected_company_ids())
    )
  );

DROP POLICY IF EXISTS rls_production_outputs_insert ON production_outputs;
CREATE POLICY rls_production_outputs_insert ON production_outputs FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_production_outputs_update ON production_outputs;
CREATE POLICY rls_production_outputs_update ON production_outputs FOR UPDATE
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

DROP POLICY IF EXISTS rls_production_outputs_delete ON production_outputs;
CREATE POLICY rls_production_outputs_delete ON production_outputs FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 2E. Purchase Orders (Buyer=TRD, CreatedBy=SHI Purchasing, Physical=SHI Warehouse receives)
DROP POLICY IF EXISTS rls_po_select ON purchase_orders;
CREATE POLICY rls_po_select ON purchase_orders FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR buyer_company_id = ANY(app_selected_company_ids())
    OR physical_company_id = ANY(app_selected_company_ids())
    OR created_by_company_id = ANY(app_selected_company_ids())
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

-- 2F. Sales Orders (Support multi-company read while locking write to active company)
DROP POLICY IF EXISTS rls_so_company ON sales_orders;
DROP POLICY IF EXISTS rls_so_select ON sales_orders;
CREATE POLICY rls_so_select ON sales_orders FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR trading_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_so_write ON sales_orders;
CREATE POLICY rls_so_write ON sales_orders FOR INSERT
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_so_update ON sales_orders;
CREATE POLICY rls_so_update ON sales_orders FOR UPDATE
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_so_delete ON sales_orders;
CREATE POLICY rls_so_delete ON sales_orders FOR DELETE
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_sol_company ON sales_order_lines;
DROP POLICY IF EXISTS rls_sol_select ON sales_order_lines;
CREATE POLICY rls_sol_select ON sales_order_lines FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_sol_write ON sales_order_lines;
CREATE POLICY rls_sol_write ON sales_order_lines FOR INSERT
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_sol_update ON sales_order_lines;
CREATE POLICY rls_sol_update ON sales_order_lines FOR UPDATE
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_sol_delete ON sales_order_lines;
CREATE POLICY rls_sol_delete ON sales_order_lines FOR DELETE
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

-- 2G. 2-Layer Delivery Orders (Internal DO = SHI only write; Customer DO = Trading only write)
DROP POLICY IF EXISTS rls_internal_do_select ON internal_warehouse_dos;
CREATE POLICY rls_internal_do_select ON internal_warehouse_dos FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_internal_do_write ON internal_warehouse_dos;
DROP POLICY IF EXISTS rls_internal_do_insert ON internal_warehouse_dos;
CREATE POLICY rls_internal_do_insert ON internal_warehouse_dos FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_internal_do_update ON internal_warehouse_dos;
CREATE POLICY rls_internal_do_update ON internal_warehouse_dos FOR UPDATE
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

DROP POLICY IF EXISTS rls_internal_do_delete ON internal_warehouse_dos;
CREATE POLICY rls_internal_do_delete ON internal_warehouse_dos FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_customer_do_company ON customer_delivery_orders;
DROP POLICY IF EXISTS rls_customer_do_select ON customer_delivery_orders;
CREATE POLICY rls_customer_do_select ON customer_delivery_orders FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_customer_do_insert ON customer_delivery_orders;
CREATE POLICY rls_customer_do_insert ON customer_delivery_orders FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'trading'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_customer_do_update ON customer_delivery_orders;
CREATE POLICY rls_customer_do_update ON customer_delivery_orders FOR UPDATE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'trading'
    AND app_user_has_company_access(company_id)
  )
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'trading'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_customer_do_delete ON customer_delivery_orders;
CREATE POLICY rls_customer_do_delete ON customer_delivery_orders FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'trading'
    AND app_user_has_company_access(company_id)
  );

-- ============================================================================
-- 3. ENABLE RLS & POLICIES FOR 16 SUPPORTING TABLES
-- ============================================================================

ALTER TABLE mo_material_moves ENABLE ROW LEVEL SECURITY;
ALTER TABLE component_picking_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE component_picking_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE qc_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_instruction_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE internal_warehouse_do_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_delivery_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE fiscal_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouse_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_sequences ENABLE ROW LEVEL SECURITY;

-- 3A. MO Material Moves (SHI write, selected read)
DROP POLICY IF EXISTS rls_mo_material_moves_select ON mo_material_moves;
CREATE POLICY rls_mo_material_moves_select ON mo_material_moves FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR EXISTS (
      SELECT 1 FROM manufacturing_orders mo
      WHERE mo.id = mo_material_moves.mo_id
        AND mo.owner_company_id = ANY(app_selected_company_ids())
    )
  );

DROP POLICY IF EXISTS rls_mo_material_moves_insert ON mo_material_moves;
CREATE POLICY rls_mo_material_moves_insert ON mo_material_moves FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_mo_material_moves_update ON mo_material_moves;
CREATE POLICY rls_mo_material_moves_update ON mo_material_moves FOR UPDATE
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

DROP POLICY IF EXISTS rls_mo_material_moves_delete ON mo_material_moves;
CREATE POLICY rls_mo_material_moves_delete ON mo_material_moves FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 3B. Component Picking Requests & Lines (SHI write, owner read)
DROP POLICY IF EXISTS rls_comp_pick_select ON component_picking_requests;
CREATE POLICY rls_comp_pick_select ON component_picking_requests FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_comp_pick_insert ON component_picking_requests;
CREATE POLICY rls_comp_pick_insert ON component_picking_requests FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_comp_pick_update ON component_picking_requests;
CREATE POLICY rls_comp_pick_update ON component_picking_requests FOR UPDATE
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

DROP POLICY IF EXISTS rls_comp_pick_delete ON component_picking_requests;
CREATE POLICY rls_comp_pick_delete ON component_picking_requests FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_comp_pick_lines_select ON component_picking_lines;
CREATE POLICY rls_comp_pick_lines_select ON component_picking_lines FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM component_picking_requests cpr
      WHERE cpr.id = component_picking_lines.picking_request_id
        AND (
          cpr.company_id = ANY(app_selected_company_ids())
          OR cpr.owner_company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_comp_pick_lines_write ON component_picking_lines;
CREATE POLICY rls_comp_pick_lines_write ON component_picking_lines FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM component_picking_requests cpr
      WHERE cpr.id = component_picking_lines.picking_request_id
        AND cpr.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(cpr.company_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM component_picking_requests cpr
      WHERE cpr.id = component_picking_lines.picking_request_id
        AND cpr.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(cpr.company_id)
    )
  );

-- 3C. QC Inspections (SHI only write)
DROP POLICY IF EXISTS rls_qc_inspections_select ON qc_inspections;
CREATE POLICY rls_qc_inspections_select ON qc_inspections FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_qc_inspections_insert ON qc_inspections;
CREATE POLICY rls_qc_inspections_insert ON qc_inspections FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_qc_inspections_update ON qc_inspections;
CREATE POLICY rls_qc_inspections_update ON qc_inspections FOR UPDATE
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

DROP POLICY IF EXISTS rls_qc_inspections_delete ON qc_inspections;
CREATE POLICY rls_qc_inspections_delete ON qc_inspections FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

-- 3D. Delivery Line Tables (follow parent header policies)
DROP POLICY IF EXISTS rls_di_lines_select ON delivery_instruction_lines;
CREATE POLICY rls_di_lines_select ON delivery_instruction_lines FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM delivery_instructions di
      WHERE di.id = delivery_instruction_lines.delivery_instruction_id
        AND (
          di.company_id = ANY(app_selected_company_ids())
          OR di.trading_company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_di_lines_write ON delivery_instruction_lines;
CREATE POLICY rls_di_lines_write ON delivery_instruction_lines FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM delivery_instructions di
      WHERE di.id = delivery_instruction_lines.delivery_instruction_id
        AND app_user_has_company_access(app_active_company_id())
        AND (di.company_id = app_active_company_id() OR di.trading_company_id = app_active_company_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM delivery_instructions di
      WHERE di.id = delivery_instruction_lines.delivery_instruction_id
        AND app_user_has_company_access(app_active_company_id())
        AND (di.company_id = app_active_company_id() OR di.trading_company_id = app_active_company_id())
    )
  );

DROP POLICY IF EXISTS rls_internal_do_lines_select ON internal_warehouse_do_lines;
CREATE POLICY rls_internal_do_lines_select ON internal_warehouse_do_lines FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM internal_warehouse_dos ido
      WHERE ido.id = internal_warehouse_do_lines.internal_do_id
        AND (
          ido.company_id = ANY(app_selected_company_ids())
          OR ido.owner_company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_internal_do_lines_write ON internal_warehouse_do_lines;
CREATE POLICY rls_internal_do_lines_write ON internal_warehouse_do_lines FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM internal_warehouse_dos ido
      WHERE ido.id = internal_warehouse_do_lines.internal_do_id
        AND ido.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(ido.company_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM internal_warehouse_dos ido
      WHERE ido.id = internal_warehouse_do_lines.internal_do_id
        AND ido.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(ido.company_id)
    )
  );

DROP POLICY IF EXISTS rls_customer_do_lines_select ON customer_delivery_order_lines;
CREATE POLICY rls_customer_do_lines_select ON customer_delivery_order_lines FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM customer_delivery_orders cdo
      WHERE cdo.id = customer_delivery_order_lines.customer_do_id
        AND cdo.company_id = ANY(app_selected_company_ids())
    )
  );

DROP POLICY IF EXISTS rls_customer_do_lines_write ON customer_delivery_order_lines;
CREATE POLICY rls_customer_do_lines_write ON customer_delivery_order_lines FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM customer_delivery_orders cdo
      WHERE cdo.id = customer_delivery_order_lines.customer_do_id
        AND cdo.company_id = app_active_company_id()
        AND app_active_company_role() = 'trading'
        AND app_user_has_company_access(cdo.company_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM customer_delivery_orders cdo
      WHERE cdo.id = customer_delivery_order_lines.customer_do_id
        AND cdo.company_id = app_active_company_id()
        AND app_active_company_role() = 'trading'
        AND app_user_has_company_access(cdo.company_id)
    )
  );

-- 3E. Supporting Accounting Tables (Strict Single-Company Isolation)
DROP POLICY IF EXISTS rls_journals_company ON journals;
CREATE POLICY rls_journals_company ON journals
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_tax_configs_company ON tax_configurations;
CREATE POLICY rls_tax_configs_company ON tax_configurations
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_fiscal_periods_company ON fiscal_periods;
CREATE POLICY rls_fiscal_periods_company ON fiscal_periods
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_bank_accounts_company ON bank_accounts;
CREATE POLICY rls_bank_accounts_company ON bank_accounts
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

-- 3F. Warehouses, Settings, Sequences & Append-Only Audit Logs
DROP POLICY IF EXISTS rls_warehouses_select ON warehouses;
CREATE POLICY rls_warehouses_select ON warehouses FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_warehouses_write ON warehouses;
CREATE POLICY rls_warehouses_write ON warehouses FOR ALL
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_warehouse_locations_select ON warehouse_locations;
CREATE POLICY rls_warehouse_locations_select ON warehouse_locations FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_warehouse_locations_write ON warehouse_locations;
CREATE POLICY rls_warehouse_locations_write ON warehouse_locations FOR ALL
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_company_settings_select ON company_settings;
CREATE POLICY rls_company_settings_select ON company_settings FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_company_settings_write ON company_settings;
CREATE POLICY rls_company_settings_write ON company_settings FOR ALL
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_company_sequences_select ON company_sequences;
CREATE POLICY rls_company_sequences_select ON company_sequences FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_company_sequences_write ON company_sequences;
CREATE POLICY rls_company_sequences_write ON company_sequences FOR ALL
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_audit_logs_select ON audit_logs;
CREATE POLICY rls_audit_logs_select ON audit_logs FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR (company_id IS NULL AND app_current_user_id() IS NOT NULL)
  );

DROP POLICY IF EXISTS rls_audit_logs_insert ON audit_logs;
CREATE POLICY rls_audit_logs_insert ON audit_logs FOR INSERT
  WITH CHECK (
    app_current_user_id() IS NOT NULL
    AND (company_id IS NULL OR app_user_has_company_access(company_id))
  );

COMMIT;
