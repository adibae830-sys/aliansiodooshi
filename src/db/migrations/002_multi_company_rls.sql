-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - MULTI-COMPANY V2 RLS & SAFETY POLICIES
-- Run as Supabase PostgreSQL table owner after 001_multi_company_v2.sql.
-- Middleware sets transaction-scoped GUCs via set_config('app.*', ..., true).
-- ============================================================================

BEGIN;

-- Helper functions reading transaction-scoped session context safely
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

-- Guard trigger: Trading Customer Delivery Orders MUST NEVER carry stock deduction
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

-- Enable RLS on company-scoped tables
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

-- Strict Single-Company Accounting Isolation
DROP POLICY IF EXISTS rls_invoices_company ON invoices;
CREATE POLICY rls_invoices_company ON invoices
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_coa_company ON chart_of_accounts;
CREATE POLICY rls_coa_company ON chart_of_accounts
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_je_company ON journal_entries;
CREATE POLICY rls_je_company ON journal_entries
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_ji_company ON journal_items;
CREATE POLICY rls_ji_company ON journal_items
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_payments_company ON payments;
CREATE POLICY rls_payments_company ON payments
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

-- Sales Orders & Delivery Instructions
DROP POLICY IF EXISTS rls_so_company ON sales_orders;
CREATE POLICY rls_so_company ON sales_orders
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_sol_company ON sales_order_lines;
CREATE POLICY rls_sol_company ON sales_order_lines
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

-- Multi-Actor Procurement (Decision 2A: Buyer=TRD, Physical=SHI, CreatedBy=SHI)
DROP POLICY IF EXISTS rls_po_select ON purchase_orders;
CREATE POLICY rls_po_select ON purchase_orders FOR SELECT
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
      OR physical_company_id = app_active_company_id()
      OR created_by_company_id = app_active_company_id()
    )
  );

DROP POLICY IF EXISTS rls_po_write ON purchase_orders;
CREATE POLICY rls_po_write ON purchase_orders FOR ALL
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
      OR physical_company_id = app_active_company_id()
      OR created_by_company_id = app_active_company_id()
    )
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
      OR physical_company_id = app_active_company_id()
      OR created_by_company_id = app_active_company_id()
    )
  );

-- Multi-Actor Inventory Ownership (Decision 1A: Physical=SHI, Owner=TRD)
DROP POLICY IF EXISTS rls_stock_lots_select ON stock_lots;
CREATE POLICY rls_stock_lots_select ON stock_lots FOR SELECT
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR physical_company_id = app_active_company_id()
      OR owner_company_id = app_active_company_id()
    )
  );

DROP POLICY IF EXISTS rls_stock_lots_write ON stock_lots;
CREATE POLICY rls_stock_lots_write ON stock_lots FOR ALL
  USING (physical_company_id = app_active_company_id() AND app_user_has_company_access(physical_company_id))
  WITH CHECK (physical_company_id = app_active_company_id() AND app_user_has_company_access(physical_company_id));

DROP POLICY IF EXISTS rls_stock_moves_company ON stock_moves;
CREATE POLICY rls_stock_moves_company ON stock_moves FOR ALL
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR physical_company_id = app_active_company_id()
      OR owner_company_id = app_active_company_id()
    )
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR physical_company_id = app_active_company_id()
    )
  );

-- Manufacturing, Production Outputs, FG Transfers & Procurement Requests
DROP POLICY IF EXISTS rls_mo_company ON manufacturing_orders;
CREATE POLICY rls_mo_company ON manufacturing_orders FOR ALL
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_production_outputs_company ON production_outputs;
CREATE POLICY rls_production_outputs_company ON production_outputs FOR ALL
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_fg_transfers_company ON fg_receipt_transfers;
CREATE POLICY rls_fg_transfers_company ON fg_receipt_transfers FOR ALL
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR owner_company_id = app_active_company_id()
    )
  )
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_pr_company ON purchase_requests;
CREATE POLICY rls_pr_company ON purchase_requests FOR ALL
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR trading_owner_id = app_active_company_id()
    )
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR trading_owner_id = app_active_company_id()
    )
  );

-- 2-Layer Delivery Orders & Delivery Instructions (Decision 3A)
DROP POLICY IF EXISTS rls_di_company ON delivery_instructions;
CREATE POLICY rls_di_company ON delivery_instructions FOR ALL
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR trading_company_id = app_active_company_id()
    )
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR trading_company_id = app_active_company_id()
    )
  );

DROP POLICY IF EXISTS rls_internal_do_select ON internal_warehouse_dos;
CREATE POLICY rls_internal_do_select ON internal_warehouse_dos FOR SELECT
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR owner_company_id = app_active_company_id()
    )
  );

DROP POLICY IF EXISTS rls_internal_do_write ON internal_warehouse_dos;
CREATE POLICY rls_internal_do_write ON internal_warehouse_dos FOR ALL
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_customer_do_company ON customer_delivery_orders;
CREATE POLICY rls_customer_do_company ON customer_delivery_orders
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

-- Intercompany Transactions
DROP POLICY IF EXISTS rls_ic_tx ON intercompany_transactions;
CREATE POLICY rls_ic_tx ON intercompany_transactions FOR SELECT
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      source_company_id = app_active_company_id()
      OR target_company_id = app_active_company_id()
    )
  );

DROP POLICY IF EXISTS rls_ic_tx_write ON intercompany_transactions;
CREATE POLICY rls_ic_tx_write ON intercompany_transactions FOR ALL
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      source_company_id = app_active_company_id()
      OR target_company_id = app_active_company_id()
    )
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id()) AND (
      source_company_id = app_active_company_id()
      OR target_company_id = app_active_company_id()
    )
  );

COMMIT;
