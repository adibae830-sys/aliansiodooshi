-- ============================================================================
-- PT SENTRA HERBAL INTERNASIONAL - STEP 4 MANUFACTURING & INVENTORY
-- Idempotent & non-destructive migration (preserves 100% historical rows).
-- Run as Supabase PostgreSQL table owner after 001, 002, 003, and 004.
-- ============================================================================

BEGIN;

-- 1. BOM VERSIONING & COMPONENT ALLOWANCE
ALTER TABLE boms
  ADD COLUMN IF NOT EXISTS version_status TEXT NOT NULL DEFAULT 'active';

ALTER TABLE boms
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE boms
  ADD COLUMN IF NOT EXISTS parent_bom_id INTEGER REFERENCES boms(id) ON DELETE SET NULL;

ALTER TABLE boms
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMP;

ALTER TABLE boms
  ADD COLUMN IF NOT EXISTS activated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE bom_lines
  ADD COLUMN IF NOT EXISTS allowance_pct NUMERIC(5, 2) NOT NULL DEFAULT '0';

ALTER TABLE bom_lines
  ADD COLUMN IF NOT EXISTS notes TEXT;

UPDATE boms
SET activated_at = COALESCE(activated_at, created_at, NOW())
WHERE is_active = true AND activated_at IS NULL;

-- 2. MANUFACTURING ORDERS & MATERIAL MOVES (BOM SNAPSHOT, REJECT, WASTE, YIELD)
ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS bom_version_snapshot TEXT;

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS bom_batch_size_snapshot NUMERIC(12, 2);

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS reject_qty NUMERIC(12, 2) NOT NULL DEFAULT '0';

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS waste_qty NUMERIC(12, 2) NOT NULL DEFAULT '0';

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS yield_percent NUMERIC(6, 2);

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS validated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS validated_at TIMESTAMP;

ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS planning_notes TEXT;

UPDATE manufacturing_orders mo
SET
  bom_version_snapshot = COALESCE(mo.bom_version_snapshot, b.version, 'v1.0'),
  bom_batch_size_snapshot = COALESCE(mo.bom_batch_size_snapshot, b.batch_size)
FROM boms b
WHERE mo.bom_id = b.id
  AND (mo.bom_version_snapshot IS NULL OR mo.bom_batch_size_snapshot IS NULL);

ALTER TABLE mo_material_moves
  ADD COLUMN IF NOT EXISTS owner_company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE mo_material_moves
  ADD COLUMN IF NOT EXISTS qty_reserved NUMERIC(12, 3) NOT NULL DEFAULT '0';

ALTER TABLE mo_material_moves
  ADD COLUMN IF NOT EXISTS qty_picked NUMERIC(12, 3) NOT NULL DEFAULT '0';

ALTER TABLE mo_material_moves
  ADD COLUMN IF NOT EXISTS qty_returned NUMERIC(12, 3) NOT NULL DEFAULT '0';

UPDATE mo_material_moves mv
SET owner_company_id = mo.owner_company_id
FROM manufacturing_orders mo
WHERE mv.mo_id = mo.id
  AND mv.owner_company_id IS NULL
  AND mo.owner_company_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mo_sales_order_line
  ON manufacturing_orders (sales_order_id, sales_order_line_id, split_sequence);

-- 3. COMPONENT PICKING REQUESTS & LINES (WAREHOUSE PICK -> PRODUCTION RECEIPT)
ALTER TABLE component_picking_requests
  ADD COLUMN IF NOT EXISTS picked_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE component_picking_requests
  ADD COLUMN IF NOT EXISTS picked_at TIMESTAMP;

ALTER TABLE component_picking_requests
  ADD COLUMN IF NOT EXISTS production_received_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE component_picking_requests
  ADD COLUMN IF NOT EXISTS production_received_at TIMESTAMP;

ALTER TABLE component_picking_requests
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE component_picking_lines
  ADD COLUMN IF NOT EXISTS lot_number TEXT;

ALTER TABLE component_picking_lines
  ADD COLUMN IF NOT EXISTS expiry_date TEXT;

ALTER TABLE component_picking_lines
  ADD COLUMN IF NOT EXISTS from_location TEXT NOT NULL DEFAULT 'WH-SHI/RM';

ALTER TABLE component_picking_lines
  ADD COLUMN IF NOT EXISTS to_location TEXT NOT NULL DEFAULT 'WH-SHI/Production';

ALTER TABLE component_picking_lines
  ADD COLUMN IF NOT EXISTS qty_received_production NUMERIC(12, 3) NOT NULL DEFAULT '0';

CREATE INDEX IF NOT EXISTS idx_comp_pick_mo
  ON component_picking_requests (mo_id, status);

-- 4. PRODUCTION OUTPUTS (OPERATOR REPORT -> LEADER VALIDATION)
ALTER TABLE production_outputs
  ADD COLUMN IF NOT EXISTS operator_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE production_outputs
  ADD COLUMN IF NOT EXISTS waste_qty NUMERIC(12, 2) NOT NULL DEFAULT '0';

ALTER TABLE production_outputs
  ADD COLUMN IF NOT EXISTS yield_percent NUMERIC(6, 2);

ALTER TABLE production_outputs
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'validated';

ALTER TABLE production_outputs
  ADD COLUMN IF NOT EXISTS reported_at TIMESTAMP DEFAULT NOW();

ALTER TABLE production_outputs
  ALTER COLUMN validated_at DROP DEFAULT;

-- 5. FG RECEIPT TRANSFERS
ALTER TABLE fg_receipt_transfers
  ADD COLUMN IF NOT EXISTS reject_qty NUMERIC(12, 2) NOT NULL DEFAULT '0';

ALTER TABLE fg_receipt_transfers
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE fg_receipt_transfers
  ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE INDEX IF NOT EXISTS idx_fg_transfers_mo_status
  ON fg_receipt_transfers (mo_id, status);

-- 6. MATERIAL RETURNS (WH-SHI/Production -> WH-SHI/RM, OWNER PRESERVED)
CREATE TABLE IF NOT EXISTS material_returns (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  owner_company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  return_number TEXT NOT NULL,
  mo_id INTEGER NOT NULL REFERENCES manufacturing_orders(id) ON DELETE CASCADE,
  picking_request_id INTEGER REFERENCES component_picking_requests(id) ON DELETE SET NULL,
  from_location TEXT NOT NULL DEFAULT 'WH-SHI/Production',
  to_location TEXT NOT NULL DEFAULT 'WH-SHI/RM',
  status TEXT NOT NULL DEFAULT 'requested',
  requested_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  received_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  requested_at TIMESTAMP DEFAULT NOW(),
  received_at TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS material_return_lines (
  id SERIAL PRIMARY KEY,
  material_return_id INTEGER NOT NULL REFERENCES material_returns(id) ON DELETE CASCADE,
  component_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot_id INTEGER REFERENCES stock_lots(id) ON DELETE SET NULL,
  lot_number TEXT,
  qty_returned NUMERIC(12, 3) NOT NULL,
  condition_status TEXT NOT NULL DEFAULT 'good',
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_material_returns_mo
  ON material_returns (mo_id, status);

CREATE INDEX IF NOT EXISTS idx_stock_lots_fefo_lookup
  ON stock_lots (physical_company_id, owner_company_id, product_id, stock_status, expiry_date, created_at);

CREATE INDEX IF NOT EXISTS idx_purchase_requests_mo_owner
  ON purchase_requests (source_mo_id, trading_owner_id, approval_status);

-- 7. RLS POLICIES FOR NEW & BOM TABLES (SHI WRITE, TRADING READ-ONLY WHERE RELEVANT)
ALTER TABLE material_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE material_return_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE boms ENABLE ROW LEVEL SECURITY;
ALTER TABLE bom_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_material_returns_select ON material_returns;
CREATE POLICY rls_material_returns_select ON material_returns FOR SELECT
  USING (
    company_id = ANY(app_selected_company_ids())
    OR owner_company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_material_returns_insert ON material_returns;
CREATE POLICY rls_material_returns_insert ON material_returns FOR INSERT
  WITH CHECK (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_material_returns_update ON material_returns;
CREATE POLICY rls_material_returns_update ON material_returns FOR UPDATE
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

DROP POLICY IF EXISTS rls_material_returns_delete ON material_returns;
CREATE POLICY rls_material_returns_delete ON material_returns FOR DELETE
  USING (
    company_id = app_active_company_id()
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(company_id)
  );

DROP POLICY IF EXISTS rls_material_return_lines_select ON material_return_lines;
CREATE POLICY rls_material_return_lines_select ON material_return_lines FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM material_returns mr
      WHERE mr.id = material_return_lines.material_return_id
        AND (
          mr.company_id = ANY(app_selected_company_ids())
          OR mr.owner_company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_material_return_lines_write ON material_return_lines;
CREATE POLICY rls_material_return_lines_write ON material_return_lines FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM material_returns mr
      WHERE mr.id = material_return_lines.material_return_id
        AND mr.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(mr.company_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM material_returns mr
      WHERE mr.id = material_return_lines.material_return_id
        AND mr.company_id = app_active_company_id()
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(mr.company_id)
    )
  );

DROP POLICY IF EXISTS rls_boms_select ON boms;
CREATE POLICY rls_boms_select ON boms FOR SELECT
  USING (
    company_id IS NULL
    OR is_shared = true
    OR company_id = ANY(app_selected_company_ids())
  );

DROP POLICY IF EXISTS rls_boms_write ON boms;
CREATE POLICY rls_boms_write ON boms FOR ALL
  USING (
    (company_id IS NULL OR company_id = app_active_company_id())
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(app_active_company_id())
  )
  WITH CHECK (
    (company_id IS NULL OR company_id = app_active_company_id())
    AND app_active_company_role() = 'manufacturer_maklon'
    AND app_user_has_company_access(app_active_company_id())
  );

DROP POLICY IF EXISTS rls_bom_lines_select ON bom_lines;
CREATE POLICY rls_bom_lines_select ON bom_lines FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM boms b
      WHERE b.id = bom_lines.bom_id
        AND (
          b.company_id IS NULL
          OR b.is_shared = true
          OR b.company_id = ANY(app_selected_company_ids())
        )
    )
  );

DROP POLICY IF EXISTS rls_bom_lines_write ON bom_lines;
CREATE POLICY rls_bom_lines_write ON bom_lines FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM boms b
      WHERE b.id = bom_lines.bom_id
        AND (b.company_id IS NULL OR b.company_id = app_active_company_id())
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(app_active_company_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM boms b
      WHERE b.id = bom_lines.bom_id
        AND (b.company_id IS NULL OR b.company_id = app_active_company_id())
        AND app_active_company_role() = 'manufacturer_maklon'
        AND app_user_has_company_access(app_active_company_id())
    )
  );

COMMIT;
