-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - REPAIR ODOO PARITY (029)
-- Aligns Repair module schema with Odoo repair.order (e.g. RO/2026/00017):
--   1. pricelists: minimal per-company pricelist master (no discount engine)
--   2. repair_orders: description, delivery_address, invoice_address,
--      warranty_expiry_date (keeping legacy under_warranty boolean fallback),
--      invoice_method ('none' | 'before_repair' | 'after_repair'),
--      pricelist_id, quotation_notes, amount_untaxed/amount_tax/amount_total
--   3. State backfill (idempotent): 'draft' -> 'quotation', adds
--      'to_be_invoiced', updates default state & CHECK constraint
--   4. repair_order_lines: description, tax_id, tax_rate, tax_price_include,
--      price_subtotal, price_tax, price_total (+ idempotent backfill)
--   5. repair_order_operations: separate service/labor lines table
--   6. sales_orders / sales_order_lines: source_repair_* links so SO delivery
--      and invoice status calculation stays safe for regular physical SOs
--   7. products.default_sales_tax_id (nullable FK to tax_configurations)
--   8. Seed company_sequences doc_type='RO', prefix='RO', padding=5
--      (preserves existing 'REP' sequences and repair numbers untouched)
--   9. external_source + external_id partial unique indexes & per-company RLS
--      on all new tables (pricelists, repair_order_operations)
-- ============================================================================

BEGIN;

-- 1. Minimal Pricelists master table (Option B — no discount engine)
CREATE TABLE IF NOT EXISTS pricelists (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'IDR',
  is_active BOOLEAN NOT NULL DEFAULT true,
  external_source TEXT,
  external_id TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pricelists_company_name_uq
  ON pricelists (company_id, LOWER(name));

CREATE UNIQUE INDEX IF NOT EXISTS idx_pricelists_external_uq
  ON pricelists (company_id, external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pricelists_company_active
  ON pricelists (company_id, is_active);

-- 2. Optional default sales tax FK on products (nullable -> 0% / manual pick)
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS default_sales_tax_id INTEGER REFERENCES tax_configurations(id) ON DELETE SET NULL;

-- 3. New columns on repair_orders (preserving legacy under_warranty boolean)
ALTER TABLE repair_orders
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS delivery_address TEXT,
  ADD COLUMN IF NOT EXISTS invoice_address TEXT,
  ADD COLUMN IF NOT EXISTS warranty_expiry_date TEXT,
  ADD COLUMN IF NOT EXISTS invoice_method TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS pricelist_id INTEGER REFERENCES pricelists(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS quotation_notes TEXT,
  ADD COLUMN IF NOT EXISTS amount_untaxed NUMERIC(16, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS amount_tax NUMERIC(16, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS amount_total NUMERIC(16, 2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_orders_invoice_method'
  ) THEN
    ALTER TABLE repair_orders
      ADD CONSTRAINT chk_repair_orders_invoice_method
      CHECK (invoice_method IN ('none', 'before_repair', 'after_repair'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_repair_orders_pricelist
  ON repair_orders (company_id, pricelist_id)
  WHERE pricelist_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_repair_orders_quotation_so
  ON repair_orders (company_id, quotation_so_id)
  WHERE quotation_so_id IS NOT NULL;

-- 4. Idempotent state backfill: 'draft' -> 'quotation' + add 'to_be_invoiced'
DO $$
DECLARE
  v_def TEXT;
BEGIN
  SELECT pg_get_constraintdef(oid)
  INTO v_def
  FROM pg_constraint
  WHERE conname = 'chk_repair_orders_state'
    AND conrelid = 'repair_orders'::regclass;

  IF v_def IS NOT NULL AND (v_def LIKE '%''draft''%' OR v_def NOT LIKE '%''to_be_invoiced''%' OR v_def NOT LIKE '%''quotation''%') THEN
    ALTER TABLE repair_orders DROP CONSTRAINT chk_repair_orders_state;
  END IF;

  UPDATE repair_orders
  SET state = 'quotation'
  WHERE state = 'draft';

  ALTER TABLE repair_orders
    ALTER COLUMN state SET DEFAULT 'quotation';

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_repair_orders_state'
      AND conrelid = 'repair_orders'::regclass
  ) THEN
    ALTER TABLE repair_orders
      ADD CONSTRAINT chk_repair_orders_state
      CHECK (state IN ('quotation', 'confirmed', 'under_repair', 'to_be_invoiced', 'done', 'cancel'));
  END IF;
END $$;

-- 5. New columns on repair_order_lines (Parts tab: description, taxes, totals)
ALTER TABLE repair_order_lines
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS tax_id INTEGER REFERENCES tax_configurations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_price_include BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS price_subtotal NUMERIC(16, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_tax NUMERIC(16, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_total NUMERIC(16, 2) NOT NULL DEFAULT 0;

-- Idempotent backfill of line subtotals for legacy billable 'add' lines
UPDATE repair_order_lines rol
SET
  price_subtotal = ROUND(rol.qty_demand * rol.unit_price, 2),
  price_tax = 0,
  price_total = ROUND(rol.qty_demand * rol.unit_price, 2)
FROM repair_orders ro
WHERE rol.repair_order_id = ro.id
  AND rol.line_type = 'add'
  AND ro.under_warranty = false
  AND rol.unit_price > 0
  AND rol.price_subtotal = 0
  AND rol.price_tax = 0
  AND rol.price_total = 0;

-- Idempotent backfill of header totals for legacy non-warranty ROs
UPDATE repair_orders ro
SET
  amount_untaxed = totals.sum_untaxed,
  amount_tax = totals.sum_tax,
  amount_total = totals.sum_total
FROM (
  SELECT
    repair_order_id,
    COALESCE(SUM(price_subtotal), 0) AS sum_untaxed,
    COALESCE(SUM(price_tax), 0) AS sum_tax,
    COALESCE(SUM(price_total), 0) AS sum_total
  FROM repair_order_lines
  WHERE line_type = 'add'
  GROUP BY repair_order_id
) totals
WHERE ro.id = totals.repair_order_id
  AND ro.under_warranty = false
  AND ro.amount_untaxed = 0
  AND ro.amount_tax = 0
  AND ro.amount_total = 0
  AND totals.sum_total > 0;

-- 6. New table: repair_order_operations (service/labor tab, separate from stock)
CREATE TABLE IF NOT EXISTS repair_order_operations (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  repair_order_id INTEGER NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  description TEXT,
  qty NUMERIC(12, 3) NOT NULL DEFAULT 1.000,
  uom TEXT NOT NULL DEFAULT 'Unit',
  unit_price NUMERIC(16, 2) NOT NULL DEFAULT 0,
  tax_id INTEGER REFERENCES tax_configurations(id) ON DELETE SET NULL,
  tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  tax_price_include BOOLEAN NOT NULL DEFAULT false,
  price_subtotal NUMERIC(16, 2) NOT NULL DEFAULT 0,
  price_tax NUMERIC(16, 2) NOT NULL DEFAULT 0,
  price_total NUMERIC(16, 2) NOT NULL DEFAULT 0,
  external_source TEXT,
  external_id TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_order_operations_qty'
  ) THEN
    ALTER TABLE repair_order_operations
      ADD CONSTRAINT chk_repair_order_operations_qty
      CHECK (qty > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_repair_order_operations_unit_price'
  ) THEN
    ALTER TABLE repair_order_operations
      ADD CONSTRAINT chk_repair_order_operations_unit_price
      CHECK (unit_price >= 0);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_repair_order_operations_external_uq
  ON repair_order_operations (company_id, external_source, external_id)
  WHERE external_source IS NOT NULL AND external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_repair_order_operations_order
  ON repair_order_operations (repair_order_id);

CREATE INDEX IF NOT EXISTS idx_repair_order_operations_company
  ON repair_order_operations (company_id);

-- 7. Link Sales Orders & SO Lines back to originating Repair Order
ALTER TABLE sales_orders
  ADD COLUMN IF NOT EXISTS source_repair_order_id INTEGER REFERENCES repair_orders(id) ON DELETE SET NULL;

ALTER TABLE sales_order_lines
  ADD COLUMN IF NOT EXISTS source_repair_order_id INTEGER REFERENCES repair_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_repair_line_id INTEGER REFERENCES repair_order_lines(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_repair_operation_id INTEGER REFERENCES repair_order_operations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sales_orders_source_repair
  ON sales_orders (company_id, source_repair_order_id)
  WHERE source_repair_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sales_order_lines_source_repair
  ON sales_order_lines (company_id, source_repair_order_id)
  WHERE source_repair_order_id IS NOT NULL;

-- Idempotent backfill of source_repair_order_id for existing RO quotations
UPDATE sales_orders so
SET source_repair_order_id = ro.id
FROM repair_orders ro
WHERE ro.quotation_so_id = so.id
  AND so.source_repair_order_id IS NULL;

UPDATE sales_order_lines sol
SET source_repair_order_id = ro.id
FROM repair_orders ro
WHERE ro.quotation_so_id = sol.sales_order_id
  AND sol.source_repair_order_id IS NULL;

-- 8. Seed RO sequence (RO/YYYY/NNNNN, no company prefix, padding 5)
--    Existing 'REP' sequences and repair_orders.repair_number remain untouched.
INSERT INTO company_sequences (company_id, doc_type, prefix, fiscal_year, next_number, padding)
SELECT
  c.id,
  'RO',
  'RO',
  EXTRACT(YEAR FROM CURRENT_DATE)::int,
  1,
  5
FROM companies c
WHERE NOT EXISTS (
  SELECT 1
  FROM company_sequences cs
  WHERE cs.company_id = c.id
    AND cs.doc_type = 'RO'
    AND cs.fiscal_year = EXTRACT(YEAR FROM CURRENT_DATE)::int
);

-- 9. Per-Company Row Level Security for new tables (same pattern as 028_repair.sql)
ALTER TABLE pricelists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_pricelists_select ON pricelists;
CREATE POLICY rls_pricelists_select ON pricelists FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_pricelists_insert ON pricelists;
CREATE POLICY rls_pricelists_insert ON pricelists FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_pricelists_update ON pricelists;
CREATE POLICY rls_pricelists_update ON pricelists FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_pricelists_delete ON pricelists;
CREATE POLICY rls_pricelists_delete ON pricelists FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

ALTER TABLE repair_order_operations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_repair_order_operations_select ON repair_order_operations;
CREATE POLICY rls_repair_order_operations_select ON repair_order_operations FOR SELECT
  USING (company_id = ANY(app_selected_company_ids()));

DROP POLICY IF EXISTS rls_repair_order_operations_insert ON repair_order_operations;
CREATE POLICY rls_repair_order_operations_insert ON repair_order_operations FOR INSERT
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_repair_order_operations_update ON repair_order_operations;
CREATE POLICY rls_repair_order_operations_update ON repair_order_operations FOR UPDATE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

DROP POLICY IF EXISTS rls_repair_order_operations_delete ON repair_order_operations;
CREATE POLICY rls_repair_order_operations_delete ON repair_order_operations FOR DELETE
  USING (
    app_user_has_company_access(app_active_company_id())
    AND company_id = app_active_company_id()
  );

COMMIT;
