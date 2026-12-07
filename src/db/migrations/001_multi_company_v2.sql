-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - MULTI-COMPANY V2 MIGRATION (IDEMPOTENT)
-- Phase 1-5: Non-destructive, preserves all existing historical transactions.
-- Run in Supabase SQL Editor or via migration runner with table owner privileges.
-- ============================================================================

BEGIN;

-- 1. CORE MULTI-COMPANY TABLES
CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  workspace_owner_id INTEGER,
  code TEXT NOT NULL,
  legal_name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  company_role TEXT NOT NULL DEFAULT 'manufacturer_maklon',
  npwp TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  bpom_facility_code TEXT,
  logo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_companies (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'staff',
  department TEXT NOT NULL DEFAULT 'Operasional',
  approval_level INTEGER NOT NULL DEFAULT 0,
  allowed_modules_json TEXT NOT NULL DEFAULT '[]',
  allowed_actions_json TEXT NOT NULL DEFAULT '{}',
  can_cross_company_finance BOOLEAN NOT NULL DEFAULT false,
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, company_id)
);

CREATE TABLE IF NOT EXISTS company_settings (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL UNIQUE REFERENCES companies(id) ON DELETE CASCADE,
  accent_color TEXT NOT NULL DEFAULT '#2E7D32',
  ui_density TEXT NOT NULL DEFAULT 'compact',
  show_sales_summary BOOLEAN NOT NULL DEFAULT true,
  visible_apps_json TEXT NOT NULL DEFAULT '["sales","invoicing","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]',
  app_labels_json TEXT NOT NULL DEFAULT '{}',
  default_tax_rate INTEGER NOT NULL DEFAULT 11,
  default_dp_percent INTEGER NOT NULL DEFAULT 50,
  default_lead_days INTEGER NOT NULL DEFAULT 14,
  auto_trigger_mto BOOLEAN NOT NULL DEFAULT true,
  invoice_footer_note TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS company_sequences (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  prefix TEXT NOT NULL,
  fiscal_year INTEGER NOT NULL DEFAULT 2026,
  next_number INTEGER NOT NULL DEFAULT 1,
  padding INTEGER NOT NULL DEFAULT 4,
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(company_id, doc_type, fiscal_year)
);

CREATE TABLE IF NOT EXISTS intercompany_transactions (
  id SERIAL PRIMARY KEY,
  ic_number TEXT NOT NULL,
  source_company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  source_doc_type TEXT NOT NULL,
  source_doc_id INTEGER NOT NULL,
  source_doc_number TEXT NOT NULL,
  target_company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  target_doc_type TEXT NOT NULL,
  target_doc_id INTEGER,
  target_doc_number TEXT,
  amount INTEGER NOT NULL DEFAULT 0,
  tax_amount INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'IDR',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(source_company_id, source_doc_type, source_doc_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  summary TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 2. WAREHOUSES, LOCATIONS & STOCK LEDGER
CREATE TABLE IF NOT EXISTS warehouses (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS warehouse_locations (
  id SERIAL PRIMARY KEY,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  location_type TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- 3. ADDITIVE COLUMNS ON EXISTING TABLES
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS active_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE partners ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE partners ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE partners ADD COLUMN IF NOT EXISTS is_trading_entity BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE partners ADD COLUMN IF NOT EXISTS linked_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE partners ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE partners ADD COLUMN IF NOT EXISTS npwp TEXT;

ALTER TABLE products ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE products ADD COLUMN IF NOT EXISTS owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE stock_lots ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE stock_lots ADD COLUMN IF NOT EXISTS physical_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE stock_lots ADD COLUMN IF NOT EXISTS owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE stock_lots ADD COLUMN IF NOT EXISTS ownership_type TEXT NOT NULL DEFAULT 'shi_owned';
ALTER TABLE stock_lots ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL;
ALTER TABLE stock_lots ADD COLUMN IF NOT EXISTS location_id INTEGER REFERENCES warehouse_locations(id) ON DELETE SET NULL;
ALTER TABLE stock_lots ADD COLUMN IF NOT EXISTS stock_status TEXT NOT NULL DEFAULT 'available';

ALTER TABLE boms ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE boms ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE boms ADD COLUMN IF NOT EXISTS version TEXT NOT NULL DEFAULT 'v1.0';

ALTER TABLE bom_lines ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS trading_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS final_customer_id INTEGER REFERENCES partners(id) ON DELETE SET NULL;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS trading_po_ref TEXT;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS customer_order_ref TEXT;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS source_intercompany_po_id INTEGER;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS delivery_status TEXT NOT NULL DEFAULT 'nothing';
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS invoice_status TEXT NOT NULL DEFAULT 'no';
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS expiry_date TEXT;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS quotation_sent_at TIMESTAMP;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS payment_term TEXT;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS shipping_policy TEXT DEFAULT 'asap';
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS salesperson_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- 4. SALES ORDER LINES, DELIVERY INSTRUCTIONS & 2-LAYER DOs (DECISION 3A)
CREATE TABLE IF NOT EXISTS sales_order_lines (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  line_order INTEGER NOT NULL DEFAULT 1,
  line_type TEXT NOT NULL DEFAULT 'product',
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  bom_id INTEGER REFERENCES boms(id) ON DELETE SET NULL,
  requires_manufacturing BOOLEAN NOT NULL DEFAULT true,
  description TEXT NOT NULL,
  uom TEXT NOT NULL DEFAULT 'Unit',
  qty_ordered NUMERIC(12, 2) NOT NULL DEFAULT '0',
  qty_instructed NUMERIC(12, 2) NOT NULL DEFAULT '0',
  qty_delivered NUMERIC(12, 2) NOT NULL DEFAULT '0',
  qty_invoiced NUMERIC(12, 2) NOT NULL DEFAULT '0',
  maklon_fee_per_unit INTEGER NOT NULL DEFAULT 0,
  unit_price INTEGER NOT NULL DEFAULT 0,
  tax_rate INTEGER NOT NULL DEFAULT 0,
  subtotal INTEGER NOT NULL DEFAULT 0,
  schedule_target_date TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales_order_logs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
  sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  author_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'note',
  body TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delivery_instructions (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  di_number TEXT NOT NULL,
  sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  trading_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  customer_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  shipping_address TEXT NOT NULL,
  recipient_name TEXT,
  recipient_phone TEXT,
  requested_ship_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  instruction_notes TEXT,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  sent_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delivery_instruction_lines (
  id SERIAL PRIMARY KEY,
  delivery_instruction_id INTEGER NOT NULL REFERENCES delivery_instructions(id) ON DELETE CASCADE,
  so_line_id INTEGER NOT NULL REFERENCES sales_order_lines(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  preferred_lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  preferred_batch_number TEXT,
  qty_instructed NUMERIC(12, 2) NOT NULL,
  qty_fulfilled NUMERIC(12, 2) NOT NULL DEFAULT '0'
);

CREATE TABLE IF NOT EXISTS internal_warehouse_dos (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  do_number TEXT NOT NULL,
  sales_order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  delivery_instruction_id INTEGER REFERENCES delivery_instructions(id) ON DELETE SET NULL,
  customer_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  shipping_address TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  stock_deducted BOOLEAN NOT NULL DEFAULT false,
  scheduled_date TEXT NOT NULL,
  validated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  validated_at TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS internal_warehouse_do_lines (
  id SERIAL PRIMARY KEY,
  internal_do_id INTEGER NOT NULL REFERENCES internal_warehouse_dos(id) ON DELETE CASCADE,
  so_line_id INTEGER REFERENCES sales_order_lines(id) ON DELETE SET NULL,
  di_line_id INTEGER REFERENCES delivery_instruction_lines(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  batch_number TEXT,
  qty_planned NUMERIC(12, 2) NOT NULL DEFAULT '0',
  qty_issued_actual NUMERIC(12, 2) NOT NULL DEFAULT '0'
);

CREATE TABLE IF NOT EXISTS customer_delivery_orders (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  surat_jalan_number TEXT NOT NULL,
  trading_sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  internal_warehouse_do_id INTEGER NOT NULL REFERENCES internal_warehouse_dos(id) ON DELETE RESTRICT,
  customer_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  shipping_address TEXT NOT NULL,
  carrier_name TEXT,
  driver_name TEXT,
  vehicle_plate TEXT,
  tracking_number TEXT,
  tracking_status TEXT NOT NULL DEFAULT 'preparing',
  stock_impact TEXT NOT NULL DEFAULT 'none' CHECK (stock_impact = 'none'),
  issued_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  issued_at TIMESTAMP DEFAULT NOW(),
  delivered_to_customer_at TIMESTAMP,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS customer_delivery_order_lines (
  id SERIAL PRIMARY KEY,
  customer_do_id INTEGER NOT NULL REFERENCES customer_delivery_orders(id) ON DELETE CASCADE,
  internal_do_line_id INTEGER REFERENCES internal_warehouse_do_lines(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  batch_number TEXT,
  qty_delivered NUMERIC(12, 2) NOT NULL
);

-- 5. MANUFACTURING, PICKING, PRODUCTION OUTPUT & FG TRANSFERS (DECISION 1A)
ALTER TABLE manufacturing_orders ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE manufacturing_orders ADD COLUMN IF NOT EXISTS owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE manufacturing_orders ADD COLUMN IF NOT EXISTS sales_order_line_id INTEGER REFERENCES sales_order_lines(id) ON DELETE SET NULL;
ALTER TABLE manufacturing_orders ADD COLUMN IF NOT EXISTS split_sequence INTEGER NOT NULL DEFAULT 1;

ALTER TABLE mo_material_moves ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS component_picking_requests (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  pick_number TEXT NOT NULL,
  sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  mo_id INTEGER NOT NULL REFERENCES manufacturing_orders(id) ON DELETE CASCADE,
  owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'waiting_warehouse',
  validated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  validated_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS component_picking_lines (
  id SERIAL PRIMARY KEY,
  picking_request_id INTEGER NOT NULL REFERENCES component_picking_requests(id) ON DELETE CASCADE,
  component_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  qty_requested NUMERIC(12, 3) NOT NULL,
  qty_picked_actual NUMERIC(12, 3) NOT NULL DEFAULT '0'
);

CREATE TABLE IF NOT EXISTS production_outputs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  mo_id INTEGER NOT NULL REFERENCES manufacturing_orders(id) ON DELETE CASCADE,
  leader_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actual_qty_produced NUMERIC(12, 2) NOT NULL,
  reject_qty NUMERIC(12, 2) NOT NULL DEFAULT '0',
  batch_lot_number TEXT NOT NULL,
  expiry_date TEXT,
  notes TEXT,
  validated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fg_receipt_transfers (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  owner_company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  transfer_number TEXT NOT NULL,
  mo_id INTEGER NOT NULL REFERENCES manufacturing_orders(id) ON DELETE CASCADE,
  production_output_id INTEGER REFERENCES production_outputs(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_number TEXT NOT NULL,
  expiry_date TEXT,
  from_location TEXT NOT NULL DEFAULT 'WH-SHI/Production',
  to_location TEXT NOT NULL DEFAULT 'WH-SHI/FG',
  qty_expected NUMERIC(12, 2) NOT NULL,
  actual_qty_received NUMERIC(12, 2) NOT NULL DEFAULT '0',
  status TEXT NOT NULL DEFAULT 'pending_warehouse',
  received_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  received_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 6. PROCUREMENT (PURCHASE REQUESTS & 5-ROLE POs - DECISION 2A)
CREATE TABLE IF NOT EXISTS purchase_requests (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  pr_number TEXT NOT NULL,
  component_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  component_name TEXT NOT NULL,
  uom TEXT NOT NULL,
  required_qty NUMERIC(12, 3) NOT NULL,
  available_qty NUMERIC(12, 3) NOT NULL DEFAULT '0',
  reserved_qty NUMERIC(12, 3) NOT NULL DEFAULT '0',
  shortage_qty NUMERIC(12, 3) NOT NULL,
  trading_owner_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  source_mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL,
  required_date TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending_approval',
  consolidated_batch_id TEXT,
  converted_po_id INTEGER,
  approved_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS created_by_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS buyer_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS physical_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS po_scope TEXT NOT NULL DEFAULT 'trading_procurement';
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS intercompany_target_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS source_pr_ids_json TEXT;

ALTER TABLE client_material_receipts ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE client_material_receipts ADD COLUMN IF NOT EXISTS owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS stock_moves (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  physical_company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  from_location TEXT NOT NULL,
  to_location TEXT NOT NULL,
  qty NUMERIC(12, 3) NOT NULL,
  stock_status TEXT NOT NULL DEFAULT 'available',
  source_doc_type TEXT NOT NULL,
  source_doc_id INTEGER,
  source_doc_number TEXT,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS qc_inspections (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  inspection_number TEXT NOT NULL,
  qc_stage TEXT NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  po_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
  cmr_id INTEGER REFERENCES client_material_receipts(id) ON DELETE SET NULL,
  decision TEXT NOT NULL DEFAULT 'pending',
  qty_inspected NUMERIC(12, 2) NOT NULL DEFAULT '0',
  qty_passed NUMERIC(12, 2) NOT NULL DEFAULT '0',
  qty_rejected NUMERIC(12, 2) NOT NULL DEFAULT '0',
  inspector_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT,
  inspected_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 7. COMPANY-ISOLATED ACCOUNTING & LEGACY SETTINGS COLUMNS
ALTER TABLE chart_of_accounts ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS journals (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  journal_type TEXT NOT NULL,
  default_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tax_configurations (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  tax_scope TEXT NOT NULL,
  rate NUMERIC(5, 2) NOT NULL DEFAULT '11.00',
  tax_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS fiscal_periods (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
);

CREATE TABLE IF NOT EXISTS bank_accounts (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  account_name TEXT NOT NULL,
  bank_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  coa_account_id INTEGER REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  journal_id INTEGER REFERENCES journals(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  journal_id INTEGER REFERENCES journals(id) ON DELETE SET NULL,
  fiscal_period_id INTEGER REFERENCES fiscal_periods(id) ON DELETE SET NULL,
  entry_number TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  ref TEXT,
  source_doc_type TEXT,
  source_doc_id INTEGER,
  intercompany_tx_id INTEGER REFERENCES intercompany_transactions(id) ON DELETE SET NULL,
  state TEXT NOT NULL DEFAULT 'draft',
  posted_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  posted_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS journal_items (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  journal_entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
  partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  debit INTEGER NOT NULL DEFAULT 0,
  credit INTEGER NOT NULL DEFAULT 0,
  reconciled BOOLEAN NOT NULL DEFAULT false
);

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS invoice_scope TEXT NOT NULL DEFAULT 'shi_maklon_service';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS internal_warehouse_do_id INTEGER REFERENCES internal_warehouse_dos(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS customer_do_id INTEGER REFERENCES customer_delivery_orders(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS intercompany_tx_id INTEGER REFERENCES intercompany_transactions(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS trading_po_ref TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS validated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  payment_number TEXT NOT NULL,
  payment_type TEXT NOT NULL,
  partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  journal_id INTEGER REFERENCES journals(id) ON DELETE SET NULL,
  invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL,
  payment_date TEXT NOT NULL,
  reference TEXT,
  intercompany_tx_id INTEGER REFERENCES intercompany_transactions(id) ON DELETE SET NULL,
  journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
  state TEXT NOT NULL DEFAULT 'posted',
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE workspace_members ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE external_integrations ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;

-- 8. COMPOSITE INDEXES FOR PERFORMANCE & UNIQUENESS
CREATE INDEX IF NOT EXISTS idx_user_companies_user ON user_companies(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_sales_orders_company_state ON sales_orders(company_id, state);
CREATE INDEX IF NOT EXISTS idx_stock_lots_ownership ON stock_lots(physical_company_id, owner_company_id, qc_status);
CREATE INDEX IF NOT EXISTS idx_invoices_company_scope ON invoices(company_id, invoice_scope, state);
CREATE INDEX IF NOT EXISTS idx_journal_entries_company ON journal_entries(company_id, state, entry_date);
CREATE INDEX IF NOT EXISTS idx_stock_moves_company_doc ON stock_moves(company_id, source_doc_type, source_doc_id);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_so_number_per_company ON sales_orders(company_id, order_number) WHERE company_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_inv_number_per_company ON invoices(company_id, invoice_number) WHERE company_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_mo_number_per_company ON manufacturing_orders(company_id, mo_number) WHERE company_id IS NOT NULL;

COMMIT;
