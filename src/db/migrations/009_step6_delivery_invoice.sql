-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - STEP 6: DELIVERY & INVOICE (MINIMAL ADDITIVE)
-- Idempotent & non-destructive migration (preserves 100% historical rows).
-- Run as Supabase PostgreSQL table owner after 001..008.
-- ============================================================================

BEGIN;

-- 1. Ensure Step 6 sequences exist for SHI (DI, DO_INT, INV) & Trading (DO_CUST, INV)
INSERT INTO company_sequences (company_id, doc_type, prefix, fiscal_year, next_number, padding)
SELECT c.id, seq.doc_type, 'SHI/' || seq.prefix_code, EXTRACT(YEAR FROM CURRENT_DATE)::int, 1, 4
FROM companies c
CROSS JOIN (
  VALUES ('DI', 'DI'), ('DO_INT', 'DO-INT'), ('INV', 'INV')
) AS seq(doc_type, prefix_code)
WHERE c.company_role = 'manufacturer_maklon'
  AND NOT EXISTS (
    SELECT 1 FROM company_sequences cs
    WHERE cs.company_id = c.id
      AND cs.doc_type = seq.doc_type
      AND cs.fiscal_year = EXTRACT(YEAR FROM CURRENT_DATE)::int
  );

INSERT INTO company_sequences (company_id, doc_type, prefix, fiscal_year, next_number, padding)
SELECT c.id, seq.doc_type, 'TRD/' || seq.prefix_code, EXTRACT(YEAR FROM CURRENT_DATE)::int, 1, 4
FROM companies c
CROSS JOIN (
  VALUES ('DO_CUST', 'DO'), ('INV', 'INV')
) AS seq(doc_type, prefix_code)
WHERE c.company_role = 'trading'
  AND NOT EXISTS (
    SELECT 1 FROM company_sequences cs
    WHERE cs.company_id = c.id
      AND cs.doc_type = seq.doc_type
      AND cs.fiscal_year = EXTRACT(YEAR FROM CURRENT_DATE)::int
  );

-- 2. Additive link columns on delivery_instructions & internal_warehouse_dos
ALTER TABLE delivery_instructions
  ADD COLUMN IF NOT EXISTS trading_sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL;

ALTER TABLE internal_warehouse_dos
  ADD COLUMN IF NOT EXISTS trading_sales_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL;

ALTER TABLE internal_warehouse_dos
  ADD COLUMN IF NOT EXISTS intercompany_tx_id INTEGER REFERENCES intercompany_transactions(id) ON DELETE SET NULL;

ALTER TABLE internal_warehouse_do_lines
  ADD COLUMN IF NOT EXISTS expiry_date TEXT;

ALTER TABLE internal_warehouse_do_lines
  ADD COLUMN IF NOT EXISTS warehouse_location TEXT;

-- 3. Additive invoice columns & invoice_lines for multi-line / partial DO invoicing
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS posted_at TIMESTAMP;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS payment_term TEXT;

CREATE TABLE IF NOT EXISTS invoice_lines (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  line_order INTEGER NOT NULL DEFAULT 1,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  so_line_id INTEGER REFERENCES sales_order_lines(id) ON DELETE SET NULL,
  po_line_id INTEGER REFERENCES purchase_order_lines(id) ON DELETE SET NULL,
  internal_do_line_id INTEGER REFERENCES internal_warehouse_do_lines(id) ON DELETE SET NULL,
  customer_do_line_id INTEGER REFERENCES customer_delivery_order_lines(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  uom TEXT NOT NULL DEFAULT 'Unit',
  qty NUMERIC(12, 2) NOT NULL DEFAULT '0',
  unit_price INTEGER NOT NULL DEFAULT 0,
  tax_rate INTEGER NOT NULL DEFAULT 0,
  tax_amount INTEGER NOT NULL DEFAULT 0,
  subtotal INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 4. Guard constraints & indexes (anti double-Surat Jalan & query optimization)
CREATE UNIQUE INDEX IF NOT EXISTS uniq_customer_do_per_internal_do
  ON customer_delivery_orders (internal_warehouse_do_id)
  WHERE tracking_status <> 'cancelled';

CREATE INDEX IF NOT EXISTS idx_step6_di_company_status
  ON delivery_instructions (company_id, status, sales_order_id);

CREATE INDEX IF NOT EXISTS idx_step6_internal_do_scope
  ON internal_warehouse_dos (company_id, owner_company_id, status, trading_sales_order_id);

CREATE INDEX IF NOT EXISTS idx_step6_customer_do_so
  ON customer_delivery_orders (company_id, trading_sales_order_id, tracking_status);

CREATE INDEX IF NOT EXISTS idx_step6_invoices_do_scope
  ON invoices (company_id, invoice_scope, sales_order_id, internal_warehouse_do_id, customer_do_id);

CREATE INDEX IF NOT EXISTS idx_step6_invoice_lines_inv
  ON invoice_lines (invoice_id, line_order, id);

CREATE INDEX IF NOT EXISTS idx_step6_invoice_lines_refs
  ON invoice_lines (so_line_id, internal_do_line_id, customer_do_line_id);

-- 5. RLS Policies for invoice_lines & delivery_instructions hardening
-- Keep trg_customer_do_no_stock_deduction & rls_invoices_company strictly intact!
ALTER TABLE invoice_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_invoice_lines_company ON invoice_lines;
CREATE POLICY rls_invoice_lines_company ON invoice_lines
  USING (company_id = app_active_company_id() AND app_user_has_company_access(company_id))
  WITH CHECK (company_id = app_active_company_id() AND app_user_has_company_access(company_id));

DROP POLICY IF EXISTS rls_di_write ON delivery_instructions;
CREATE POLICY rls_di_write ON delivery_instructions FOR ALL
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

DROP POLICY IF EXISTS rls_di_lines_write ON delivery_instruction_lines;
CREATE POLICY rls_di_lines_write ON delivery_instruction_lines FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM delivery_instructions di
      WHERE di.id = delivery_instruction_lines.delivery_instruction_id
        AND di.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(di.company_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM delivery_instructions di
      WHERE di.id = delivery_instruction_lines.delivery_instruction_id
        AND di.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(di.company_id)
    )
  );

COMMIT;
