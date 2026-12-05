import { pool } from './index.ts';

let schemaReady = false;
let schemaPromise: Promise<void> | null = null;

const SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT,
  password_hash TEXT,
  company_name TEXT NOT NULL DEFAULT 'PT. Sentra Herbal Internasional',
  role TEXT NOT NULL DEFAULT 'staff',
  department TEXT NOT NULL DEFAULT 'Menunggu Penempatan',
  approval_status TEXT NOT NULL DEFAULT 'pending',
  allowed_modules_json TEXT NOT NULL DEFAULT '[]',
  workspace_owner_id INTEGER,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  remember_device BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS partners (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  partner_type TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  city TEXT,
  bpom_reg_prefix TEXT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  ownership TEXT NOT NULL,
  owner_partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  uom TEXT NOT NULL,
  unit_cost INTEGER NOT NULL DEFAULT 0,
  sale_price INTEGER NOT NULL DEFAULT 0,
  min_stock NUMERIC(12, 2) NOT NULL DEFAULT '0',
  requires_lot BOOLEAN NOT NULL DEFAULT true,
  product_type TEXT NOT NULL DEFAULT 'goods',
  can_sell BOOLEAN NOT NULL DEFAULT true,
  can_purchase BOOLEAN NOT NULL DEFAULT true,
  invoice_policy TEXT NOT NULL DEFAULT 'ordered',
  track_inventory BOOLEAN NOT NULL DEFAULT true,
  sales_tax_rate INTEGER NOT NULL DEFAULT 12,
  purchase_tax_rate INTEGER NOT NULL DEFAULT 12,
  barcode TEXT,
  tags TEXT,
  internal_notes TEXT,
  sales_notes TEXT,
  purchase_notes TEXT,
  purchase_control_policy TEXT NOT NULL DEFAULT 'received',
  weight NUMERIC(10, 2) NOT NULL DEFAULT '0',
  volume NUMERIC(10, 2) NOT NULL DEFAULT '0',
  delivery_lead_days INTEGER NOT NULL DEFAULT 0,
  receipt_description TEXT,
  delivery_description TEXT,
  income_account TEXT,
  expense_account TEXT,
  efaktur_code TEXT NOT NULL DEFAULT '000000 - Barang',
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_lots (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_number TEXT NOT NULL,
  warehouse_location TEXT NOT NULL,
  owner_partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  qty_on_hand NUMERIC(12, 2) NOT NULL DEFAULT '0',
  qty_reserved NUMERIC(12, 2) NOT NULL DEFAULT '0',
  expiry_date TEXT,
  qc_status TEXT NOT NULL DEFAULT 'passed',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS boms (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  batch_size NUMERIC(12, 2) NOT NULL DEFAULT '100',
  dosage_form TEXT NOT NULL,
  bpom_status TEXT NOT NULL DEFAULT 'Terdaftar',
  maklon_fee_per_unit INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bom_lines (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  component_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty_per_batch NUMERIC(12, 3) NOT NULL,
  supply_source TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sales_orders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  client_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  qty_ordered NUMERIC(12, 2) NOT NULL,
  unit_price INTEGER NOT NULL,
  dp_percent INTEGER NOT NULL DEFAULT 50,
  dp_paid BOOLEAN NOT NULL DEFAULT false,
  total_amount INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft',
  order_date TEXT NOT NULL,
  commitment_date TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS manufacturing_orders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mo_number TEXT NOT NULL,
  sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  qty_to_produce NUMERIC(12, 2) NOT NULL,
  qty_produced NUMERIC(12, 2) NOT NULL DEFAULT '0',
  batch_lot_number TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'material_check',
  material_status TEXT NOT NULL DEFAULT 'checking',
  qc_notes TEXT,
  scheduled_date TEXT NOT NULL,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mo_material_moves (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mo_id INTEGER NOT NULL REFERENCES manufacturing_orders(id) ON DELETE CASCADE,
  component_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  supply_source TEXT NOT NULL,
  qty_required NUMERIC(12, 3) NOT NULL,
  qty_available NUMERIC(12, 3) NOT NULL DEFAULT '0',
  qty_consumed NUMERIC(12, 3) NOT NULL DEFAULT '0',
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  po_number TEXT NOT NULL,
  supplier_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  source_mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty NUMERIC(12, 2) NOT NULL,
  unit_cost INTEGER NOT NULL,
  total_cost INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'rfq',
  expected_date TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_material_receipts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receipt_number TEXT NOT NULL,
  client_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  source_mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty_expected NUMERIC(12, 2) NOT NULL,
  qty_received NUMERIC(12, 2) NOT NULL DEFAULT '0',
  lot_number TEXT,
  expiry_date TEXT,
  state TEXT NOT NULL DEFAULT 'waiting_client',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  move_type TEXT NOT NULL,
  partner_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
  purchase_order_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  amount INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft',
  due_date TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  company_phone TEXT,
  company_email TEXT,
  company_address TEXT,
  bpom_facility_code TEXT DEFAULT 'CPOBAB-ID-2026',
  accent_color TEXT NOT NULL DEFAULT '#2E7D32',
  ui_density TEXT NOT NULL DEFAULT 'compact',
  show_sales_summary BOOLEAN NOT NULL DEFAULT true,
  visible_apps_json TEXT NOT NULL DEFAULT '["sales","invoicing","purchase","inventory","manufacturing","shopfloor","contacts","settings"]',
  app_labels_json TEXT NOT NULL DEFAULT '{}',
  default_tax_rate INTEGER NOT NULL DEFAULT 11,
  default_dp_percent INTEGER NOT NULL DEFAULT 50,
  default_lead_days INTEGER NOT NULL DEFAULT 14,
  auto_trigger_mto BOOLEAN NOT NULL DEFAULT true,
  invoice_footer_note TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspace_members (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'sales',
  department TEXT NOT NULL DEFAULT 'Sales Maklon',
  is_active BOOLEAN NOT NULL DEFAULT true,
  allowed_modules_json TEXT NOT NULL DEFAULT '["sales","manufacturing","shopfloor","inventory","purchase","invoicing","contacts"]',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS external_integrations (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'webhook',
  base_url TEXT NOT NULL,
  http_method TEXT NOT NULL DEFAULT 'POST',
  auth_type TEXT NOT NULL DEFAULT 'none',
  env_var_name TEXT,
  custom_header_name TEXT,
  custom_header_value TEXT,
  trigger_event TEXT NOT NULL DEFAULT 'manual',
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_test_status TEXT,
  last_tested_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chart_of_accounts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL,
  allow_reconcile BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);
`;

const REQUIRED_TABLES = [
  'users',
  'user_sessions',
  'partners',
  'products',
  'stock_lots',
  'boms',
  'bom_lines',
  'sales_orders',
  'manufacturing_orders',
  'mo_material_moves',
  'purchase_orders',
  'client_material_receipts',
  'invoices',
  'app_settings',
  'workspace_members',
  'external_integrations',
  'chart_of_accounts',
];

export async function ensureDatabaseTables(): Promise<void> {
  if (schemaReady) return;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const tblRes = await pool.query<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
      );
      const existing = new Set(tblRes.rows.map((r) => r.table_name));
      const hasMissing = REQUIRED_TABLES.some((t) => !existing.has(t));
      if (hasMissing) {
        await pool.query(SCHEMA_DDL);
      }
      const colRes = await pool.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users'`
      );
      const colNames = new Set(colRes.rows.map((r) => r.column_name));
      if (!colNames.has('password_hash')) {
        await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT`);
      }
      if (!colNames.has('approval_status')) {
        await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'staff'`);
        await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'Menunggu Penempatan'`);
        await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'pending'`);
        await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS allowed_modules_json TEXT NOT NULL DEFAULT '[]'`);
        await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS workspace_owner_id INTEGER`);
      }
      const adminCheck = await pool.query<{ id: number; workspace_owner_id: number | null }>(
        `SELECT id, workspace_owner_id FROM users WHERE role = 'admin' AND approval_status = 'approved' ORDER BY id ASC LIMIT 1`
      );
      let rootAdminId: number | null =
        adminCheck.rows.length > 0
          ? adminCheck.rows[0].workspace_owner_id ?? adminCheck.rows[0].id
          : null;

      if (adminCheck.rows.length === 0) {
        const firstUser = await pool.query<{ id: number }>(
          `SELECT id FROM users ORDER BY id ASC LIMIT 1`
        );
        if (firstUser.rows.length > 0) {
          rootAdminId = firstUser.rows[0].id;
          await pool.query(
            `UPDATE users SET role = 'admin', department = 'Administrator', approval_status = 'approved', allowed_modules_json = '["sales","invoicing","purchase","inventory","manufacturing","shopfloor","contacts","settings"]', workspace_owner_id = NULL WHERE id = $1`,
            [rootAdminId]
          );
        }
      }

      if (rootAdminId !== null) {
        await pool.query(
          `UPDATE users SET workspace_owner_id = $1 WHERE id <> $1 AND workspace_owner_id IS NULL`,
          [rootAdminId]
        );
      }
      schemaReady = true;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}
