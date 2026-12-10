-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - STEP 5: GOODS RECEIPT, QC INCOMING, REJECT & VENDOR RETURN
-- Idempotent & non-destructive migration (preserves 100% historical rows).
-- Run as Supabase PostgreSQL table owner after 001..006.
-- ============================================================================

BEGIN;

-- 1. SEED WH-SHI/Reject LOCATION & STEP 5 SEQUENCES
INSERT INTO warehouse_locations (warehouse_id, company_id, code, name, location_type, is_active)
SELECT w.id, w.company_id, 'WH-SHI/Reject', 'Gudang Reject / Karantina Retur', 'reject', true
FROM warehouses w
JOIN companies c ON c.id = w.company_id
WHERE c.company_role = 'manufacturer_maklon'
  AND w.code = 'WH-SHI'
  AND NOT EXISTS (
    SELECT 1 FROM warehouse_locations wl
    WHERE wl.warehouse_id = w.id AND wl.code = 'WH-SHI/Reject'
  );

INSERT INTO company_sequences (company_id, doc_type, prefix, fiscal_year, next_number, padding)
SELECT c.id, seq.doc_type, 'SHI/' || seq.doc_type, EXTRACT(YEAR FROM CURRENT_DATE)::int, 1, 4
FROM companies c
CROSS JOIN (VALUES ('GR'), ('QC'), ('SORT'), ('REJ'), ('RET')) AS seq(doc_type)
WHERE c.company_role = 'manufacturer_maklon'
  AND NOT EXISTS (
    SELECT 1 FROM company_sequences cs
    WHERE cs.company_id = c.id
      AND cs.doc_type = seq.doc_type
      AND cs.fiscal_year = EXTRACT(YEAR FROM CURRENT_DATE)::int
  );

-- 2. STOCK LOTS TRACEABILITY COLUMNS (NON-DESTRUCTIVE)
ALTER TABLE stock_lots
  ADD COLUMN IF NOT EXISTS source_gr_id INTEGER;

ALTER TABLE stock_lots
  ADD COLUMN IF NOT EXISTS reject_source TEXT; -- 'incoming' | 'production' | 'internal'

-- 3. GOODS RECEIPTS & LINES (PHYSICAL WAREHOUSE RECEIPT INTO QUARANTINE)
CREATE TABLE IF NOT EXISTS goods_receipts (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  supplier_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  gr_number TEXT NOT NULL,
  vendor_delivery_note TEXT,
  received_date TEXT NOT NULL,
  warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL,
  location_code TEXT NOT NULL DEFAULT 'WH-SHI/Quarantine',
  status TEXT NOT NULL DEFAULT 'quarantined', -- 'draft' | 'quarantined' | 'qc_pending' | 'qc_in_progress' | 'completed' | 'rejected'
  received_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS goods_receipt_lines (
  id SERIAL PRIMARY KEY,
  goods_receipt_id INTEGER NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  po_line_id INTEGER REFERENCES purchase_order_lines(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  lot_number TEXT NOT NULL,
  expiry_date TEXT,
  qty_ordered_ref NUMERIC(12, 3) NOT NULL DEFAULT '0',
  qty_received NUMERIC(12, 3) NOT NULL,
  uom TEXT NOT NULL DEFAULT 'Unit',
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_gr_po_status
  ON goods_receipts (po_id, status);

CREATE INDEX IF NOT EXISTS idx_gr_lines_gr_id
  ON goods_receipt_lines (goods_receipt_id);

-- 4. QC INSPECTIONS EXTENSION (MULTI-DECISION + LOCKING + WAREHOUSE VALIDATION LINK)
ALTER TABLE qc_inspections
  ADD COLUMN IF NOT EXISTS owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE qc_inspections
  ADD COLUMN IF NOT EXISTS gr_id INTEGER REFERENCES goods_receipts(id) ON DELETE SET NULL;

ALTER TABLE qc_inspections
  ADD COLUMN IF NOT EXISTS gr_line_id INTEGER REFERENCES goods_receipt_lines(id) ON DELETE SET NULL;

ALTER TABLE qc_inspections
  ADD COLUMN IF NOT EXISTS workflow_status TEXT NOT NULL DEFAULT 'pending';

ALTER TABLE qc_inspections
  ADD COLUMN IF NOT EXISTS decision_locked BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE qc_inspections
  ADD COLUMN IF NOT EXISTS conditional_notes TEXT;

ALTER TABLE qc_inspections
  ADD COLUMN IF NOT EXISTS stock_validated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE qc_inspections
  ADD COLUMN IF NOT EXISTS stock_validated_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_qc_inspections_gr_stage
  ON qc_inspections (gr_id, qc_stage, workflow_status);

-- 5. QC SORTING RECORDS (CONDITIONAL SORT: QC REQUEST -> WAREHOUSE SORT OK/NG -> QC CONFIRM)
CREATE TABLE IF NOT EXISTS qc_sorting_records (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  sort_number TEXT NOT NULL,
  qc_inspection_id INTEGER NOT NULL REFERENCES qc_inspections(id) ON DELETE CASCADE,
  gr_id INTEGER REFERENCES goods_receipts(id) ON DELETE SET NULL,
  gr_line_id INTEGER REFERENCES goods_receipt_lines(id) ON DELETE SET NULL,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty_to_sort NUMERIC(12, 3) NOT NULL,
  qty_ok NUMERIC(12, 3) NOT NULL DEFAULT '0',
  qty_ng NUMERIC(12, 3) NOT NULL DEFAULT '0',
  status TEXT NOT NULL DEFAULT 'requested', -- 'requested' | 'sorted_by_warehouse' | 'qc_confirmed'
  sorted_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  sorted_at TIMESTAMP,
  confirmed_by_qc_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qc_sorting_qc
  ON qc_sorting_records (qc_inspection_id, status);

-- 6. REJECT RECORDS (INCOMING / PRODUCTION / INTERNAL CLASSIFICATION)
CREATE TABLE IF NOT EXISTS reject_records (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  reject_number TEXT NOT NULL,
  reject_source TEXT NOT NULL DEFAULT 'incoming', -- 'incoming' | 'production' | 'internal'
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  gr_id INTEGER REFERENCES goods_receipts(id) ON DELETE SET NULL,
  gr_line_id INTEGER REFERENCES goods_receipt_lines(id) ON DELETE SET NULL,
  qc_inspection_id INTEGER REFERENCES qc_inspections(id) ON DELETE SET NULL,
  mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL,
  supplier_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
  location_code TEXT NOT NULL DEFAULT 'WH-SHI/Reject',
  qty_rejected NUMERIC(12, 3) NOT NULL,
  qty_returned NUMERIC(12, 3) NOT NULL DEFAULT '0',
  qty_remaining NUMERIC(12, 3) NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'open_for_return', -- 'quarantined_reject' | 'open_for_return' | 'partially_returned' | 'returned_to_vendor' | 'scrapped'
  validated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reject_records_source_status
  ON reject_records (company_id, owner_company_id, reject_source, status);

-- 7. VENDOR RETURNS & LINES (PURCHASING COORDINATION + PARTIAL WAREHOUSE PICKUP)
CREATE TABLE IF NOT EXISTS vendor_returns (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE, -- SHI physical location
  buyer_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL, -- Trading legal buyer
  owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL, -- Trading owner
  return_number TEXT NOT NULL,
  po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  gr_id INTEGER REFERENCES goods_receipts(id) ON DELETE SET NULL,
  supplier_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'waiting_purchasing', -- 'waiting_purchasing' | 'contacted' | 'waiting_pickup' | 'partially_returned' | 'completed' | 'cancelled'
  vendor_contact_notes TEXT,
  pickup_scheduled_date TEXT,
  handled_by_purchasing_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_return_lines (
  id SERIAL PRIMARY KEY,
  vendor_return_id INTEGER NOT NULL REFERENCES vendor_returns(id) ON DELETE CASCADE,
  reject_record_id INTEGER NOT NULL REFERENCES reject_records(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  qty_rejected_ref NUMERIC(12, 3) NOT NULL,
  qty_planned_return NUMERIC(12, 3) NOT NULL,
  qty_picked_up NUMERIC(12, 3) NOT NULL DEFAULT '0',
  last_pickup_at TIMESTAMP,
  last_pickup_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_vendor_returns_status
  ON vendor_returns (company_id, buyer_company_id, status);

-- 8. ROW LEVEL SECURITY (RLS) HARDENING FOR STEP 5 TABLES
ALTER TABLE goods_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE goods_receipt_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE qc_sorting_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE reject_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_return_lines ENABLE ROW LEVEL SECURITY;

-- 8A. Goods Receipts (SHI write, Trading read-only monitoring)
DROP POLICY IF EXISTS rls_goods_receipts_select ON goods_receipts;
CREATE POLICY rls_goods_receipts_select ON goods_receipts FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_goods_receipts_write ON goods_receipts;
CREATE POLICY rls_goods_receipts_write ON goods_receipts FOR ALL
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

DROP POLICY IF EXISTS rls_goods_receipt_lines_select ON goods_receipt_lines;
CREATE POLICY rls_goods_receipt_lines_select ON goods_receipt_lines FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM goods_receipts gr
      WHERE gr.id = goods_receipt_lines.goods_receipt_id
        AND (
          gr.company_id = ANY(app_selected_company_ids())
          OR gr.owner_company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_goods_receipt_lines_write ON goods_receipt_lines;
CREATE POLICY rls_goods_receipt_lines_write ON goods_receipt_lines FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM goods_receipts gr
      WHERE gr.id = goods_receipt_lines.goods_receipt_id
        AND gr.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(gr.company_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM goods_receipts gr
      WHERE gr.id = goods_receipt_lines.goods_receipt_id
        AND gr.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(gr.company_id)
    )
  );

-- 8B. QC Inspections Select extended to Trading owner read-only
DROP POLICY IF EXISTS rls_qc_inspections_select ON qc_inspections;
CREATE POLICY rls_qc_inspections_select ON qc_inspections FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

-- 8C. QC Sorting & Reject Records (SHI write, Trading read-only)
DROP POLICY IF EXISTS rls_qc_sorting_select ON qc_sorting_records;
CREATE POLICY rls_qc_sorting_select ON qc_sorting_records FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_qc_sorting_write ON qc_sorting_records;
CREATE POLICY rls_qc_sorting_write ON qc_sorting_records FOR ALL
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

DROP POLICY IF EXISTS rls_reject_records_select ON reject_records;
CREATE POLICY rls_reject_records_select ON reject_records FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_reject_records_write ON reject_records;
CREATE POLICY rls_reject_records_write ON reject_records FOR ALL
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

-- 8D. Vendor Returns (visible to SHI Warehouse & Trading Buyer/Owner; physical stock mutation guarded at stock_lots/stock_moves)
DROP POLICY IF EXISTS rls_vendor_returns_select ON vendor_returns;
CREATE POLICY rls_vendor_returns_select ON vendor_returns FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR buyer_company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_vendor_returns_write ON vendor_returns;
CREATE POLICY rls_vendor_returns_write ON vendor_returns FOR ALL
  USING (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
      OR owner_company_id = app_active_company_id()
    )
  )
  WITH CHECK (
    app_user_has_company_access(app_active_company_id()) AND (
      company_id = app_active_company_id()
      OR buyer_company_id = app_active_company_id()
      OR owner_company_id = app_active_company_id()
    )
  );

DROP POLICY IF EXISTS rls_vendor_return_lines_select ON vendor_return_lines;
CREATE POLICY rls_vendor_return_lines_select ON vendor_return_lines FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM vendor_returns vr
      WHERE vr.id = vendor_return_lines.vendor_return_id
        AND (
          vr.company_id = ANY(app_selected_company_ids())
          OR vr.buyer_company_id = ANY(app_selected_company_ids())
          OR vr.owner_company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_vendor_return_lines_write ON vendor_return_lines;
CREATE POLICY rls_vendor_return_lines_write ON vendor_return_lines FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM vendor_returns vr
      WHERE vr.id = vendor_return_lines.vendor_return_id
        AND app_user_has_company_access(app_active_company_id())
        AND (
          vr.company_id = app_active_company_id()
          OR vr.buyer_company_id = app_active_company_id()
          OR vr.owner_company_id = app_active_company_id()
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM vendor_returns vr
      WHERE vr.id = vendor_return_lines.vendor_return_id
        AND app_user_has_company_access(app_active_company_id())
        AND (
          vr.company_id = app_active_company_id()
          OR vr.buyer_company_id = app_active_company_id()
          OR vr.owner_company_id = app_active_company_id()
        )
    )
  );

COMMIT;
