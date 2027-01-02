import fs from 'node:fs/promises';
import path from 'node:path';
import { pool } from './index.ts';

let schemaReady = false;
let schemaPromise: Promise<void> | null = null;
let multiCompanyReady = false;
let multiCompanySchemaMessage: string | null = null;
const ensuredBaselinePromises = new Map<number, Promise<void>>();

const BASE_SCHEMA_DDL = `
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
  visible_apps_json TEXT NOT NULL DEFAULT '["dashboard","sales","invoicing","expenses","purchase","inventory","manufacturing","shopfloor","contacts","settings"]',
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
  allowed_modules_json TEXT NOT NULL DEFAULT '["sales","manufacturing","shopfloor","inventory","purchase","invoicing","expenses","contacts"]',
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

const REQUIRED_BASE_TABLES = [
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

const REQUIRED_MULTI_COMPANY_TABLES = [
  'companies',
  'user_companies',
  'company_settings',
  'company_sequences',
  'intercompany_transactions',
  'sales_order_lines',
  'purchase_order_lines',
  'delivery_instructions',
  'internal_warehouse_dos',
  'customer_delivery_orders',
  'purchase_requests',
  'stock_moves',
];

export function isMultiCompanySchemaReady(): boolean {
  return multiCompanyReady;
}

export function setMultiCompanySchemaReady(ready: boolean): void {
  multiCompanyReady = ready;
}

export function getMultiCompanySchemaNotice(): string | null {
  return multiCompanySchemaMessage;
}

function isPrivilegeError(error: unknown): boolean {
  const errObj = error as { code?: string; message?: string };
  return (
    errObj?.code === '42501' ||
    (typeof errObj?.message === 'string' &&
      (errObj.message.includes('permission denied') ||
        errObj.message.includes('must be owner')))
  );
}

async function readMigrationSqlFile(fileName: string): Promise<string | null> {
  const candidatePaths = [
    path.resolve(process.cwd(), 'src', 'db', 'migrations', fileName),
    ...(typeof __dirname === 'string' && __dirname
      ? [path.resolve(__dirname, 'migrations', fileName)]
      : []),
  ];
  for (const candidate of candidatePaths) {
    try {
      return await fs.readFile(candidate, 'utf8');
    } catch {
      // Try next candidate path
    }
  }
  return null;
}

async function applyMultiCompanyMigrationSqlIfNeeded(
  existingTables: Set<string>,
  soCols: Set<string>,
  poCols: Set<string>,
  coaCols: Set<string>,
  bomCols: Set<string>,
  moCols: Set<string>,
  prCols: Set<string>,
  invCols: Set<string>,
  intDoCols: Set<string>,
  jeCols: Set<string>,
  payCols: Set<string>,
  ucCols: Set<string> = new Set<string>()
): Promise<void> {
  const hasMissingV2 =
    ['companies', 'user_companies', 'company_settings', 'company_sequences', 'intercompany_transactions', 'sales_order_lines', 'delivery_instructions', 'internal_warehouse_dos', 'customer_delivery_orders', 'purchase_requests', 'stock_moves'].some(
      (t) => !existingTables.has(t)
    ) ||
    !soCols.has('company_id') ||
    !soCols.has('trading_po_ref') ||
    !coaCols.has('company_id');

  const hasMissingStep3 =
    !existingTables.has('purchase_order_lines') ||
    !soCols.has('so_scope') ||
    !soCols.has('planning_status') ||
    !poCols.has('source_sales_order_id') ||
    !poCols.has('vendor_ref');

  const hasMissingStep4 =
    !existingTables.has('material_returns') ||
    !existingTables.has('material_return_lines') ||
    !bomCols.has('version_status') ||
    !bomCols.has('is_active') ||
    !moCols.has('bom_version_snapshot') ||
    !moCols.has('waste_qty');

  const hasMissingTahap1 =
    !moCols.has('auto_created_from_so') ||
    !prCols.has('buyer_company_id') ||
    !prCols.has('physical_company_id') ||
    !poCols.has('delivery_location_code') ||
    !poCols.has('shipping_address') ||
    !invCols.has('buyer_company_id');

  const hasMissingStep5 =
    !existingTables.has('goods_receipts') ||
    !existingTables.has('goods_receipt_lines') ||
    !existingTables.has('qc_sorting_records') ||
    !existingTables.has('reject_records') ||
    !existingTables.has('vendor_returns') ||
    !existingTables.has('vendor_return_lines');

  const hasMissingStep6 =
    !existingTables.has('invoice_lines') ||
    !invCols.has('posted_at') ||
    !intDoCols.has('trading_sales_order_id');

  const hasMissingStep7 =
    !existingTables.has('company_accounting_configs') ||
    !invCols.has('amount_paid') ||
    !invCols.has('residual_amount') ||
    !jeCols.has('total_debit') ||
    !payCols.has('payment_method');

  const hasMissingMoBackorder =
    !moCols.has('parent_mo_id') || !moCols.has('backorder_sequence');

  const hasMissingTahap3Workorders =
    !existingTables.has('workcenters') ||
    !existingTables.has('bom_operations') ||
    !existingTables.has('mo_workorders');

  const hasMissingTahap4StateConsumption =
    !moCols.has('state') || !bomCols.has('consumption');

  const hasMissingTahap5BomTypes =
    !bomCols.has('bom_type') ||
    !bomCols.has('subcontract_vendor_id') ||
    !existingTables.has('bom_byproducts') ||
    !existingTables.has('bom_change_log');

  const hasMissingTahap6ScrapUnbuildReorder =
    !existingTables.has('stock_scraps') ||
    !existingTables.has('mo_unbuilds') ||
    !existingTables.has('reorder_rules');

  let hasMissingTahap7ManualLotExpiry = !moCols.has('expiry_date');
  if (!hasMissingTahap7ManualLotExpiry) {
    try {
      const idxRes = await pool.query<{ indexdef: string | null }>(
        `SELECT indexdef FROM pg_indexes
         WHERE schemaname = 'public'
           AND tablename = 'manufacturing_orders'
           AND indexname = 'idx_mo_company_batch_lot_uq'
         LIMIT 1`
      );
      const indexDef = idxRes.rows[0]?.indexdef ?? '';
      if (!indexDef || !indexDef.toLowerCase().includes('product_id')) {
        hasMissingTahap7ManualLotExpiry = true;
      }
    } catch {
      // Leave check as column-based if pg_indexes isn't readable
    }
  }

  const hasMissingTahap8SplitMo = !moCols.has('responsible_name');
  const hasMissingPoPriority = !poCols.has('priority');
  const hasMissingPoMessages = !existingTables.has('po_messages');
  const hasMissingExpenses =
    !existingTables.has('expense_categories') ||
    !existingTables.has('expenses') ||
    !existingTables.has('expense_attachments') ||
    !existingTables.has('expense_messages') ||
    !ucCols.has('expense_approver_user_id');

  let hasNonNullableExpensePublicUrl = false;
  if (!hasMissingExpenses) {
    try {
      const nullRes = await pool.query<{ is_nullable: string }>(
        `SELECT is_nullable
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'expense_attachments'
           AND column_name = 'public_url'
         LIMIT 1`
      );
      hasNonNullableExpensePublicUrl = nullRes.rows[0]?.is_nullable === 'NO';
    } catch {
      // Ignore if information_schema check isn't readable
    }
  }

  const hasMissingExpenseReports =
    !existingTables.has('expense_reports') ||
    !existingTables.has('expense_report_messages') ||
    !payCols.has('expense_report_id');

  const hasMissingRepair =
    !existingTables.has('repair_orders') ||
    !existingTables.has('repair_order_lines') ||
    !existingTables.has('repair_messages');

  let hasMissingRepairParity =
    hasMissingRepair ||
    !existingTables.has('pricelists') ||
    !existingTables.has('repair_order_operations') ||
    !soCols.has('source_repair_order_id');
  if (!hasMissingRepairParity) {
    try {
      const colRes = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1
           FROM information_schema.columns
           WHERE table_schema = 'public'
             AND table_name = 'repair_orders'
             AND column_name = 'invoice_method'
         ) AS exists`
      );
      if (!colRes.rows[0]?.exists) {
        hasMissingRepairParity = true;
      }
    } catch {
      // Ignore if information_schema check isn't readable
    }
  }

  let hasMissingImportInfra = !existingTables.has('import_batches');
  if (!hasMissingImportInfra) {
    try {
      const colRes = await pool.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND (
             (table_name IN ('partners', 'products') AND column_name = 'external_id')
             OR (table_name = 'products' AND column_name IN ('sales_tax_rate', 'purchase_tax_rate') AND data_type = 'numeric')
             OR (table_name = 'purchase_order_lines' AND column_name = 'tax_rate' AND data_type = 'numeric')
           )`
      );
      if (Number(colRes.rows[0]?.cnt || 0) < 5) {
        hasMissingImportInfra = true;
      }
    } catch {
      // Ignore if information_schema check isn't readable
    }
  }

  let hasMissingLookupIndexes = false;
  try {
    const idxRes = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM pg_indexes
         WHERE schemaname = 'public' AND indexname = 'idx_products_sku_lower_pat'
       ) AS exists`
    );
    hasMissingLookupIndexes = !idxRes.rows[0]?.exists;
  } catch {
    // Ignore if pg_indexes isn't readable
  }

  let hasMissingDecimalTaxRate = false;
  try {
    const taxRes = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN ('sales_order_lines', 'invoice_lines')
         AND column_name = 'tax_rate'
         AND data_type = 'numeric'`
    );
    if (Number(taxRes.rows[0]?.cnt || 0) < 2) {
      hasMissingDecimalTaxRate = true;
    }
  } catch {
    // Ignore if information_schema check isn't readable
  }

  let hasMissingProductsIsActive = false;
  try {
    const activeRes = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'products'
           AND column_name = 'is_active'
       ) AS exists`
    );
    hasMissingProductsIsActive = !activeRes.rows[0]?.exists;
  } catch {
    // Ignore if information_schema check isn't readable
  }

  let hasMissingBomsExternalId = false;
  try {
    const bomExtRes = await pool.query<{ cnt: number; has_idx: boolean }>(
      `SELECT
         (
           SELECT COUNT(*)::int
           FROM information_schema.columns
           WHERE table_schema = 'public'
             AND table_name = 'boms'
             AND column_name IN ('external_source', 'external_id')
         ) AS cnt,
         (to_regclass('public.idx_boms_external_uq') IS NOT NULL) AS has_idx`
    );
    const row = bomExtRes.rows[0];
    hasMissingBomsExternalId = Number(row?.cnt || 0) < 2 || !row?.has_idx;
  } catch {
    // Ignore if information_schema check isn't readable
  }

  let hasMissingBomChatter = false;
  try {
    const chatterRes = await pool.query<{ exists: boolean; has_idx: boolean }>(
      `SELECT
         (to_regclass('public.bom_chatter_items') IS NOT NULL) AS exists,
         (to_regclass('public.idx_bom_chatter_company_bom_created') IS NOT NULL) AS has_idx`
    );
    const row = chatterRes.rows[0];
    hasMissingBomChatter = !row?.exists || !row?.has_idx;
  } catch {
    // Ignore if information_schema check isn't readable
  }

  if (
    !hasMissingV2 &&
    !hasMissingStep3 &&
    !hasMissingStep4 &&
    !hasMissingTahap1 &&
    !hasMissingStep5 &&
    !hasMissingStep6 &&
    !hasMissingStep7 &&
    !hasMissingMoBackorder &&
    !hasMissingTahap3Workorders &&
    !hasMissingTahap4StateConsumption &&
    !hasMissingTahap5BomTypes &&
    !hasMissingTahap6ScrapUnbuildReorder &&
    !hasMissingTahap7ManualLotExpiry &&
    !hasMissingTahap8SplitMo &&
    !hasMissingPoPriority &&
    !hasMissingPoMessages &&
    !hasMissingExpenses &&
    !hasNonNullableExpensePublicUrl &&
    !hasMissingExpenseReports &&
    !hasMissingRepair &&
    !hasMissingRepairParity &&
    !hasMissingLookupIndexes &&
    !hasMissingDecimalTaxRate &&
    !hasMissingImportInfra &&
    !hasMissingProductsIsActive &&
    !hasMissingBomsExternalId &&
    !hasMissingBomChatter
  ) {
    multiCompanyReady = true;
    multiCompanySchemaMessage = null;
    return;
  }

  try {
    if (hasMissingV2) {
      const sqlV2 = await readMigrationSqlFile('001_multi_company_v2.sql');
      if (!sqlV2) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 001_multi_company_v2.sql belum diterapkan di database. Jalankan src/db/migrations/001_multi_company_v2.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlV2);
    }
    if (hasMissingStep3) {
      const sqlStep3 = await readMigrationSqlFile('004_step3_intercompany_so_po.sql');
      if (!sqlStep3) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 004_step3_intercompany_so_po.sql belum diterapkan di database. Jalankan src/db/migrations/004_step3_intercompany_so_po.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep3);
    }
    if (hasMissingStep4) {
      const sqlStep4 = await readMigrationSqlFile('005_step4_manufacturing_inventory.sql');
      if (!sqlStep4) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 005_step4_manufacturing_inventory.sql belum diterapkan di database. Jalankan src/db/migrations/005_step4_manufacturing_inventory.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep4);
    }
    if (hasMissingTahap1) {
      const sqlTahap1 = await readMigrationSqlFile('006_tahap1_so_mo_procurement.sql');
      if (!sqlTahap1) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 006_tahap1_so_mo_procurement.sql belum diterapkan di database. Jalankan src/db/migrations/006_tahap1_so_mo_procurement.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlTahap1);
    }
    if (hasMissingStep5) {
      const sqlStep5 = await readMigrationSqlFile('007_step5_gr_qc_reject_return.sql');
      if (!sqlStep5) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 007_step5_gr_qc_reject_return.sql belum diterapkan di database. Jalankan src/db/migrations/007_step5_gr_qc_reject_return.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep5);
    }
    if (hasMissingStep6) {
      const sqlStep6 = await readMigrationSqlFile('009_step6_delivery_invoice.sql');
      if (!sqlStep6) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 009_step6_delivery_invoice.sql belum diterapkan di database. Jalankan src/db/migrations/009_step6_delivery_invoice.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep6);
    }
    if (hasMissingStep7) {
      const sqlStep7 = await readMigrationSqlFile('010_step7_accounting.sql');
      if (!sqlStep7) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 010_step7_accounting.sql belum diterapkan di database. Jalankan src/db/migrations/010_step7_accounting.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlStep7);
    }
    if (hasMissingMoBackorder) {
      const sqlMoBackorder = await readMigrationSqlFile('016_mo_backorder.sql');
      if (!sqlMoBackorder) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 016_mo_backorder.sql belum diterapkan di database. Jalankan src/db/migrations/016_mo_backorder.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlMoBackorder);
    }
    if (hasMissingTahap3Workorders) {
      const sqlTahap3Workorders = await readMigrationSqlFile('017_workcenter_routing_workorder.sql');
      if (!sqlTahap3Workorders) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 017_workcenter_routing_workorder.sql belum diterapkan di database. Jalankan src/db/migrations/017_workcenter_routing_workorder.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlTahap3Workorders);
    }
    if (hasMissingTahap4StateConsumption) {
      const sqlTahap4 = await readMigrationSqlFile('018_mo_state_consumption_lot_unique.sql');
      if (!sqlTahap4) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 018_mo_state_consumption_lot_unique.sql belum diterapkan di database. Jalankan src/db/migrations/018_mo_state_consumption_lot_unique.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlTahap4);
    }
    if (hasMissingTahap5BomTypes) {
      const sqlTahap5 = await readMigrationSqlFile('019_bom_kit_byproduct_subcontract.sql');
      if (!sqlTahap5) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 019_bom_kit_byproduct_subcontract.sql belum diterapkan di database. Jalankan src/db/migrations/019_bom_kit_byproduct_subcontract.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlTahap5);
    }
    if (hasMissingTahap6ScrapUnbuildReorder) {
      const sqlTahap6 = await readMigrationSqlFile('020_scrap_unbuild_reorder_scheduler.sql');
      if (!sqlTahap6) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 020_scrap_unbuild_reorder_scheduler.sql belum diterapkan di database. Jalankan src/db/migrations/020_scrap_unbuild_reorder_scheduler.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlTahap6);
    }
    if (hasMissingTahap7ManualLotExpiry) {
      const sqlTahap7 = await readMigrationSqlFile('021_manual_lot_expiry.sql');
      if (!sqlTahap7) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 021_manual_lot_expiry.sql belum diterapkan di database. Jalankan src/db/migrations/021_manual_lot_expiry.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlTahap7);
    }
    if (hasMissingTahap8SplitMo) {
      const sqlTahap8 = await readMigrationSqlFile('022_mo_split_responsible.sql');
      if (!sqlTahap8) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 022_mo_split_responsible.sql belum diterapkan di database. Jalankan src/db/migrations/022_mo_split_responsible.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlTahap8);
    }
    if (hasMissingPoPriority) {
      const sqlPoPriority = await readMigrationSqlFile('023_purchase_order_priority.sql');
      if (!sqlPoPriority) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 023_purchase_order_priority.sql belum diterapkan di database. Jalankan src/db/migrations/023_purchase_order_priority.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlPoPriority);
    }
    if (hasMissingPoMessages) {
      const sqlPoMessages = await readMigrationSqlFile('024_po_messages.sql');
      if (!sqlPoMessages) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 024_po_messages.sql belum diterapkan di database. Jalankan src/db/migrations/024_po_messages.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlPoMessages);
    }
    if (hasMissingExpenses) {
      const sqlExpenses = await readMigrationSqlFile('025_expenses.sql');
      if (!sqlExpenses) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 025_expenses.sql belum diterapkan di database. Jalankan src/db/migrations/025_expenses.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlExpenses);
    }
    if (hasMissingExpenses || hasNonNullableExpensePublicUrl) {
      const sqlExpPrivate = await readMigrationSqlFile('026_expense_attachments_private.sql');
      if (!sqlExpPrivate) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 026_expense_attachments_private.sql belum diterapkan di database. Jalankan src/db/migrations/026_expense_attachments_private.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlExpPrivate);
    }
    if (hasMissingExpenses || hasMissingExpenseReports) {
      const sqlExpReports = await readMigrationSqlFile('027_expense_reports.sql');
      if (!sqlExpReports) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 027_expense_reports.sql belum diterapkan di database. Jalankan src/db/migrations/027_expense_reports.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlExpReports);
    }
    if (hasMissingRepair) {
      const sqlRepair = await readMigrationSqlFile('028_repair.sql');
      if (!sqlRepair) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 028_repair.sql belum diterapkan di database. Jalankan src/db/migrations/028_repair.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlRepair);
    }
    if (hasMissingRepairParity) {
      const sqlRepairParity = await readMigrationSqlFile('029_repair_odoo_parity.sql');
      if (!sqlRepairParity) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 029_repair_odoo_parity.sql belum diterapkan di database. Jalankan src/db/migrations/029_repair_odoo_parity.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlRepairParity);
    }
    if (hasMissingLookupIndexes) {
      const sqlLookupIdx = await readMigrationSqlFile('030_lookup_trgm_indexes.sql');
      if (!sqlLookupIdx) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 030_lookup_trgm_indexes.sql belum diterapkan di database. Jalankan src/db/migrations/030_lookup_trgm_indexes.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlLookupIdx);
    }
    if (hasMissingDecimalTaxRate) {
      const sqlDecimalTax = await readMigrationSqlFile('031_decimal_tax_rate.sql');
      if (!sqlDecimalTax) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 031_decimal_tax_rate.sql belum diterapkan di database. Jalankan src/db/migrations/031_decimal_tax_rate.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlDecimalTax);
    }
    if (hasMissingImportInfra) {
      const sqlImportInfra = await readMigrationSqlFile('032_import_infrastructure.sql');
      if (!sqlImportInfra) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 032_import_infrastructure.sql belum diterapkan di database. Jalankan src/db/migrations/032_import_infrastructure.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlImportInfra);
    }
    if (hasMissingProductsIsActive) {
      const sqlProductsIsActive = await readMigrationSqlFile('033_products_is_active.sql');
      if (!sqlProductsIsActive) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 033_products_is_active.sql belum diterapkan di database. Jalankan src/db/migrations/033_products_is_active.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlProductsIsActive);
    }
    if (hasMissingBomsExternalId) {
      const sqlBomsExternalId = await readMigrationSqlFile('034_boms_external_id.sql');
      if (!sqlBomsExternalId) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 034_boms_external_id.sql belum diterapkan di database. Jalankan src/db/migrations/034_boms_external_id.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlBomsExternalId);
    }
    if (hasMissingBomChatter) {
      const sqlBomChatter = await readMigrationSqlFile('035_bom_chatter.sql');
      if (!sqlBomChatter) {
        multiCompanyReady = false;
        multiCompanySchemaMessage =
          'File migrasi 035_bom_chatter.sql belum diterapkan di database. Jalankan src/db/migrations/035_bom_chatter.sql pada SQL Editor Supabase Anda.';
        console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
        return;
      }
      await pool.query(sqlBomChatter);
    }
    multiCompanyReady = true;
    multiCompanySchemaMessage = null;
  } catch (err) {
    if (isPrivilegeError(err)) {
      multiCompanyReady = false;
      multiCompanySchemaMessage = hasMissingV2
        ? 'Skema Multi-Company V2 belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/001..010 pada SQL Editor Supabase Anda.'
        : hasMissingStep3
          ? 'Migrasi Step 3 (SO/PO Multi-Line & Intercompany) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/004_step3_intercompany_so_po.sql pada SQL Editor Supabase Anda.'
          : hasMissingStep4
            ? 'Migrasi Step 4 (Manufacturing & Inventory) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/005_step4_manufacturing_inventory.sql pada SQL Editor Supabase Anda.'
            : hasMissingTahap1
              ? 'Migrasi Tahap 1 (SO->Draft MO & Trading Procurement) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/006_tahap1_so_mo_procurement.sql pada SQL Editor Supabase Anda.'
              : hasMissingStep5
                ? 'Migrasi Step 5 (Goods Receipt, QC Incoming, Reject & Retur Vendor) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/007_step5_gr_qc_reject_return.sql pada SQL Editor Supabase Anda.'
                : hasMissingStep6
                  ? 'Migrasi Step 6 (Delivery & Invoice) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/009_step6_delivery_invoice.sql pada SQL Editor Supabase Anda.'
                  : hasMissingStep7
                    ? 'Migrasi Step 7 (Accounting Multi-Company) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/010_step7_accounting.sql pada SQL Editor Supabase Anda.'
                    : hasMissingMoBackorder
                      ? 'Migrasi MO Backorder belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/016_mo_backorder.sql pada SQL Editor Supabase Anda.'
                      : hasMissingTahap3Workorders
                        ? 'Migrasi Workcenter & Workorder belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/017_workcenter_routing_workorder.sql pada SQL Editor Supabase Anda.'
                        : hasMissingTahap4StateConsumption
                          ? 'Migrasi MO State, BoM Consumption & Unique Lot belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/018_mo_state_consumption_lot_unique.sql pada SQL Editor Supabase Anda.'
                          : hasMissingTahap5BomTypes
                            ? 'Migrasi BoM Kit, Byproduct & Subkontrak belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/019_bom_kit_byproduct_subcontract.sql pada SQL Editor Supabase Anda.'
                            : hasMissingTahap6ScrapUnbuildReorder
                              ? 'Migrasi Scrap, Unbuild & Reorder Scheduler belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/020_scrap_unbuild_reorder_scheduler.sql pada SQL Editor Supabase Anda.'
                              : hasMissingTahap7ManualLotExpiry
                                ? 'Migrasi Manual Lot & Tanggal Kedaluwarsa belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/021_manual_lot_expiry.sql pada SQL Editor Supabase Anda.'
                                : hasMissingTahap8SplitMo
                                  ? 'Migrasi Split MO (Penanggung Jawab) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/022_mo_split_responsible.sql pada SQL Editor Supabase Anda.'
                                  : hasMissingPoPriority
                                    ? 'Migrasi Prioritas Purchase Order belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/023_purchase_order_priority.sql pada SQL Editor Supabase Anda.'
                                    : hasMissingPoMessages
                                      ? 'Migrasi Chatter Purchase Order (po_messages) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/024_po_messages.sql pada SQL Editor Supabase Anda.'
                                      : hasNonNullableExpensePublicUrl
                                        ? 'Migrasi Lampiran Privat Expenses belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/026_expense_attachments_private.sql pada SQL Editor Supabase Anda.'
                                        : hasMissingExpenseReports
                                          ? 'Migrasi Expense Reports (027) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/027_expense_reports.sql pada SQL Editor Supabase Anda.'
                                          : hasMissingRepair
                                            ? 'Migrasi Modul Repair (028) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/028_repair.sql pada SQL Editor Supabase Anda.'
                                            : hasMissingRepairParity
                                              ? 'Migrasi Paritas Repair Odoo (029) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/029_repair_odoo_parity.sql pada SQL Editor Supabase Anda.'
                                              : hasMissingLookupIndexes
                                                ? 'Migrasi Indeks Lookup (030) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/030_lookup_trgm_indexes.sql pada SQL Editor Supabase Anda.'
                                                : hasMissingDecimalTaxRate
                                                  ? 'Migrasi Tarif Pajak Desimal (031) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/031_decimal_tax_rate.sql pada SQL Editor Supabase Anda.'
                                                  : hasMissingImportInfra
                                                    ? 'Migrasi Infrastruktur Impor (032) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/032_import_infrastructure.sql pada SQL Editor Supabase Anda.'
                                                    : hasMissingProductsIsActive
                                                      ? 'Migrasi Arsip Produk (033) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/033_products_is_active.sql pada SQL Editor Supabase Anda.'
                                                        : hasMissingBomsExternalId
                                                          ? 'Migrasi External ID BoM (034) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/034_boms_external_id.sql pada SQL Editor Supabase Anda.'
                                                          : hasMissingBomChatter
                                                            ? 'Migrasi Chatter BoM (035) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/035_bom_chatter.sql pada SQL Editor Supabase Anda.'
                                                            : 'Migrasi Modul Expenses (Biaya Karyawan) belum diterapkan di database karena role koneksi DB terbatas. Jalankan src/db/migrations/025_expenses.sql pada SQL Editor Supabase Anda.';
      console.warn('[MultiCompany Bootstrap]', multiCompanySchemaMessage);
      return;
    }
    throw err;
  }
}

async function applyPerfIndexesIfNeeded(): Promise<void> {
  try {
    const idxRes = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM pg_indexes
         WHERE schemaname = 'public' AND indexname = 'idx_perf_stock_lots_company_scope'
       ) AS exists`
    );
    if (!idxRes.rows[0]?.exists) {
      const sqlPerf = await readMigrationSqlFile('008_perf_indexes.sql');
      if (sqlPerf) {
        await pool.query(sqlPerf);
      }
    }
  } catch (err) {
    if (!isPrivilegeError(err)) {
      console.warn('[Perf Indexes Bootstrap]', err);
    }
  }
}

async function applyStep8ReportingIndexesIfNeeded(): Promise<void> {
  try {
    const idxRes = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM pg_indexes
         WHERE schemaname = 'public' AND indexname = 'idx_step8_journal_entries_co_state_date'
       ) AS exists`
    );
    if (!idxRes.rows[0]?.exists) {
      const sqlStep8 = await readMigrationSqlFile('011_step8_reporting_perf.sql');
      if (sqlStep8) {
        await pool.query(sqlStep8);
      }
    }
  } catch (err) {
    if (!isPrivilegeError(err)) {
      console.warn('[Step 8 Reporting Indexes Bootstrap]', err);
    }
  }
}

const USER_PREFERENCES_DDL = `
CREATE TABLE IF NOT EXISTS user_preferences (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'light',
  font_family TEXT NOT NULL DEFAULT 'Inter',
  font_size TEXT NOT NULL DEFAULT 'normal',
  default_landing_page TEXT NOT NULL DEFAULT 'home',
  sidebar_mode TEXT NOT NULL DEFAULT 'expanded',
  sidebar_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
  table_density TEXT NOT NULL DEFAULT 'compact',
  language TEXT NOT NULL DEFAULT 'id',
  number_format TEXT NOT NULL DEFAULT 'id-ID',
  date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id
  ON user_preferences (user_id);
`;

const USER_PREFERENCES_PHASE3_DDL = `
ALTER TABLE user_preferences
  ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'id',
  ADD COLUMN IF NOT EXISTS number_format TEXT NOT NULL DEFAULT 'id-ID',
  ADD COLUMN IF NOT EXISTS date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY';
`;

async function applyUserPreferencesTableIfNeeded(): Promise<void> {
  try {
    const tblRes = await pool.query<{ exists: boolean }>(
      `SELECT (to_regclass('public.user_preferences') IS NOT NULL) AS exists`
    );
    if (!tblRes.rows[0]?.exists) {
      const sqlPrefs = await readMigrationSqlFile('012_phase2_user_preferences.sql');
      await pool.query(sqlPrefs || USER_PREFERENCES_DDL);
    }
    const phase3ColRes = await pool.query<{ col_count: number }>(
      `SELECT COUNT(*)::int AS col_count
       FROM pg_attribute a
       JOIN pg_class c ON c.oid = a.attrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relname = 'user_preferences'
         AND a.attnum > 0
         AND NOT a.attisdropped
         AND a.attname IN ('language', 'number_format', 'date_format')`
    );
    if ((phase3ColRes.rows[0]?.col_count ?? 0) < 3) {
      const sqlPhase3 = await readMigrationSqlFile('013_phase3_localization_preferences.sql');
      await pool.query(sqlPhase3 || USER_PREFERENCES_PHASE3_DDL);
    }
  } catch (err) {
    if (!isPrivilegeError(err)) {
      console.warn('[User Preferences Bootstrap]', err);
    }
  }
}

export function invalidateCompanyBaselineCache(workspaceOwnerId?: number): void {
  if (typeof workspaceOwnerId === 'number') {
    ensuredBaselinePromises.delete(workspaceOwnerId);
  } else {
    ensuredBaselinePromises.clear();
  }
}

export async function ensureMultiCompanyBaselineData(workspaceOwnerId: number): Promise<void> {
  if (!multiCompanyReady) return;
  const existingPromise = ensuredBaselinePromises.get(workspaceOwnerId);
  if (existingPromise) return existingPromise;

  const task = runEnsureMultiCompanyBaselineData(workspaceOwnerId).catch((err) => {
    ensuredBaselinePromises.delete(workspaceOwnerId);
    throw err;
  });
  ensuredBaselinePromises.set(workspaceOwnerId, task);
  return task;
}

async function mergeAndDeleteDuplicateCompany(primaryId: number, duplicateId: number): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Merge blank legal metadata from duplicate into primary if primary is missing any
    await client.query(
      `UPDATE companies p
       SET npwp = COALESCE(NULLIF(p.npwp, ''), d.npwp),
           phone = COALESCE(NULLIF(p.phone, ''), d.phone),
           email = COALESCE(NULLIF(p.email, ''), d.email),
           address = COALESCE(NULLIF(p.address, ''), d.address),
           bpom_facility_code = COALESCE(NULLIF(p.bpom_facility_code, ''), d.bpom_facility_code),
           updated_at = NOW()
       FROM companies d
       WHERE p.id = $1 AND d.id = $2`,
      [primaryId, duplicateId]
    );

    // Deduplicate user_companies, company_settings, and company_sequences before reassigning
    await client.query(
      `DELETE FROM user_companies dup
       WHERE dup.company_id = $2
         AND EXISTS (
           SELECT 1 FROM user_companies pri
           WHERE pri.user_id = dup.user_id AND pri.company_id = $1
         )`,
      [primaryId, duplicateId]
    );
    await client.query(`UPDATE user_companies SET company_id = $1 WHERE company_id = $2`, [
      primaryId,
      duplicateId,
    ]);

    await client.query(
      `DELETE FROM company_settings dup
       WHERE dup.company_id = $2
         AND EXISTS (SELECT 1 FROM company_settings pri WHERE pri.company_id = $1)`,
      [primaryId, duplicateId]
    );
    await client.query(`UPDATE company_settings SET company_id = $1 WHERE company_id = $2`, [
      primaryId,
      duplicateId,
    ]);

    await client.query(
      `DELETE FROM company_sequences dup
       WHERE dup.company_id = $2
         AND EXISTS (
           SELECT 1 FROM company_sequences pri
           WHERE pri.company_id = $1
             AND pri.doc_type = dup.doc_type
             AND pri.fiscal_year = dup.fiscal_year
         )`,
      [primaryId, duplicateId]
    );
    await client.query(`UPDATE company_sequences SET company_id = $1 WHERE company_id = $2`, [
      primaryId,
      duplicateId,
    ]);

    // Merge warehouses/locations cleanly if both companies seeded WH-SHI
    const priWh = await client.query<{ id: number }>(
      `SELECT id FROM warehouses WHERE company_id = $1 AND code = 'WH-SHI' LIMIT 1`,
      [primaryId]
    );
    const dupWh = await client.query<{ id: number }>(
      `SELECT id FROM warehouses WHERE company_id = $1 AND code = 'WH-SHI' LIMIT 1`,
      [duplicateId]
    );
    if (priWh.rows[0] && dupWh.rows[0]) {
      const pWhId = priWh.rows[0].id;
      const dWhId = dupWh.rows[0].id;
      await client.query(`UPDATE stock_lots SET warehouse_id = $1 WHERE warehouse_id = $2`, [
        pWhId,
        dWhId,
      ]);
      await client.query(
        `UPDATE stock_lots sl
         SET location_id = pri_loc.id
         FROM warehouse_locations dup_loc
         JOIN warehouse_locations pri_loc
           ON pri_loc.warehouse_id = $1 AND pri_loc.code = dup_loc.code
         WHERE dup_loc.warehouse_id = $2 AND sl.location_id = dup_loc.id`,
        [pWhId, dWhId]
      );
      await client.query(
        `DELETE FROM warehouse_locations dup
         WHERE dup.warehouse_id = $2
           AND EXISTS (
             SELECT 1 FROM warehouse_locations pri
             WHERE pri.warehouse_id = $1 AND pri.code = dup.code
           )`,
        [pWhId, dWhId]
      );
      await client.query(
        `UPDATE warehouse_locations SET warehouse_id = $1, company_id = $3 WHERE warehouse_id = $2`,
        [pWhId, dWhId, primaryId]
      );
      await client.query(`DELETE FROM warehouses WHERE id = $1`, [dWhId]);
    }

    // Reassign all remaining company-scoped columns
    const fkUpdates: Array<[string, string]> = [
      ['user_sessions', 'active_company_id'],
      ['audit_logs', 'company_id'],
      ['partners', 'company_id'],
      ['partners', 'linked_company_id'],
      ['products', 'company_id'],
      ['products', 'owner_company_id'],
      ['warehouses', 'company_id'],
      ['warehouse_locations', 'company_id'],
      ['stock_lots', 'company_id'],
      ['stock_lots', 'physical_company_id'],
      ['stock_lots', 'owner_company_id'],
      ['stock_moves', 'company_id'],
      ['stock_moves', 'physical_company_id'],
      ['stock_moves', 'owner_company_id'],
      ['boms', 'company_id'],
      ['bom_lines', 'company_id'],
      ['workcenters', 'company_id'],
      ['bom_operations', 'company_id'],
      ['bom_byproducts', 'company_id'],
      ['bom_change_log', 'company_id'],
      ['stock_scraps', 'company_id'],
      ['mo_unbuilds', 'company_id'],
      ['reorder_rules', 'company_id'],
      ['sales_orders', 'company_id'],
      ['sales_orders', 'trading_company_id'],
      ['sales_order_lines', 'company_id'],
      ['sales_order_logs', 'company_id'],
      ['delivery_instructions', 'company_id'],
      ['delivery_instructions', 'trading_company_id'],
      ['internal_warehouse_dos', 'company_id'],
      ['internal_warehouse_dos', 'owner_company_id'],
      ['customer_delivery_orders', 'company_id'],
      ['manufacturing_orders', 'company_id'],
      ['manufacturing_orders', 'owner_company_id'],
      ['mo_material_moves', 'company_id'],
      ['mo_workorders', 'company_id'],
      ['component_picking_requests', 'company_id'],
      ['component_picking_requests', 'owner_company_id'],
      ['production_outputs', 'company_id'],
      ['fg_receipt_transfers', 'company_id'],
      ['fg_receipt_transfers', 'owner_company_id'],
      ['purchase_requests', 'company_id'],
      ['purchase_requests', 'trading_owner_id'],
      ['purchase_orders', 'company_id'],
      ['purchase_orders', 'created_by_company_id'],
      ['purchase_orders', 'buyer_company_id'],
      ['purchase_orders', 'owner_company_id'],
      ['purchase_orders', 'physical_company_id'],
      ['purchase_orders', 'intercompany_target_company_id'],
      ['purchase_order_lines', 'company_id'],
      ['client_material_receipts', 'company_id'],
      ['client_material_receipts', 'owner_company_id'],
      ['goods_receipts', 'company_id'],
      ['goods_receipts', 'owner_company_id'],
      ['qc_inspections', 'company_id'],
      ['qc_inspections', 'owner_company_id'],
      ['qc_sorting_records', 'company_id'],
      ['qc_sorting_records', 'owner_company_id'],
      ['reject_records', 'company_id'],
      ['reject_records', 'owner_company_id'],
      ['vendor_returns', 'company_id'],
      ['vendor_returns', 'buyer_company_id'],
      ['vendor_returns', 'owner_company_id'],
      ['chart_of_accounts', 'company_id'],
      ['journals', 'company_id'],
      ['tax_configurations', 'company_id'],
      ['fiscal_periods', 'company_id'],
      ['bank_accounts', 'company_id'],
      ['journal_entries', 'company_id'],
      ['journal_items', 'company_id'],
      ['invoices', 'company_id'],
      ['payments', 'company_id'],
      ['intercompany_transactions', 'source_company_id'],
      ['intercompany_transactions', 'target_company_id'],
      ['app_settings', 'company_id'],
      ['workspace_members', 'company_id'],
      ['external_integrations', 'company_id'],
    ];

    for (const [tbl, col] of fkUpdates) {
      await client.query(`UPDATE ${tbl} SET ${col} = $1 WHERE ${col} = $2`, [
        primaryId,
        duplicateId,
      ]);
    }

    await client.query(`DELETE FROM companies WHERE id = $1`, [duplicateId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function runEnsureMultiCompanyBaselineData(workspaceOwnerId: number): Promise<void> {
  const year = new Date().getFullYear();

  const fastCheck = await pool.query<{
    co_count: number;
    shi_count: number;
    uc_count: number;
    seq_count: number;
    wc_count: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM companies WHERE (workspace_owner_id = $1 OR workspace_owner_id IS NULL)) AS co_count,
       (SELECT COUNT(*)::int FROM companies WHERE (workspace_owner_id = $1 OR workspace_owner_id IS NULL) AND code = 'SHI') AS shi_count,
       (SELECT COUNT(*)::int FROM user_companies uc JOIN companies c ON c.id = uc.company_id WHERE (c.workspace_owner_id = $1 OR c.workspace_owner_id IS NULL) AND uc.user_id = $1) AS uc_count,
       (SELECT COUNT(*)::int FROM company_sequences cs JOIN companies c ON c.id = cs.company_id WHERE (c.workspace_owner_id = $1 OR c.workspace_owner_id IS NULL) AND cs.fiscal_year = $2) AS seq_count,
       (SELECT COUNT(*)::int FROM workcenters w JOIN companies c ON c.id = w.company_id WHERE c.company_role = 'manufacturer_maklon' AND (c.workspace_owner_id = $1 OR c.workspace_owner_id IS NULL)) AS wc_count`,
    [workspaceOwnerId, year]
  );
  const fc = fastCheck.rows[0];
  if (fc && fc.co_count >= 2 && fc.shi_count <= 1 && fc.uc_count >= 1 && fc.seq_count >= 20 && fc.wc_count >= 3) {
    return;
  }

  let existingCos = await pool.query<{
    id: number;
    code: string;
    company_role: string;
    legal_name: string;
  }>(
    `SELECT id, code, company_role, legal_name FROM companies WHERE workspace_owner_id = $1 OR workspace_owner_id IS NULL ORDER BY id ASC`,
    [workspaceOwnerId]
  );

  // Safely deduplicate accidental duplicate SHI rows (while preserving distinct Trading entities)
  const shiRows = existingCos.rows.filter(
    (c) => c.code === 'SHI' && c.company_role === 'manufacturer_maklon'
  );
  if (shiRows.length > 1) {
    const primaryShiId = shiRows[0].id;
    for (const dup of shiRows.slice(1)) {
      await mergeAndDeleteDuplicateCompany(primaryShiId, dup.id);
    }
    existingCos = await pool.query<{
      id: number;
      code: string;
      company_role: string;
      legal_name: string;
    }>(
      `SELECT id, code, company_role, legal_name FROM companies WHERE workspace_owner_id = $1 OR workspace_owner_id IS NULL ORDER BY id ASC`,
      [workspaceOwnerId]
    );
  }

  let shiId =
    existingCos.rows.find((c) => c.code === 'SHI')?.id ??
    existingCos.rows.find((c) => c.company_role === 'manufacturer_maklon')?.id ??
    null;
  let trdId =
    existingCos.rows.find((c) => c.code === 'TRD')?.id ??
    existingCos.rows.find((c) => c.company_role === 'trading')?.id ??
    null;

  if (!shiId) {
    const appSet = await pool.query<{
      company_phone: string | null;
      company_email: string | null;
      company_address: string | null;
      bpom_facility_code: string | null;
    }>(
      `SELECT company_phone, company_email, company_address, bpom_facility_code FROM app_settings WHERE user_id = $1 LIMIT 1`,
      [workspaceOwnerId]
    );
    const sRow = appSet.rows[0];
    const ins = await pool.query<{ id: number }>(
      `INSERT INTO companies (workspace_owner_id, code, legal_name, short_name, company_role, phone, email, address, bpom_facility_code, is_active)
       VALUES ($1, 'SHI', 'PT Sentra Herbal Internasional', 'PT SHI', 'manufacturer_maklon', $2, $3, $4, $5, true)
       RETURNING id`,
      [
        workspaceOwnerId,
        sRow?.company_phone ?? null,
        sRow?.company_email ?? null,
        sRow?.company_address ?? null,
        sRow?.bpom_facility_code ?? 'CPOBAB-ID-2026',
      ]
    );
    shiId = ins.rows[0].id;
  }

  if (!trdId) {
    // Do NOT assume/hardcode Trading legal name; use master placeholder editable by Admin from Pengaturan Perusahaan.
    const ins = await pool.query<{ id: number }>(
      `INSERT INTO companies (workspace_owner_id, code, legal_name, short_name, company_role, is_active)
       VALUES ($1, 'TRD', 'Trading Company (Lengkapi Nama Badan Hukum di Pengaturan)', 'Trading Company', 'trading', true)
       RETURNING id`,
      [workspaceOwnerId]
    );
    trdId = ins.rows[0].id;
  }

  // Ensure company_settings for SHI & TRD in parallel
  await Promise.all([
    pool.query(
      `INSERT INTO company_settings (company_id, accent_color, visible_apps_json)
       VALUES ($1, '#2E7D32', '["dashboard","sales","invoicing","expenses","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]')
       ON CONFLICT (company_id) DO NOTHING`,
      [shiId]
    ),
    pool.query(
      `INSERT INTO company_settings (company_id, accent_color, visible_apps_json)
       VALUES ($1, '#017E84', '["dashboard","sales","invoicing","expenses","purchase","inventory","contacts","settings"]')
       ON CONFLICT (company_id) DO NOTHING`,
      [trdId]
    ),
  ]);

  // Ensure WH-SHI physical warehouse & standard locations
  const whRes = await pool.query<{ id: number }>(
    `SELECT id FROM warehouses WHERE company_id = $1 AND code = 'WH-SHI' LIMIT 1`,
    [shiId]
  );
  let whId = whRes.rows[0]?.id ?? null;
  if (!whId) {
    const whIns = await pool.query<{ id: number }>(
      `INSERT INTO warehouses (company_id, code, name, is_active)
       VALUES ($1, 'WH-SHI', 'Gudang Fisik PT Sentra Herbal Internasional', true)
       RETURNING id`,
      [shiId]
    );
    whId = whIns.rows[0].id;
  }

  const locs = [
    ['WH-SHI/Quarantine', 'Gudang Karantina QC', 'quarantine'],
    ['WH-SHI/RM', 'Gudang Bahan Baku & Kemas', 'raw_material'],
    ['WH-SHI/Production', 'Area Produksi / WIP', 'production'],
    ['WH-SHI/FG', 'Gudang Barang Jadi (FG)', 'finished_goods'],
    ['WH-SHI/Reject', 'Gudang Reject / Karantina Retur', 'reject'],
  ] as const;

  const existingLocsRes = await pool.query<{ code: string }>(
    `SELECT code FROM warehouse_locations WHERE warehouse_id = $1`,
    [whId]
  );
  const existingLocCodes = new Set(existingLocsRes.rows.map((r) => r.code));
  const missingLocs = locs.filter(([code]) => !existingLocCodes.has(code));
  if (missingLocs.length > 0) {
    await Promise.all(
      missingLocs.map(([code, name, locType]) =>
        pool.query(
          `INSERT INTO warehouse_locations (warehouse_id, company_id, code, name, location_type, is_active)
           VALUES ($1, $2, $3, $4, $5, true)`,
          [whId, shiId, code, name, locType]
        )
      )
    );
  }

  // Ensure company_sequences for SHI & TRD in batched queries
  const shiTypes = ['SO', 'PR', 'PO', 'MO', 'PICK', 'DI', 'DO_INT', 'INV', 'BILL', 'PAY', 'JRN', 'FGT', 'QC', 'GR', 'SORT', 'REJ', 'RET'];
  const trdTypes = ['SO', 'PO', 'DO_CUST', 'INV', 'BILL', 'PAY', 'JRN'];

  const seqCompanyIds: number[] = [];
  const seqDocTypes: string[] = [];
  const seqPrefixes: string[] = [];
  for (const docType of shiTypes) {
    seqCompanyIds.push(shiId);
    seqDocTypes.push(docType);
    seqPrefixes.push(docType === 'DO_INT' ? 'SHI/DO-INT' : `SHI/${docType}`);
  }
  for (const docType of trdTypes) {
    seqCompanyIds.push(trdId);
    seqDocTypes.push(docType);
    seqPrefixes.push(docType === 'DO_CUST' ? 'TRD/DO' : `TRD/${docType}`);
  }

  await pool.query(
    `INSERT INTO company_sequences (company_id, doc_type, prefix, fiscal_year, next_number, padding)
     SELECT u.company_id, u.doc_type, u.prefix, $4, 1, 4
     FROM UNNEST($1::int[], $2::text[], $3::text[]) AS u(company_id, doc_type, prefix)
     WHERE NOT EXISTS (
       SELECT 1 FROM company_sequences cs
       WHERE cs.company_id = u.company_id
         AND cs.doc_type = u.doc_type
         AND cs.fiscal_year = $4
     )`,
    [seqCompanyIds, seqDocTypes, seqPrefixes, year]
  );

  // Ensure default 3 workcenters exist for PT SHI (manufacturer_maklon)
  await pool.query(
    `INSERT INTO workcenters (user_id, company_id, code, name, capacity_per_hour, cost_per_hour, working_state, standard, is_active)
     VALUES
       ($1, $2, 'WC-TIMBANG-01', 'Ruang Timbang & Ekstraksi Herbal', 4.00, 150000.00, 'normal', 'CPOBAB Ruang Kelas E', true),
       ($1, $2, 'WC-FILLING-02', 'Line Filling Kapsul, Cair & Kemas Primer', 7500.00, 250000.00, 'normal', 'CPOBAB / BPOM', true),
       ($1, $2, 'WC-QC-LAB', 'Laboratorium Quality Control & Stabilitas', 10.00, 120000.00, 'normal', 'Uji Mikrobiologi & Kadar Air', true)
     ON CONFLICT (company_id, code) DO NOTHING`,
    [workspaceOwnerId, shiId]
  );

  // Backfill legacy rows without company_id safely to SHI in parallel
  const companyTables = [
    'sales_orders',
    'manufacturing_orders',
    'mo_material_moves',
    'purchase_orders',
    'client_material_receipts',
    'invoices',
    'chart_of_accounts',
    'boms',
    'bom_lines',
    'workspace_members',
    'external_integrations',
    'app_settings',
  ];
  await Promise.all([
    ...companyTables.map((tbl) =>
      pool.query(`UPDATE ${tbl} SET company_id = $1 WHERE user_id = $2 AND company_id IS NULL`, [
        shiId,
        workspaceOwnerId,
      ])
    ),
    pool.query(
      `UPDATE stock_lots
       SET company_id = COALESCE(company_id, $1),
           physical_company_id = COALESCE(physical_company_id, $1),
           owner_company_id = COALESCE(owner_company_id, CASE WHEN warehouse_location = 'WH/Stock/Client-Consigned' THEN $2 ELSE $1 END),
           ownership_type = CASE WHEN warehouse_location = 'WH/Stock/Client-Consigned' THEN 'trading_owned' ELSE ownership_type END
       WHERE user_id = $3 AND (company_id IS NULL OR physical_company_id IS NULL)`,
      [shiId, trdId, workspaceOwnerId]
    ),
    pool.query(
      `UPDATE purchase_orders
       SET created_by_company_id = COALESCE(created_by_company_id, $1),
           buyer_company_id = COALESCE(buyer_company_id, company_id, $1),
           owner_company_id = COALESCE(owner_company_id, company_id, $1),
           physical_company_id = COALESCE(physical_company_id, $1)
       WHERE user_id = $2 AND (buyer_company_id IS NULL OR physical_company_id IS NULL)`,
      [shiId, workspaceOwnerId]
    ),
    pool.query(
      `INSERT INTO sales_order_lines (
         user_id, company_id, sales_order_id, line_order, line_type, product_id, bom_id,
         requires_manufacturing, description, uom, qty_ordered, unit_price, subtotal
       )
       SELECT
         so.user_id,
         COALESCE(so.company_id, $1),
         so.id,
         1,
         'product',
         so.product_id,
         so.bom_id,
         true,
         COALESCE(p.name, 'Produk Maklon'),
         COALESCE(p.uom, 'Unit'),
         so.qty_ordered,
         so.unit_price,
         so.total_amount
       FROM sales_orders so
       LEFT JOIN products p ON p.id = so.product_id
       WHERE so.user_id = $2
         AND NOT EXISTS (SELECT 1 FROM sales_order_lines sol WHERE sol.sales_order_id = so.id)`,
      [shiId, workspaceOwnerId]
    ),
    pool.query(
      `INSERT INTO purchase_order_lines (
         user_id, company_id, purchase_order_id, line_order, product_id,
         description, uom, qty_ordered, unit_cost, tax_rate, subtotal
       )
       SELECT
         po.user_id,
         COALESCE(po.buyer_company_id, po.company_id, $1),
         po.id,
         1,
         po.product_id,
         COALESCE(p.name, 'Item Pembelian / Maklon'),
         COALESCE(p.uom, 'Unit'),
         po.qty,
         po.unit_cost,
         0,
         po.total_cost
       FROM purchase_orders po
       LEFT JOIN products p ON p.id = po.product_id
       WHERE po.user_id = $2
         AND NOT EXISTS (SELECT 1 FROM purchase_order_lines pol WHERE pol.purchase_order_id = po.id)`,
      [shiId, workspaceOwnerId]
    ),
  ]);

  // Backfill user_companies for approved users in this workspace
  const usersRes = await pool.query<{
    id: number;
    role: string;
    department: string;
    approval_status: string;
    allowed_modules_json: string;
  }>(
    `SELECT id, role, department, approval_status, allowed_modules_json
     FROM users
     WHERE (id = $1 OR workspace_owner_id = $1 OR workspace_owner_id IS NULL)
       AND approval_status = 'approved'`,
    [workspaceOwnerId]
  );

  await Promise.all(
    usersRes.rows.flatMap((u) => {
      const isAdm = u.role === 'admin';
      const queries = [
        pool.query(
          `INSERT INTO user_companies (user_id, company_id, role, department, approval_level, allowed_modules_json, can_cross_company_finance, is_default, is_active)
           SELECT $1::int, $2::int, $3, $4, $5::int, $6, $7::boolean, true, true
           WHERE NOT EXISTS (
             SELECT 1 FROM user_companies uc WHERE uc.user_id = $1::int AND uc.company_id = $2::int
           )`,
          [
            u.id,
            shiId,
            u.role || 'staff',
            u.department || 'Operasional',
            isAdm ? 9 : 1,
            u.allowed_modules_json || '[]',
            isAdm,
          ]
        ),
      ];
      if (isAdm) {
        queries.push(
          pool.query(
            `INSERT INTO user_companies (user_id, company_id, role, department, approval_level, allowed_modules_json, can_cross_company_finance, is_default, is_active)
             SELECT $1::int, $2::int, 'admin', 'Administrator Multi-Company', 9, '["sales","invoicing","expenses","purchase","inventory","contacts","settings"]', true, false, true
             WHERE NOT EXISTS (
               SELECT 1 FROM user_companies uc WHERE uc.user_id = $1::int AND uc.company_id = $2::int
             )`,
            [u.id, trdId]
          )
        );
      }
      return queries;
    })
  );
}

const FAST_PROBE_TABLES = Array.from(
  new Set([
    ...REQUIRED_BASE_TABLES,
    ...REQUIRED_MULTI_COMPANY_TABLES,
    'material_returns',
    'material_return_lines',
    'goods_receipts',
    'goods_receipt_lines',
    'qc_sorting_records',
    'reject_records',
    'vendor_returns',
    'vendor_return_lines',
    'invoice_lines',
    'journals',
    'tax_configurations',
    'fiscal_periods',
    'bank_accounts',
    'journal_entries',
    'journal_items',
    'payments',
    'company_accounting_configs',
    'user_preferences',
    'workcenters',
    'bom_operations',
    'mo_workorders',
    'expense_categories',
    'expense_reports',
    'expenses',
    'expense_attachments',
    'expense_messages',
    'expense_report_messages',
    'repair_orders',
    'repair_order_lines',
    'repair_messages',
    'bom_chatter_items',
  ])
);

const REQUIRED_SENTINEL_COLUMN_COUNT = 21;
const STEP7_SENTINEL_COLUMN_COUNT = 4;

async function runFastSchemaProbe(): Promise<{
  allTablesPresent: boolean;
  allColumnsPresent: boolean;
  perfReady: boolean;
  step8PerfReady: boolean;
  userPrefsReady: boolean;
}> {
  const res = await pool.query<{
    table_count: number;
    col_count: number;
    step7_col_count: number;
    perf_ready: boolean;
    step8_perf_ready: boolean;
    user_prefs_ready: boolean;
    expense_attachments_private_ready: boolean;
    expense_reports_ready: boolean;
    repair_ready: boolean;
    products_archive_ready: boolean;
    boms_external_id_ready: boolean;
    bom_chatter_ready: boolean;
  }>(
    `SELECT
       (
         SELECT COUNT(*)::int FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relkind IN ('r', 'p')
           AND c.relname = ANY($1::text[])
       ) AS table_count,
       (
         SELECT COUNT(*)::int FROM pg_attribute a
         JOIN pg_class c ON c.oid = a.attrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relkind IN ('r', 'p')
           AND a.attnum > 0
           AND NOT a.attisdropped
           AND (
             (c.relname = 'users' AND a.attname IN ('password_hash', 'approval_status')) OR
             (c.relname = 'sales_orders' AND a.attname IN ('company_id', 'trading_po_ref', 'so_scope', 'planning_status')) OR
             (c.relname = 'purchase_orders' AND a.attname IN ('source_sales_order_id', 'vendor_ref', 'delivery_location_code', 'shipping_address')) OR
             (c.relname = 'chart_of_accounts' AND a.attname = 'company_id') OR
             (c.relname = 'boms' AND a.attname IN ('version_status', 'is_active')) OR
             (c.relname = 'manufacturing_orders' AND a.attname IN ('bom_version_snapshot', 'waste_qty', 'auto_created_from_so')) OR
             (c.relname = 'purchase_requests' AND a.attname IN ('buyer_company_id', 'physical_company_id')) OR
             (c.relname = 'invoices' AND a.attname IN ('buyer_company_id', 'posted_at')) OR
             (c.relname = 'internal_warehouse_dos' AND a.attname = 'trading_sales_order_id')
           )
       ) AS col_count,
       (
         SELECT COUNT(*)::int FROM pg_attribute a
         JOIN pg_class c ON c.oid = a.attrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relkind IN ('r', 'p')
           AND a.attnum > 0
           AND NOT a.attisdropped
           AND (
             (c.relname = 'invoices' AND a.attname IN ('amount_paid', 'residual_amount')) OR
             (c.relname = 'journal_entries' AND a.attname = 'total_debit') OR
             (c.relname = 'payments' AND a.attname = 'payment_method')
           )
       ) AS step7_col_count,
       (to_regclass('public.idx_perf_stock_lots_company_scope') IS NOT NULL) AS perf_ready,
       (to_regclass('public.idx_step8_journal_entries_co_state_date') IS NOT NULL) AS step8_perf_ready,
       (
         to_regclass('public.user_preferences') IS NOT NULL AND
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'user_preferences'
             AND a.attname = 'language' AND a.attnum > 0 AND NOT a.attisdropped
         ) AND
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'user_preferences'
             AND a.attname = 'number_format' AND a.attnum > 0 AND NOT a.attisdropped
         ) AND
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'user_preferences'
             AND a.attname = 'date_format' AND a.attnum > 0 AND NOT a.attisdropped
         )
       ) AS user_prefs_ready,
       NOT EXISTS (
         SELECT 1 FROM pg_attribute a
         JOIN pg_class c ON c.oid = a.attrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = 'expense_attachments'
           AND a.attname = 'public_url' AND a.attnum > 0 AND NOT a.attisdropped
           AND a.attnotnull = true
       ) AS expense_attachments_private_ready,
       (
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'payments'
             AND a.attname = 'expense_report_id' AND a.attnum > 0 AND NOT a.attisdropped
         ) AND
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'tax_configurations'
             AND a.attname = 'price_include' AND a.attnum > 0 AND NOT a.attisdropped
         ) AND
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'expenses'
             AND a.attname = 'report_id' AND a.attnum > 0 AND NOT a.attisdropped
         )
       ) AS expense_reports_ready,
       (
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'products'
             AND a.attname = 'creates_repair_order' AND a.attnum > 0 AND NOT a.attisdropped
         ) AND
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'company_settings'
             AND a.attname = 'repair_require_qc' AND a.attnum > 0 AND NOT a.attisdropped
         )
       ) AS repair_ready,
       (
         to_regclass('public.idx_products_sku_lower_pat') IS NOT NULL AND
         EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'sales_order_lines'
             AND column_name = 'tax_rate' AND data_type = 'numeric'
         ) AND
         EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'invoice_lines'
             AND column_name = 'tax_rate' AND data_type = 'numeric'
         ) AND
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'products'
             AND a.attname = 'is_active' AND a.attnum > 0 AND NOT a.attisdropped
         )
       ) AS products_archive_ready,
       (
         to_regclass('public.idx_boms_external_uq') IS NOT NULL AND
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'boms'
             AND a.attname = 'external_source' AND a.attnum > 0 AND NOT a.attisdropped
         ) AND
         EXISTS (
           SELECT 1 FROM pg_attribute a
           JOIN pg_class c ON c.oid = a.attrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relname = 'boms'
             AND a.attname = 'external_id' AND a.attnum > 0 AND NOT a.attisdropped
         )
       ) AS boms_external_id_ready,
       (
         to_regclass('public.bom_chatter_items') IS NOT NULL AND
         to_regclass('public.idx_bom_chatter_company_bom_created') IS NOT NULL
       ) AS bom_chatter_ready`,
    [FAST_PROBE_TABLES]
  );
  const row = res.rows[0];
  return {
    allTablesPresent: (row?.table_count ?? 0) === FAST_PROBE_TABLES.length,
    allColumnsPresent:
      (row?.col_count ?? 0) === REQUIRED_SENTINEL_COLUMN_COUNT &&
      (row?.step7_col_count ?? 0) === STEP7_SENTINEL_COLUMN_COUNT &&
      Boolean(row?.expense_attachments_private_ready) &&
      Boolean(row?.expense_reports_ready) &&
      Boolean(row?.repair_ready) &&
      Boolean(row?.products_archive_ready) &&
      Boolean(row?.boms_external_id_ready) &&
      Boolean(row?.bom_chatter_ready),
    perfReady: Boolean(row?.perf_ready),
    step8PerfReady: Boolean(row?.step8_perf_ready),
    userPrefsReady: Boolean(row?.user_prefs_ready),
  };
}

async function runFullDatabaseBootstrap(): Promise<void> {
  const [tblRes, allColsRes] = await Promise.all([
    pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
    ),
    pool.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name IN ('users', 'user_companies', 'sales_orders', 'purchase_orders', 'chart_of_accounts', 'boms', 'manufacturing_orders', 'purchase_requests', 'invoices', 'internal_warehouse_dos', 'journal_entries', 'payments')`
    ),
  ]);

  const existing = new Set(tblRes.rows.map((r) => r.table_name));
  const hasMissing = REQUIRED_BASE_TABLES.some((t) => !existing.has(t));
  if (hasMissing) {
    await pool.query(BASE_SCHEMA_DDL);
  }

  const colMap = new Map<string, Set<string>>();
  for (const row of allColsRes.rows) {
    let s = colMap.get(row.table_name);
    if (!s) {
      s = new Set<string>();
      colMap.set(row.table_name, s);
    }
    s.add(row.column_name);
  }

  const userCols = colMap.get('users') ?? new Set<string>();
  if (!userCols.has('password_hash')) {
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT`);
  }
  if (!userCols.has('approval_status')) {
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
        `UPDATE users SET role = 'admin', department = 'Administrator', approval_status = 'approved', allowed_modules_json = '["sales","invoicing","expenses","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]', workspace_owner_id = NULL WHERE id = $1`,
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

  await applyMultiCompanyMigrationSqlIfNeeded(
    existing,
    colMap.get('sales_orders') ?? new Set<string>(),
    colMap.get('purchase_orders') ?? new Set<string>(),
    colMap.get('chart_of_accounts') ?? new Set<string>(),
    colMap.get('boms') ?? new Set<string>(),
    colMap.get('manufacturing_orders') ?? new Set<string>(),
    colMap.get('purchase_requests') ?? new Set<string>(),
    colMap.get('invoices') ?? new Set<string>(),
    colMap.get('internal_warehouse_dos') ?? new Set<string>(),
    colMap.get('journal_entries') ?? new Set<string>(),
    colMap.get('payments') ?? new Set<string>(),
    colMap.get('user_companies') ?? new Set<string>()
  );
  if (multiCompanyReady && rootAdminId !== null) {
    await ensureMultiCompanyBaselineData(rootAdminId);
  }
  if (multiCompanyReady) {
    await applyPerfIndexesIfNeeded();
    await applyStep8ReportingIndexesIfNeeded();
  }
  await applyUserPreferencesTableIfNeeded();
}

export async function ensureDatabaseTables(options?: { full?: boolean }): Promise<void> {
  if (schemaReady && !options?.full) return;
  if (options?.full) {
    await runFullDatabaseBootstrap();
    schemaReady = true;
    return;
  }
  if (!schemaPromise) {
    schemaPromise = (async () => {
      try {
        const probe = await runFastSchemaProbe();
        if (probe.allTablesPresent && probe.allColumnsPresent) {
          multiCompanyReady = true;
          multiCompanySchemaMessage = null;
          schemaReady = true;
          if (!probe.perfReady) {
            void applyPerfIndexesIfNeeded().catch(() => {});
          }
          if (!probe.step8PerfReady) {
            void applyStep8ReportingIndexesIfNeeded().catch(() => {});
          }
          if (!probe.userPrefsReady) {
            await applyUserPreferencesTableIfNeeded();
          }
          return;
        }
      } catch {
        // Fall through to full bootstrap if pg_catalog probe cannot run
      }

      await runFullDatabaseBootstrap();
      schemaReady = true;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}
