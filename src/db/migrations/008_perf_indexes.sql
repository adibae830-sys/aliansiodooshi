-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - STEP 6 PERFORMANCE INDEXES (IDEMPOTENT)
-- Eliminates sequential scans on multi-company filters, RLS predicates, and child lines.
-- Non-destructive; safe to re-run as Supabase PostgreSQL table owner after 001..007.
-- ============================================================================

BEGIN;

-- 1. Auth, Session & RLS Lookup Acceleration (used on EVERY API request & RLS row check)
CREATE INDEX IF NOT EXISTS idx_perf_user_sessions_token_exp
  ON user_sessions (token_hash, expires_at);

CREATE INDEX IF NOT EXISTS idx_perf_user_companies_access
  ON user_companies (user_id, company_id, is_active);

CREATE INDEX IF NOT EXISTS idx_perf_user_companies_company_user
  ON user_companies (company_id, user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_perf_companies_workspace_active
  ON companies (workspace_owner_id, is_active, id);

-- 2. Master Data & Warehouses
CREATE INDEX IF NOT EXISTS idx_perf_partners_user_company
  ON partners (user_id, company_id, is_shared, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_products_user_company
  ON products (user_id, company_id, is_shared, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_warehouses_company
  ON warehouses (company_id, is_active);

CREATE INDEX IF NOT EXISTS idx_perf_warehouse_locations_company
  ON warehouse_locations (company_id, warehouse_id, code);

CREATE INDEX IF NOT EXISTS idx_perf_boms_user_company_active
  ON boms (user_id, company_id, is_shared, is_active, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_bom_lines_bom_id
  ON bom_lines (bom_id, id);

CREATE INDEX IF NOT EXISTS idx_perf_bom_lines_user_company
  ON bom_lines (user_id, company_id);

-- 3. Inventory Lots & Ledger Moves
CREATE INDEX IF NOT EXISTS idx_perf_stock_lots_company_scope
  ON stock_lots (user_id, company_id, physical_company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_stock_lots_product_status
  ON stock_lots (product_id, stock_status, qc_status);

CREATE INDEX IF NOT EXISTS idx_perf_stock_moves_company_id_desc
  ON stock_moves (company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_stock_moves_physical_id_desc
  ON stock_moves (physical_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_stock_moves_owner_id_desc
  ON stock_moves (owner_company_id, id DESC);

-- 4. Sales Orders & Delivery Documents
CREATE INDEX IF NOT EXISTS idx_perf_sales_orders_user_company
  ON sales_orders (user_id, company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_sales_orders_trading_co
  ON sales_orders (trading_company_id, state);

CREATE INDEX IF NOT EXISTS idx_perf_sales_order_lines_user_company
  ON sales_order_lines (user_id, company_id, line_order, id);

CREATE INDEX IF NOT EXISTS idx_perf_delivery_instructions_company
  ON delivery_instructions (company_id, trading_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_internal_warehouse_dos_company
  ON internal_warehouse_dos (company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_customer_delivery_orders_company
  ON customer_delivery_orders (company_id, id DESC);

-- 5. Manufacturing, Material Moves, Picking, Output & Returns
CREATE INDEX IF NOT EXISTS idx_perf_mo_user_company
  ON manufacturing_orders (user_id, company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_mo_owner_company
  ON manufacturing_orders (owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_mo_material_moves_mo
  ON mo_material_moves (mo_id, component_id);

CREATE INDEX IF NOT EXISTS idx_perf_mo_material_moves_scope
  ON mo_material_moves (user_id, company_id, owner_company_id);

CREATE INDEX IF NOT EXISTS idx_perf_comp_pick_req_company
  ON component_picking_requests (company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_comp_pick_lines_req
  ON component_picking_lines (picking_request_id, id);

CREATE INDEX IF NOT EXISTS idx_perf_production_outputs_mo
  ON production_outputs (mo_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_fg_transfers_company
  ON fg_receipt_transfers (company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_material_returns_company
  ON material_returns (company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_material_return_lines_ret
  ON material_return_lines (material_return_id, id);

-- 6. Procurement, Goods Receipt, QC Incoming, Reject & Vendor Return
CREATE INDEX IF NOT EXISTS idx_perf_purchase_requests_user_scope
  ON purchase_requests (user_id, company_id, trading_owner_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_purchase_orders_user_company
  ON purchase_orders (user_id, company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_purchase_orders_buyer_phys
  ON purchase_orders (buyer_company_id, physical_company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_client_material_receipts_scope
  ON client_material_receipts (user_id, company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_goods_receipts_company
  ON goods_receipts (company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_qc_inspections_company
  ON qc_inspections (company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_qc_sorting_company
  ON qc_sorting_records (company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_reject_records_company_desc
  ON reject_records (company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_vendor_returns_company_desc
  ON vendor_returns (company_id, buyer_company_id, owner_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_vendor_return_lines_ret
  ON vendor_return_lines (vendor_return_id, id);

-- 7. Accounting, Intercompany, Settings & Audit Logs
CREATE INDEX IF NOT EXISTS idx_perf_invoices_user_company
  ON invoices (user_id, company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_invoices_buyer_company
  ON invoices (buyer_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_coa_user_company_code
  ON chart_of_accounts (user_id, company_id, code, id);

CREATE INDEX IF NOT EXISTS idx_perf_intercompany_tx_companies
  ON intercompany_transactions (source_company_id, target_company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_audit_logs_company_desc
  ON audit_logs (company_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_external_integrations_user_cat
  ON external_integrations (user_id, company_id, category, id DESC);

CREATE INDEX IF NOT EXISTS idx_perf_workspace_members_user_co
  ON workspace_members (user_id, company_id, id DESC);

COMMIT;
